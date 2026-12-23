import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { JOB_STATUSES, statusLabel } from "@/app/avisos/job-fields";
import { buscarEmpresa, type UsoDeTokens } from "./buscar";
import type { Fuente } from "./mensajes";
import { TOPES } from "./modelo";

// Lo que se muestra en pantalla mientras el agente usa cada tool.
export const PASOS: Record<string, string> = {
  ver_avisos: "Mirando tus avisos…",
  ver_aviso: "Leyendo los avisos en detalle…",
  ver_perfil: "Mirando tu perfil…",
  puntuar_aviso: "Puntuando…",
  cambiar_estado: "Cambiando el estado…",
  guardar_postulacion: "Guardando la postulación…",
  buscar_empresa: "Buscando en la web…",
};

const ID = z.string().regex(/^[0-9a-f-]{36}$/i);

// Los mensajes de error de este archivo los recibe el agente, no la persona.
const NO_ENCONTRADO =
  "No existe un aviso con ese id. No se cambió nada. Buscalo con ver_avisos.";

function fallo(que: string, error: unknown): never {
  console.error(`Agente: no se pudo leer ${que}:`, error);
  throw new Error(
    `No se pudo leer ${que} por un problema técnico. No significa que no haya datos.`,
  );
}

function falloAlGuardar(que: string, error: unknown): never {
  console.error(`Agente: no se pudo guardar ${que}:`, error);
  throw new Error(`No se pudo guardar ${que} por un problema técnico.`);
}

// Lo que la app les pasa a las tools, y lo que ellas le avisan mientras trabajan.
export type Avisos = {
  // Todo lo que escribió la persona en la charla.
  pedidos?: string;
  modelo?: string;
  signal?: AbortSignal;
  alCambiar?: (texto: string) => void;
  alBuscar?: (fuentes: Fuente[]) => void;
  alGastar?: (uso: UsoDeTokens) => void;
};

