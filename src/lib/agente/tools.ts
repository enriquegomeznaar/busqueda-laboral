import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { TOPES } from "./modelo";

// Lo que se muestra en pantalla mientras el agente usa cada tool.
export const PASOS: Record<string, string> = {
  ver_avisos: "Mirando tus avisos…",
  ver_aviso: "Leyendo los avisos en detalle…",
  ver_perfil: "Mirando tu perfil…",
};

function fallo(que: string, error: unknown): never {
  console.error(`Agente: no se pudo leer ${que}:`, error);
  // Este texto lo recibe el agente, no la persona.
  throw new Error(
    `No se pudo leer ${que} por un problema técnico. No significa que no haya datos.`,
  );
}

// Tools de lectura. Reciben el cliente de Supabase con la sesión de quien
// pregunta: la seguridad de la base (RLS) solo les devuelve lo de esa persona.
export function crearTools(supabase: SupabaseClient) {
  // Se crean de nuevo en cada pregunta, así que esto cuenta por pregunta.
  let leidos = 0;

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
        .array(z.string().regex(/^[0-9a-f-]{36}$/i))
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
      return JSON.stringify({ perfil: data });
    },
  });

  return { verAvisos, verAviso, verPerfil };
}
