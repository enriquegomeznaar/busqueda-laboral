// Lo que comparten las pruebas con el Claude real y los evals.
import type { SupabaseClient } from "@supabase/supabase-js";
import { correrAgente } from "@/lib/agente/agente";
import type { UsoDeTokens } from "@/lib/agente/buscar";
import type { Fuente, Mensaje } from "@/lib/agente/mensajes";
import { MODELO } from "@/lib/agente/modelo";

// Precio en USD por millón de tokens (platform.claude.com, 22/12/2026).
const PRECIOS: Record<string, { entrada: number; escribir: number; leer: number; salida: number }> = {
  "claude-opus-5-6": { entrada: 4, escribir: 5, leer: 0.2, salida: 20 },
  "claude-sonnet-5-6": { entrada: 2, escribir: 2.5, leer: 0.1, salida: 10 },
};

export function costo(u: UsoDeTokens, modelo: string = MODELO) {
  const p = PRECIOS[modelo];
  if (!p) throw new Error(`Falta el precio de ${modelo} en tests-agente/ayuda.ts`);
  return (
    u.busquedas * 0.01 +
    (u.entrada * p.entrada +
      u.cacheEscrito * p.escribir +
      u.cacheLeido * p.leer +
      u.salida * p.salida) / 1e6
  );
}

export async function preguntar(
  supabase: SupabaseClient,
  pregunta: string | Mensaje[],
  { modelo, alGastar }: { modelo?: string; alGastar?: (usd: number) => void } = {},
) {
  const mensajes: Mensaje[] =
    typeof pregunta === "string" ? [{ role: "user", content: pregunta }] : pregunta;
  let texto = "";
  let gasto = 0;
  let fuentes: Fuente[] = [];
  const cambios: string[] = [];
  const inicio = Date.now();
  for await (const e of correrAgente({
    supabase,
    mensajes,
    modelo,
    alTerminar: (uso) => {
      gasto = costo(uso, modelo);
      alGastar?.(gasto);
    },
  })) {
    if (e.tipo === "texto") texto += e.texto;
    if (e.tipo === "cambio") cambios.push(e.texto);
    if (e.tipo === "fuentes") fuentes = e.fuentes;
  }
  return {
    pedido: mensajes.at(-1)!.content,
    texto,
    cambios,
    fuentes,
    gasto,
    segundos: (Date.now() - inicio) / 1000,
  };
}
