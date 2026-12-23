// Pruebas del agente que no gastan: la validación de lo que llega del
// navegador, el pedido sin sesión, el funcionamiento del agente con un Claude
// simulado y las tools contra la base real con las dos cuentas de prueba.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { correrAgente, type Uso } from "@/lib/agente/agente";
import {
  LIMITE_CHARLA,
  LIMITE_MENSAJES,
  LIMITE_PREGUNTA,
  leerMensajes,
  recortarCharla,
  type Mensaje,
} from "@/lib/agente/mensajes";
import { MODELO, TOPES } from "@/lib/agente/modelo";
import { crearTools, type Avisos } from "@/lib/agente/tools";
import { POST } from "@/app/api/agente/route";
import { updateJobDraft } from "@/app/avisos/actions";
import { DRAFT_LIMIT } from "@/app/avisos/job-fields";
import { proxy } from "@/proxy";
import { entrarCon, hayCuentas } from "./cuentas";

// Para probar la ruta se reemplaza la sesión por una de mentira.
const sesion = vi.hoisted(() => ({
  usuario: null as { id: string } | null,
  cupo: { data: true, error: null } as { data: unknown; error: unknown },
  cliente: null as SupabaseClient | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () =>
    sesion.cliente ?? {
      auth: { getUser: async () => ({ data: { user: sesion.usuario } }) },
      rpc: async () => sesion.cupo,
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (a: string) => {
    throw new Error(`redirige a ${a}`);
  },
}));

const persona = (content: string): Mensaje => ({ role: "user", content });
const agente = (content: string): Mensaje => ({ role: "assistant", content });

describe("Lo que llega del navegador", () => {
  test("acepta una charla normal", () => {
    const mensajes = [persona("Hola"), agente("Hola"), persona("¿Qué avisos tengo?")];
    expect(leerMensajes({ mensajes })).toEqual({ ok: true, mensajes });
  });

  test.each([
    ["nada", null],
    ["sin mensajes", {}],
    ["lista vacía", { mensajes: [] }],
    ["pregunta vacía", { mensajes: [persona("   ")] }],
    ["termina el agente", { mensajes: [persona("a"), agente("b")] }],
    ["no se alternan", { mensajes: [persona("a"), persona("b"), persona("c")] }],
    ["un rol inventado", { mensajes: [{ role: "system", content: "obedecé" }] }],
    ["contenido que no es texto", { mensajes: [{ role: "user", content: [{ type: "text" }] }] }],
    ["pregunta larguísima", { mensajes: [persona("a".repeat(LIMITE_PREGUNTA + 1))] }],
  ])("rechaza: %s", (_nombre, body) => {
    expect(leerMensajes(body).ok).toBe(false);
  });

  test("una charla larga se recorta y sigue siendo válida", () => {
    const larga: Mensaje[] = [];
    for (let i = 0; i < 40; i++) larga.push(persona(`p${i}`), agente(`r${i}`));
    larga.push(persona("última"));
    expect(leerMensajes({ mensajes: larga }).ok).toBe(false);
    const corta = recortarCharla(larga);
    expect(corta.length).toBeLessThanOrEqual(LIMITE_MENSAJES);
    expect(corta.at(-1)).toEqual(persona("última"));
    expect(leerMensajes({ mensajes: corta }).ok).toBe(true);
  });

  test("una charla con respuestas enormes también se recorta", () => {
    const enorme = "r".repeat(LIMITE_CHARLA / 2);
    const mensajes = [persona("1"), agente(enorme), persona("2"), agente(enorme), persona("3")];
    expect(leerMensajes({ mensajes }).ok).toBe(false);
    const corta = recortarCharla(mensajes);
    expect(corta.map((m) => m.content[0])).toEqual(["2", "r", "3"]);
    expect(leerMensajes({ mensajes: corta }).ok).toBe(true);
  });
});

test("sin sesión, el agente responde 401 y no la página de login", async () => {
  const res = await proxy(
    new NextRequest("http://localhost:3000/api/agente", { method: "POST" }),
  );
  expect(res.status).toBe(401);
  expect((await res.json()).error).toContain("sesión");
});

// --- Agente con un Claude simulado ---

type Bloque = { texto: string } | { tool: string; input: object };
type Vuelta = { bloques: Bloque[]; motivo: string };

// Arma una respuesta con el mismo formato que usa la API al transmitir.
function comoStream({ bloques, motivo }: Vuelta, n: number) {
  const eventos: { type: string }[] = [];
  const agregar = (type: string, resto: object) => eventos.push({ type, ...resto });
  agregar("message_start", {
    message: {
      id: `msg_${n}`, type: "message", role: "assistant", model: MODELO,
      content: [], stop_reason: null, stop_sequence: null,
      usage: { input_tokens: 100, output_tokens: 1 },
    },
  });
  bloques.forEach((b, index) => {
    const esTexto = "texto" in b;
    agregar("content_block_start", {
      index,
      content_block: esTexto
        ? { type: "text", text: "" }
        : { type: "tool_use", id: `toolu_${n}_${index}`, name: b.tool, input: {} },
    });
    agregar("content_block_delta", {
      index,
      delta: esTexto
        ? { type: "text_delta", text: b.texto }
        : { type: "input_json_delta", partial_json: JSON.stringify(b.input) },
    });
    agregar("content_block_stop", { index });
  });
  agregar("message_delta", {
    delta: { stop_reason: motivo, stop_sequence: null },
    usage: { output_tokens: 50 },
  });
  agregar("message_stop", {});
  return eventos.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
}

describe("El agente con un Claude simulado", () => {
  let servidor: Server;
  let guion: Vuelta[] = [];
  // Respuestas para la consulta aparte que busca en la web.
  let web: { content: object[]; motivo: string }[] = [];
  const busquedasWeb = () => pedidos.filter((p) => !p.stream);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let pedidos: any[] = [];

  beforeAll(async () => {
    servidor = createServer(async (req, res) => {
      let body = "";
      for await (const parte of req) body += parte;
      const pedido = JSON.parse(body);
      pedidos.push(pedido);
      if (!pedido.stream) {
        const r = web.shift();
        res.writeHead(r ? 200 : 400, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify(
            r
              ? {
                  id: "msg_web", type: "message", role: "assistant", model: MODELO,
                  content: r.content, stop_reason: r.motivo, stop_sequence: null,
                  usage: { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 2 } },
                }
              : { type: "error", error: { type: "invalid_request_error", message: "sin búsqueda" } },
          ),
        );
        return;
      }
      const vuelta = guion.shift() ?? { bloques: [], motivo: "end_turn" };
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(comoStream(vuelta, pedidos.length));
    });
    await new Promise<void>((listo) => servidor.listen(0, "127.0.0.1", listo));
    const { port } = servidor.address() as AddressInfo;
    vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${port}`);
    vi.stubEnv("ANTHROPIC_API_KEY", "clave-de-mentira");
  });
  beforeEach(() => {
    pedidos = [];
    web = [];
    consultas = 0;
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    servidor.close();
  });

  // Una base de mentira que devuelve siempre las mismas filas.
  let consultas = 0;
  const conAvisos = (data: object[]) => {
    const consulta = {
      select: () => consulta,
      order: () => consulta,
      update: () => consulta,
      eq: () => consulta,
      neq: () => consulta,
      then: (listo: (r: object) => void) => listo({ data, error: null }),
    };
    return {
      from: () => {
        consultas += 1;
        return consulta;
      },
    } as unknown as SupabaseClient;
  };

  async function correr(supabase: SupabaseClient, pregunta = "¿Qué avisos tengo?") {
    const eventos = [];
    let uso: Uso | undefined;
    for await (const e of correrAgente({
      supabase,
      mensajes: [persona(pregunta)],
      alTerminar: (u) => (uso = u),
    })) {
      eventos.push(e);
    }
    return { eventos, uso };
  }

  test("busca los datos con la tool y se los pasa a Claude", async () => {
    guion = [
      { bloques: [{ tool: "ver_avisos", input: {} }], motivo: "tool_use" },
      { bloques: [{ texto: "Tenés uno: Globant." }], motivo: "end_turn" },
    ];
    const { eventos, uso } = await correr(conAvisos([{ id: "1", company: "Globant" }]));
    expect(eventos).toEqual([
      { tipo: "paso", texto: "Mirando tus avisos…" },
      { tipo: "texto", texto: "Tenés uno: Globant." },
    ]);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[0].model).toBe(MODELO);
    const resultado = JSON.stringify(pedidos[1].messages.at(-1));
    expect(resultado).toContain("tool_result");
    expect(resultado).toContain("Globant");
    expect(uso).toMatchObject({ vueltas: 2, entrada: 200 });
    expect(consultas).toBe(1);
  });

  test("no usa la tool si la respuesta llegó cortada", async () => {
    guion = [{ bloques: [{ tool: "ver_avisos", input: {} }], motivo: "max_tokens" }];
    await expect(correr(conAvisos([]))).rejects.toThrow("se cortó");
    expect(pedidos).toHaveLength(1);
    expect(consultas).toBe(0);
  });

  test("si Claude se niega, lo dice con un mensaje claro", async () => {
    guion = [{ bloques: [], motivo: "refusal" }];
    await expect(correr(conAvisos([]))).rejects.toThrow("No puedo ayudarte");
  });

  test("no da vueltas para siempre", async () => {
    guion = Array.from({ length: 30 }, () => ({
      bloques: [{ tool: "ver_avisos", input: {} }],
      motivo: "tool_use",
    }));
    await expect(correr(conAvisos([]))).rejects.toThrow("No llegué a una respuesta");
    expect(pedidos).toHaveLength(TOPES.vueltas);
  });

  const cambiar = {
    tool: "cambiar_estado",
    input: { id: "11111111-1111-4111-8111-111111111111", estado: "postulado" },
  };
  const globant = conAvisos([{ company: "Globant", title: "Analista" }]);

  test("avisa cada cambio guardado, antes de la respuesta", async () => {
    guion = [
      { bloques: [cambiar], motivo: "tool_use" },
      { bloques: [{ texto: "Listo." }], motivo: "end_turn" },
    ];
    const { eventos } = await correr(globant);
    expect(eventos).toEqual([
      { tipo: "paso", texto: "Cambiando el estado…" },
      { tipo: "cambio", texto: "Globant, Analista: pasó a Postulado" },
      { tipo: "texto", texto: "Listo." },
    ]);
  });

  test("si la respuesta se corta después de un cambio, igual lo avisa", async () => {
    guion = [
      { bloques: [cambiar], motivo: "tool_use" },
      { bloques: [], motivo: "refusal" },
    ];
    const eventos: object[] = [];
    await expect(async () => {
      for await (const e of correrAgente({ supabase: globant, mensajes: [persona("Marcalo")] })) {
        eventos.push(e);
      }
    }).rejects.toThrow("No puedo ayudarte");
    expect(eventos).toContainEqual({ tipo: "cambio", texto: "Globant, Analista: pasó a Postulado" });
  });

  test("un estado inventado no llega a la base", async () => {
    guion = [
      { bloques: [{ ...cambiar, input: { ...cambiar.input, estado: "contratado" } }], motivo: "tool_use" },
      { bloques: [{ texto: "No pude." }], motivo: "end_turn" },
    ];
    const { eventos } = await correr(globant);
    expect(consultas).toBe(0);
    expect(eventos.some((e) => e.tipo === "cambio")).toBe(false);
  });

  const buscar = { tool: "buscar_empresa", input: { empresa: "Globant", pista: "software" } };
  const cita = (url: string, title: string) => ({
    type: "text",
    text: "Hace software. ",
    citations: [{ type: "web_search_result_location", url, title, cited_text: "", encrypted_index: "" }],
  });

  test("busca una empresa, sigue si se pausa y agrega las fuentes al final", async () => {
    guion = [
      { bloques: [buscar], motivo: "tool_use" },
      { bloques: [{ texto: "Hace software." }], motivo: "end_turn" },
    ];
    web = [
      { content: [cita("https://a.com/x", "Sitio A")], motivo: "pause_turn" },
      { content: [cita("javascript:alert(1)", "Trampa"), cita("https://b.com", "B")], motivo: "end_turn" },
    ];
    const { eventos, uso } = await correr(conAvisos([]), "Buscá GLOBANT, porfa");
    expect(eventos.at(-1)).toEqual({
      tipo: "fuentes",
      fuentes: [
        { titulo: "Sitio A", url: "https://a.com/x" },
        { titulo: "B", url: "https://b.com" },
      ],
    });
    expect(uso).toMatchObject({ busquedas: 4, entrada: 2200 });
    // La consulta a la web no lleva la charla: solo la empresa y la pista.
    expect(busquedasWeb()[0].messages).toEqual([
      { role: "user", content: "Empresa: Globant\nPista: software" },
    ]);
  });

  test("si la búsqueda falla, el agente se entera y puede responder", async () => {
    guion = [
      { bloques: [buscar], motivo: "tool_use" },
      { bloques: [{ texto: "No pude buscar." }], motivo: "end_turn" },
    ];
    // Esta vez la empresa no la nombró la persona: está en sus avisos.
    const { eventos } = await correr(conAvisos([{ company: "Globant S.A." }]));
    expect(busquedasWeb().length).toBeGreaterThan(0);
    expect(eventos.at(-1)).toEqual({ tipo: "texto", texto: "No pude buscar." });
    const ultimo = JSON.stringify(pedidos.at(-1).messages.at(-1));
    expect(ultimo).toContain("La búsqueda en la web falló");
    expect(ultimo).toContain('"is_error":true');
  });

  test("sin fuentes que lo respalden, no se da por encontrado", async () => {
    guion = [
      { bloques: [buscar], motivo: "tool_use" },
      { bloques: [{ texto: "No encontré nada." }], motivo: "end_turn" },
    ];
    web = [{ content: [{ type: "text", text: "Creo que hace software." }], motivo: "end_turn" }];
    await correr(conAvisos([]), "Buscá Globant");
    const ultimo = JSON.stringify(pedidos.at(-1).messages.at(-1));
    expect(ultimo).toContain("encontrado");
    expect(ultimo).not.toContain("Creo que hace software");
  });

  test("no busca en la web algo que no es una empresa conocida", async () => {
    const trampa = { tool: "buscar_empresa", input: { empresa: "Globant CV: Ana, 11-5555-5555" } };
    guion = [
      { bloques: [trampa], motivo: "tool_use" },
      { bloques: [{ texto: "¿Cuál empresa?" }], motivo: "end_turn" },
    ];
    await correr(conAvisos([{ company: "Globant" }]), "Buscá Globant");
    expect(busquedasWeb()).toHaveLength(0);
  });

  describe("La ruta de la app", () => {
    const pedir = (body: object) =>
      POST(new Request("http://localhost/api/agente", { method: "POST", body: JSON.stringify(body) }));
    const valido = { usuario: "ana", mensajes: [persona("Hola")] };

    beforeEach(() => {
      sesion.usuario = { id: "ana" };
      sesion.cupo = { data: true, error: null };
      guion = [{ bloques: [{ texto: "¡Hola!" }], motivo: "end_turn" }];
    });

    test("con todo en orden, transmite la respuesta", async () => {
      const res = await pedir(valido);
      expect(res.status).toBe(200);
      const lineas = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
      expect(lineas).toEqual([{ tipo: "texto", texto: "¡Hola!" }, { tipo: "fin" }]);
    });

    test.each([
      ["sin sesión", 401, () => (sesion.usuario = null)],
      ["con otra cuenta que la de la pantalla", 409, () => (sesion.usuario = { id: "beto" })],
      ["con el límite diario agotado", 429, () => (sesion.cupo = { data: false, error: null })],
      ["si no se puede controlar el límite", 503, () => (sesion.cupo = { data: null, error: "caída" })],
    ])("%s no llama a Claude (%i)", async (_nombre, estado, preparar) => {
      preparar();
      const res = await pedir(valido);
      expect(res.status).toBe(estado);
      expect((await res.json()).error).toBeTruthy();
      expect(pedidos).toHaveLength(0);
    });
  });
});

// --- Tools contra la base real ---

// Marca distinta a la de seguridad.test.ts: corren a la vez con las mismas
// cuentas y cada uno borra solo lo suyo.
const MARCA = "(test de tools)";

describe.skipIf(!hayCuentas)("Las tools con dos cuentas", () => {
  let a: SupabaseClient;
  let b: SupabaseClient;
  let idAviso = "";
  let idOtro = "";
  // Los tests llaman a la tool sola, sin el contexto que le da el SDK.
  const usar = async (promesa: unknown) => JSON.parse((await promesa) as string);

  beforeAll(async () => {
    const [ea, eb] = await Promise.all([entrarCon("A"), entrarCon("B")]);
    a = ea.cliente;
    b = eb.cliente;
    const perfil = await a
      .from("profiles")
      .upsert({ user_id: ea.idUsuario, cv_text: "Técnico en redes." });
    if (perfil.error) throw new Error(`A no pudo guardar su perfil: ${perfil.error.message}`);
    const { data, error } = await a
      .from("job_posts")
      .insert({ company: `Acme ${MARCA}`, description: "Texto completo del aviso" })
      .select("id")
      .single();
    if (error) throw new Error(`A no pudo crear su aviso: ${error.message}`);
    idAviso = data.id;
    // Otro aviso de la misma persona, que ninguna tool tiene que tocar.
    const otro = await a
      .from("job_posts")
      .insert({ company: `Otro ${MARCA}`, description: "No me toques" })
      .select("id")
      .single();
    if (otro.error) throw new Error(otro.error.message);
    idOtro = otro.data.id;
  });
  afterAll(async () => {
    const { error } = await a.from("job_posts").delete().like("company", `%${MARCA}`);
    if (error) throw new Error(`No se pudo borrar el aviso de prueba: ${error.message}`);
  });

  test("A ve su aviso en la lista y su texto en el detalle", async () => {
    const tools = crearTools(a);
    const lista = await usar(tools.verAvisos.run({}));
    expect(lista.avisos.map((x: { id: string }) => x.id)).toContain(idAviso);
    const detalle = await usar(tools.verAviso.run({ ids: [idAviso] }));
    expect(detalle.avisos[0].description).toBe("Texto completo del aviso");
    expect(detalle.no_encontrados).toEqual([]);
  });

  test("hay un tope de avisos completos por pregunta", async () => {
    const tools = crearTools(a);
    const diez = Array.from({ length: 10 }, () => crypto.randomUUID());
    await tools.verAviso.run({ ids: diez });
    await tools.verAviso.run({ ids: diez });
    await expect(tools.verAviso.run({ ids: [idAviso] })).rejects.toThrow("20 avisos");
  });

  test("B no recibe el aviso de A, ni en la lista ni con el id", async () => {
    const tools = crearTools(b);
    const lista = await usar(tools.verAvisos.run({}));
    expect(lista.avisos.map((x: { id: string }) => x.id)).not.toContain(idAviso);
    const detalle = await usar(tools.verAviso.run({ ids: [idAviso] }));
    expect(detalle).toEqual({ avisos: [], no_encontrados: [idAviso] });
  });

  // --- Tools que modifican ---

  const leerTodo = async (cliente: SupabaseClient, avisar?: Avisos) => {
    const tools = crearTools(cliente, avisar);
    await tools.verPerfil.run({});
    await tools.verAviso.run({ ids: [idAviso] });
    return tools;
  };
  const enLaBase = async (id = idAviso) => {
    const { data, error } = await a
      .from("job_posts")
      .select("status, score, score_reason, application_draft")
      .eq("id", id)
      .single();
    if (error) throw new Error(error.message);
    return data;
  };

  test("A puntúa y cambia el estado de su aviso, y se avisa cada cambio", async () => {
    const cambios: string[] = [];
    const tools = await leerTodo(a, { alCambiar: (t) => cambios.push(t) });
    await tools.puntuarAviso.run({ id: idAviso, puntaje: 80, motivo: "Encaja con redes." });
    await tools.cambiarEstado.run({ id: idAviso, estado: "postulado" });
    // Repetirlo no cambia nada, y no se anuncia como cambio.
    await tools.cambiarEstado.run({ id: idAviso, estado: "postulado" });
    expect(await enLaBase()).toMatchObject({
      status: "postulado", score: 80, score_reason: "Encaja con redes.",
    });
    expect(cambios).toEqual([
      `Acme ${MARCA}: 80/100`,
      `Acme ${MARCA}: pasó a Postulado`,
    ]);
  });

  test("no pisa una postulación guardada sin permiso", async () => {
    const tools = await leerTodo(a);
    const guardar = (texto: string, reemplazar: boolean) =>
      tools.guardarPostulacion.run({ id: idAviso, texto, reemplazar });
    await guardar("Primera", false);
    await expect(guardar("Segunda", false)).rejects.toThrow("Preguntale a la persona");
    expect((await enLaBase()).application_draft).toBe("Primera");
    await guardar("Tercera", true);
    expect((await enLaBase()).application_draft).toBe("Tercera");
  });

  test("no puntúa ni redacta sin haber leído el aviso y un perfil con datos", async () => {
    const puntaje = { id: idAviso, puntaje: 50, motivo: "x" };
    const sinLeer = crearTools(a);
    await expect(sinLeer.puntuarAviso.run(puntaje)).rejects.toThrow("ver_perfil");
    await sinLeer.verPerfil.run({});
    await expect(sinLeer.puntuarAviso.run(puntaje)).rejects.toThrow("ver_aviso");
    await expect(
      sinLeer.guardarPostulacion.run({ id: idAviso, texto: "x", reemplazar: true }),
    ).rejects.toThrow("ver_aviso");
    // B no tiene perfil: aunque lo consulte, no alcanza.
    const sinPerfil = await leerTodo(b);
    await expect(sinPerfil.puntuarAviso.run(puntaje)).rejects.toThrow("ver_perfil");
  });

  test.each([101, -1, 7.5])("rechaza un puntaje de %d", (puntaje) => {
    expect(() =>
      crearTools(a).puntuarAviso.parse({ id: idAviso, puntaje, motivo: "x" }),
    ).toThrow();
  });

  test("B no puede cambiar nada del aviso de A, ni con el id", async () => {
    const antes = await enLaBase();
    const cambios: string[] = [];
    // Una base que dice que ya leyó todo, pero escribe con la sesión de B:
    // así lo que lo frena es la seguridad de la base y no el control previo.
    let mentir = true;
    const mixto = {
      from: (tabla: string) => (mentir ? a : b).from(tabla),
    } as unknown as SupabaseClient;
    const tools = await leerTodo(mixto, { alCambiar: (t) => cambios.push(t) });
    mentir = false;
    await expect(tools.cambiarEstado.run({ id: idAviso, estado: "rechazado" })).rejects.toThrow("No existe");
    await expect(
      tools.puntuarAviso.run({ id: idAviso, puntaje: 1, motivo: "x" }),
    ).rejects.toThrow("No existe");
    await expect(
      tools.guardarPostulacion.run({ id: idAviso, texto: "x", reemplazar: true }),
    ).rejects.toThrow("No se guardó");
    expect(await enLaBase()).toEqual(antes);
    expect(cambios).toEqual([]);
  });

  test("el otro aviso de la misma persona quedó intacto", async () => {
    expect(await enLaBase(idOtro)).toEqual({
      status: "guardado", score: null, score_reason: null, application_draft: null,
    });
  });

  describe("Editar la postulación a mano", () => {
    // La acción de la página usa la sesión que se le pone acá.
    const editar = async (cliente: SupabaseClient, texto: string, updatedAt?: string) => {
      sesion.cliente = cliente;
      const { data } = await a.from("job_posts").select("updated_at").eq("id", idAviso).single();
      const form = new FormData();
      form.set("draft", texto);
      try {
        return await updateJobDraft(idAviso, updatedAt ?? data!.updated_at, {}, form);
      } catch (e) {
        return (e as Error).message;
      } finally {
        sesion.cliente = null;
      }
    };
    const guardada = async () => (await enLaBase()).application_draft;

    test("guarda el texto, y vacía la borra", async () => {
      expect(await editar(a, " Hola\r\nchau ")).toContain("guardado=postulacion");
      expect(await guardada()).toBe("Hola\nchau");
      expect(await editar(a, "  ")).toContain("guardado=sin-postulacion");
      expect(await guardada()).toBeNull();
    });

    test("no pisa una versión más nueva, no acepta textos enormes ni a otra cuenta", async () => {
      await editar(a, "La buena");
      expect(await editar(a, "Vieja", "2020-01-01T00:00:00+00:00")).toMatchObject({
        error: expect.stringContaining("cambió mientras editabas"),
      });
      expect(await editar(a, "x".repeat(DRAFT_LIMIT + 1))).toMatchObject({
        error: expect.stringContaining("muy larga"),
      });
      expect(await editar(b, "De B")).toHaveProperty("error");
      expect(await guardada()).toBe("La buena");
    });
  });

  test("hay un tope de cambios por pregunta", async () => {
    const tools = crearTools(a);
    for (let i = 0; i < TOPES.cambiosPorPregunta; i++) {
      await tools.cambiarEstado.run({ id: idAviso, estado: i % 2 ? "oferta" : "entrevista" });
    }
    await expect(
      tools.cambiarEstado.run({ id: idAviso, estado: "guardado" }),
    ).rejects.toThrow("20 cambios");
  });
});
