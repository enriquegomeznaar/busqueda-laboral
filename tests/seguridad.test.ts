// Prueba la seguridad contra la base real de Supabase (criterio 3):
// nadie sin sesión ve ni escribe nada, y una cuenta no ve ni toca lo de otra.
// Usa dos cuentas de prueba anotadas en .env.test.local (ver .env.test.example).
//
// Cada prueba de "no ve" también exige que la consulta haya funcionado: si
// falla por otro motivo (clave mal puesta, red caída), el test falla en vez
// de pasar de casualidad.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

// Código de Postgres cuando la seguridad por fila (RLS) rechaza algo.
const RECHAZADO_POR_SEGURIDAD = "42501";
const MARCA = "(test automático)";

function nuevoCliente() {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe("Seguridad sin sesión", () => {
  test("está configurada la conexión a Supabase", () => {
    expect(url, "Falta NEXT_PUBLIC_SUPABASE_URL en .env.local").not.toBe("");
    expect(key, "Falta la clave pública en .env.local").not.toBe("");
  });

  test("no puede leer avisos", async () => {
    const { data, error } = await nuevoCliente().from("job_posts").select("id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  test("no puede leer perfiles", async () => {
    const { data, error } = await nuevoCliente().from("profiles").select("user_id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  test("no puede crear avisos (lo frena la seguridad, no otro error)", async () => {
    const { error } = await nuevoCliente()
      .from("job_posts")
      .insert({
        user_id: crypto.randomUUID(),
        company: `Intruso ${MARCA}`,
        description: "No debería guardarse",
      });
    expect(error?.code).toBe(RECHAZADO_POR_SEGURIDAD);
  });
});

const cuentas = {
  a: [process.env.TEST_USER_A_EMAIL, process.env.TEST_USER_A_PASSWORD],
  b: [process.env.TEST_USER_B_EMAIL, process.env.TEST_USER_B_PASSWORD],
};
const hayCuentas = [...cuentas.a, ...cuentas.b].every(Boolean);
if (!hayCuentas) {
  console.warn(
    "\n⚠ Se saltean las pruebas entre dos cuentas: falta .env.test.local (ver .env.test.example).\n",
  );
}

describe.skipIf(!hayCuentas)("Seguridad entre dos cuentas", () => {
  const a = nuevoCliente();
  const b = nuevoCliente();
  let idUsuarioA = "";
  let idAviso = "";

  async function entrar(
    cliente: SupabaseClient,
    [email, password]: (string | undefined)[],
    nombre: string,
  ) {
    const { data, error } = await cliente.auth.signInWithPassword({
      email: email!,
      password: password!,
    });
    if (error) throw new Error(`No se pudo entrar con la cuenta ${nombre}: ${error.message}`);
    return data.user.id;
  }

  beforeAll(async () => {
    idUsuarioA = await entrar(a, cuentas.a, "A");
    await entrar(b, cuentas.b, "B");

    // A tiene un aviso y un perfil, así hay algo real que proteger.
    const aviso = await a
      .from("job_posts")
      .insert({
        company: `Empresa de prueba ${MARCA}`,
        description: "Aviso creado por los tests. Se borra solo al terminar.",
      })
      .select("id")
      .single();
    if (aviso.error) throw new Error(`La cuenta A no pudo crear su aviso: ${aviso.error.message}`);
    idAviso = aviso.data.id;

    const perfil = await a
      .from("profiles")
      .upsert({ user_id: idUsuarioA, cv_text: `CV de la cuenta A ${MARCA}` });
    if (perfil.error) throw new Error(`La cuenta A no pudo guardar su perfil: ${perfil.error.message}`);
  });

  afterAll(async () => {
    // Borra todo lo que crearon los tests en la cuenta A, incluso lo que una
    // prueba fallida haya podido dejar guardado a su nombre.
    const { error } = await a.from("job_posts").delete().like("company", `%${MARCA}`);
    await a.auth.signOut({ scope: "local" });
    await b.auth.signOut({ scope: "local" });
    if (error) throw new Error(`No se pudieron borrar los avisos de prueba: ${error.message}`);
  });

  test("A ve su propio aviso y su perfil", async () => {
    const aviso = await a.from("job_posts").select("id").eq("id", idAviso);
    expect(aviso.error).toBeNull();
    expect(aviso.data).toHaveLength(1);
    const perfil = await a.from("profiles").select("user_id").eq("user_id", idUsuarioA);
    expect(perfil.error).toBeNull();
    expect(perfil.data).toHaveLength(1);
  });

  test("B no ve el aviso de A, ni en la lista ni buscándolo", async () => {
    const lista = await b.from("job_posts").select("id");
    expect(lista.error).toBeNull();
    expect(lista.data!.map((f) => f.id)).not.toContain(idAviso);
    const directo = await b.from("job_posts").select("id").eq("id", idAviso);
    expect(directo.error).toBeNull();
    expect(directo.data).toEqual([]);
  });

  test("B no puede cambiar el aviso de A", async () => {
    const { data, error } = await b
      .from("job_posts")
      .update({ status: "descartado", company: `Cambiado por B ${MARCA}` })
      .eq("id", idAviso)
      .select("id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const real = await a
      .from("job_posts")
      .select("status, company")
      .eq("id", idAviso)
      .single();
    expect(real.data).toEqual({
      status: "guardado",
      company: `Empresa de prueba ${MARCA}`,
    });
  });

  test("B no puede borrar el aviso de A", async () => {
    const { data, error } = await b.from("job_posts").delete().eq("id", idAviso).select("id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const sigue = await a.from("job_posts").select("id").eq("id", idAviso);
    expect(sigue.data).toHaveLength(1);
  });

  test("B no puede crear un aviso a nombre de A", async () => {
    const { error } = await b.from("job_posts").insert({
      user_id: idUsuarioA,
      company: `Falso ${MARCA}`,
      description: "B intenta guardar esto como si fuera de A",
    });
    expect(error?.code).toBe(RECHAZADO_POR_SEGURIDAD);
  });

  test("nadie puede ver ni volver a cero su contador de preguntas", async () => {
    // Tiene que rechazarlo la seguridad, no fallar porque falte la tabla
    // (si falla acá: correr supabase/migrations/0004 en Supabase).
    const leer = await a.from("agent_usage").select("questions");
    expect(leer.error?.code).toBe(RECHAZADO_POR_SEGURIDAD);
    const borrar = await a.from("agent_usage").delete().eq("user_id", idUsuarioA);
    expect(borrar.error?.code).toBe(RECHAZADO_POR_SEGURIDAD);
  });

  test("la función del límite cuenta con sesión y se niega sin sesión", async () => {
    const conSesion = await a.rpc("registrar_pregunta_agente");
    expect(conSesion.error).toBeNull();
    expect(typeof conSesion.data).toBe("boolean");
    const sinSesion = await nuevoCliente().rpc("registrar_pregunta_agente");
    expect(sinSesion.error?.code).toBe(RECHAZADO_POR_SEGURIDAD);
  });

  test("B no ve el perfil de A", async () => {
    const { data, error } = await b
      .from("profiles")
      .select("user_id")
      .eq("user_id", idUsuarioA);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});