// Para comparar nombres sin que importen tildes, mayúsculas ni signos.
const normalizar = (texto: string) =>
  ` ${texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

// Reciben el cliente de Supabase con la sesión de quien pregunta: la seguridad
// de la base (RLS) hace que solo puedan leer y cambiar lo de esa persona.
export function crearTools(supabase: SupabaseClient, avisar: Avisos = {}) {
  // Se crean de nuevo en cada pregunta, así que todo esto vale por pregunta.
  let leidos = 0;
  let cambios = 0;
  let busquedas = 0;
  let perfilLeido = false;
  const avisosLeidos = new Set<string>();

  const nombre = (a: { company: string; title: string }) =>
    a.title ? `${a.company}, ${a.title}` : a.company;

  // Solo se busca en la web una empresa que la persona nombró o que está en sus
  // avisos: así un texto tramposo no puede sacar datos del CV en la búsqueda.
  async function esEmpresaConocida(empresa: string) {
    const buscada = normalizar(empresa);
    if (!buscada.trim()) return false;
    if (normalizar(avisar.pedidos ?? "").includes(buscada)) return true;
    const { data, error } = await supabase.from("job_posts").select("company");
    if (error) fallo("la lista de empresas", error);
    return data.some((a) => normalizar(a.company).includes(buscada));
  }

  function contarCambio() {
    if (cambios >= TOPES.cambiosPorPregunta) {
      throw new Error(
        `Solo se pueden hacer ${TOPES.cambiosPorPregunta} cambios por pregunta. Contale a la persona qué faltó y que puede pedirlo en otro mensaje.`,
      );
    }
    cambios += 1;
  }

  // Para puntuar o redactar hay que haber leído el aviso y el perfil: así no
  // se puede escribir algo inventado.
  function exigirLectura(id: string) {
    if (!perfilLeido) {
      throw new Error(
        "Primero leé el perfil con ver_perfil. Si está vacío, no sigas: pedile a la persona que lo cargue.",
      );
    }
    if (!avisosLeidos.has(id.toLowerCase())) {
      throw new Error("Primero leé el texto de ese aviso con ver_aviso.");
    }
  }

  const verAvisos = betaZodTool({
    name: "ver_avisos",
    description:
      "Lista todos los avisos de trabajo que guardó la persona: id, empresa, puesto, estado, puntaje (null si todavía no tiene) y fecha de carga. No incluye el texto del aviso; para eso está ver_aviso.",
    inputSchema: z.object({}),
    run: async () => {
      const { data, error } = await supabase
        .from("job_posts")
        .select("id, company, title, status, score, created_at")
        .order("score", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (error) fallo("la lista de avisos", error);
      return JSON.stringify({ cantidad: data.length, avisos: data });
    },
  });

  const verAviso = betaZodTool({
    name: "ver_aviso",
    description: `Trae el contenido completo de uno o varios avisos (hasta ${TOPES.avisosPorLectura} por llamada): texto, link, estado, puntaje con su motivo y borrador de postulación. Usa los id que devuelve ver_avisos.`,
    inputSchema: z.object({
      ids: z
        .array(ID)
        .min(1)
        .max(TOPES.avisosPorLectura)
        .describe("Los id de los avisos, tal como los devuelve ver_avisos"),
    }),
    run: async ({ ids }) => {
      if (leidos + ids.length > TOPES.avisosPorPregunta) {
        throw new Error(
          `Solo se pueden leer ${TOPES.avisosPorPregunta} avisos completos por pregunta y ya leíste ${leidos}. Respondé con lo que tenés y aclarale a la persona cuáles no llegaste a leer.`,
        );
      }
      leidos += ids.length;
      const { data, error } = await supabase
        .from("job_posts")
        .select(
          "id, company, title, url, description, status, score, score_reason, application_draft",
        )
        .in("id", ids);
      if (error) fallo("el detalle de los avisos", error);
      const encontrados = new Set(data.map((a) => a.id));
      for (const a of data) avisosLeidos.add(a.id);
      return JSON.stringify({
        avisos: data,
        no_encontrados: ids.filter((id) => !encontrados.has(id)),
      });
    },
  });

  const verPerfil = betaZodTool({
    name: "ver_perfil",
    description:
      "Trae el perfil de la persona: el texto de su CV y lo que busca (rol, sueldo, modalidad y ubicación). Los campos vacíos son datos que todavía no cargó.",
    inputSchema: z.object({}),
    run: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("cv_text, desired_role, salary_expectation, work_mode, location")
        .maybeSingle();
      if (error) fallo("el perfil", error);
      if (!data || Object.values(data).every((v) => !String(v ?? "").trim())) {
        return JSON.stringify({
          perfil: null,
          nota: "Todavía no cargó su perfil.",
        });
      }
      perfilLeido = true;
      return JSON.stringify({ perfil: data });
    },
  });

  const puntuarAviso = betaZodTool({
    name: "puntuar_aviso",
    description:
      "Guarda en un aviso el puntaje de 0 a 100 que dice cuánto le conviene a la persona, con el motivo. Reemplaza el puntaje anterior si había. Antes hay que haber leído el perfil y el texto de ese aviso en esta misma pregunta.",
    inputSchema: z.object({
      id: ID.describe("El id del aviso, tal como lo devuelve ver_avisos"),
      puntaje: z.number().int().min(0).max(100),
      motivo: z
        .string()
        .trim()
        .min(1)
        .max(600)
        .describe(
          "Una o dos oraciones dirigidas a la persona: qué de su perfil encaja y qué falta o no coincide",
        ),
    }),
    run: async ({ id, puntaje, motivo }) => {
      exigirLectura(id);
      contarCambio();
      const { data, error } = await supabase
        .from("job_posts")
        .update({ score: puntaje, score_reason: motivo })
        .eq("id", id)
        .select("company, title");
      if (error) falloAlGuardar("el puntaje", error);
      if (!data.length) throw new Error(NO_ENCONTRADO);
      avisar.alCambiar?.(`${nombre(data[0])}: ${puntaje}/100`);
      return "Puntaje guardado.";
    },
  });

  const cambiarEstado = betaZodTool({
    name: "cambiar_estado",
    description:
      "Cambia el estado de un aviso. Usala solo si la persona lo pidió y está claro de qué aviso habla.",
    inputSchema: z.object({
      id: ID.describe("El id del aviso, tal como lo devuelve ver_avisos"),
      estado: z.enum(JOB_STATUSES.map((s) => s.value)),
    }),
    run: async ({ id, estado }) => {
      contarCambio();
      // Si ya estaba en ese estado, no se toca ninguna fila.
      const { data, error } = await supabase
        .from("job_posts")
        .update({ status: estado })
        .eq("id", id)
        .neq("status", estado)
        .select("company, title");
      if (error) falloAlGuardar("el estado", error);
      if (!data.length) {
        const actual = await supabase
          .from("job_posts")
          .select("id")
          .eq("id", id)
          .maybeSingle();
        if (actual.error) fallo("el aviso", actual.error);
        if (!actual.data) throw new Error(NO_ENCONTRADO);
        return "Ese aviso ya estaba en ese estado. No se cambió nada.";
      }
      avisar.alCambiar?.(`${nombre(data[0])}: pasó a ${statusLabel(estado)}`);
      return "Estado cambiado.";
    },
  });

  const guardarPostulacion = betaZodTool({
    name: "guardar_postulacion",
    description:
      "Guarda en un aviso el texto de la postulación, para que la persona lo copie y lo mande por su cuenta. No lo envía a nadie. Antes hay que haber leído el perfil y el texto de ese aviso en esta misma pregunta.",
    inputSchema: z.object({
      id: ID.describe("El id del aviso, tal como lo devuelve ver_avisos"),
      texto: z
        .string()
        .trim()
        .min(1)
        .max(8000)
        .describe("El texto completo, listo para mandar, sin Markdown"),
      reemplazar: z
        .boolean()
        .default(false)
        .describe(
          "true solo si la persona confirmó en el chat que quiere reemplazar o cambiar la postulación que ya tenía guardada",
        ),
    }),
    run: async ({ id, texto, reemplazar }) => {
      exigirLectura(id);
      contarCambio();
      const cambio = supabase
        .from("job_posts")
        .update({ application_draft: texto })
        .eq("id", id);
      // Sin permiso, solo se guarda si no había otra. Lo controla la misma
      // actualización, así nunca se pisa una por error.
      const { data, error } = await (
        reemplazar ? cambio : cambio.is("application_draft", null)
      ).select("company, title");
      if (error) falloAlGuardar("la postulación", error);
      if (!data.length) {
        throw new Error(
          "No se guardó: ese aviso ya tiene una postulación (o ya no existe). Preguntale a la persona si quiere reemplazarla, porque la anterior se pierde.",
        );
      }
      avisar.alCambiar?.(`${nombre(data[0])}: postulación guardada`);
      return "Postulación guardada en el detalle del aviso.";
    },
  });

  const buscar = betaZodTool({
    name: "buscar_empresa",
    description:
      "Busca en la web información pública de una empresa y devuelve un resumen. La app le muestra las fuentes a la persona al final de tu respuesta. Usala solo si la persona pide información de una empresa.",
    inputSchema: z.object({
      empresa: z.string().trim().min(1).max(200),
      pista: z
        .string()
        .trim()
        .max(60)
        .optional()
        .describe(
          "Rubro, ciudad o país de la empresa, para no confundirla con otra. Nunca datos de la persona.",
        ),
    }),
    run: async ({ empresa, pista }) => {
      if (busquedas >= TOPES.busquedasPorPregunta) {
        throw new Error(
          `Solo se pueden buscar ${TOPES.busquedasPorPregunta} empresas por pregunta. Respondé con lo que tenés.`,
        );
      }
      if (!(await esEmpresaConocida(empresa))) {
        throw new Error(
          "Solo se puede buscar una empresa que la persona nombró en el chat o que está en sus avisos. Usá el nombre tal como figura ahí o preguntale cuál es.",
        );
      }
      busquedas += 1;
      try {
        const { resumen, fuentes } = await buscarEmpresa({
          empresa,
          pista,
          modelo: avisar.modelo,
          signal: avisar.signal,
          alGastar: avisar.alGastar,
        });
        if (!fuentes.length) {
          return JSON.stringify({
            encontrado: false,
            nota: "No apareció información con una fuente que la respalde. Decíselo a la persona y no completes de memoria.",
          });
        }
        avisar.alBuscar?.(fuentes);
        return JSON.stringify({
          encontrado: true,
          resumen_de_la_web: resumen,
          fuentes: fuentes.map((f) => f.titulo),
        });
      } catch (error) {
        if (avisar.signal?.aborted) throw error;
        console.error("Agente: falló la búsqueda web:", error);
        throw new Error(
          "La búsqueda en la web falló. Decíselo a la persona y no completes de memoria.",
        );
      }
    },
  });

  return {
    verAvisos,
    verAviso,
    verPerfil,
    puntuarAviso,
    cambiarEstado,
    guardarPostulacion,
    buscarEmpresa: buscar,
  };
}
