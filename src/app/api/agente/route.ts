import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { correrAgente, ErrorDelAgente } from "@/lib/agente/agente";
import { leerMensajes, type Evento } from "@/lib/agente/mensajes";
import { MODELO, TOPES } from "@/lib/agente/modelo";
import { createClient } from "@/lib/supabase/server";

// Segundos que Vercel le da a esta ruta (un poco más que TOPES.segundos).
export const maxDuration = 120;

const responderError = (status: number, error: string) =>
  Response.json({ error }, { status });

// Errores pasajeros de Claude. Si aparecen con la respuesta ya empezada, el SDK
// solo informa el tipo, sin el código HTTP.
const PASAJEROS = ["overloaded_error", "api_error", "rate_limit_error"];

// Traduce los errores técnicos a algo que se entienda.
function mensajeDeError(error: unknown, tardoDemasiado: boolean): string {
  if (error instanceof ErrorDelAgente) return error.message;
  if (tardoDemasiado) {
    return "El agente tardó demasiado. Probá de nuevo o con una pregunta más puntual.";
  }
  if (
    error instanceof Anthropic.RateLimitError ||
    error instanceof Anthropic.InternalServerError ||
    (error instanceof Anthropic.APIError &&
      PASAJEROS.includes(error.type ?? ""))
  ) {
    return "El agente está muy ocupado. Probá de nuevo en un minuto.";
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return "No se pudo conectar con el agente. Probá de nuevo en un rato.";
  }
  if (error instanceof Anthropic.APIError) {
    return "El agente no está disponible: puede ser un problema de saldo o de configuración.";
  }
  return "Algo falló al responder. Probá de nuevo.";
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return responderError(401, "Se cerró tu sesión. Volvé a entrar.");
  }

  const body = await request.json().catch(() => null);
  const pedido = leerMensajes(body);
  if (!pedido.ok) return responderError(400, pedido.error);
  // Si en otra pestaña entró otra cuenta, no se mezclan las dos charlas.
  if (body.usuario !== data.user.id) {
    return responderError(409, "Cambió la cuenta con la que entraste. Recargá la página.");
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Agente: falta ANTHROPIC_API_KEY.");
    return responderError(503, "El agente todavía no está configurado.");
  }

  // Tope diario por persona. Si no se puede controlar, no se responde: es lo
  // que evita que alguien gaste todo el saldo.
  const cupo = await supabase.rpc("registrar_pregunta_agente");
  if (cupo.error) {
    console.error("Agente: no se pudo controlar el límite diario:", cupo.error);
    return responderError(503, "El agente no está disponible. Probá en un rato.");
  }
  if (cupo.data !== true) {
    return responderError(429, "Llegaste al límite de preguntas de hoy. Mañana podés seguir.");
  }

  // Se corta si la persona cierra la página o si tarda demasiado: así no se
  // sigue gastando en una respuesta que nadie va a leer.
  const cancelado = new AbortController();
  const limite = AbortSignal.timeout(TOPES.segundos * 1000);
  const signal = AbortSignal.any([request.signal, cancelado.signal, limite]);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const seFue = () => cancelado.signal.aborted || request.signal.aborted;
      const mandar = (evento: Evento) => {
        if (!seFue()) {
          controller.enqueue(encoder.encode(JSON.stringify(evento) + "\n"));
        }
      };
      try {
        const eventos = correrAgente({
          supabase,
          mensajes: pedido.mensajes,
          signal,
          // Solo cantidades, nunca el contenido de la charla.
          alTerminar: (uso) =>
            console.info(
              "Agente: uso",
              JSON.stringify({ modelo: MODELO, ...uso }),
            ),
        });
        for await (const evento of eventos) mandar(evento);
        mandar({ tipo: "fin" });
      } catch (error) {
        if (!seFue() && !(error instanceof ErrorDelAgente)) {
          console.error("Agente: falló la respuesta:", error);
        }
        mandar({ tipo: "error", mensaje: mensajeDeError(error, limite.aborted) });
      }
      // Si la persona ya cerró, el canal está cerrado y no hay que hacer nada.
      if (!cancelado.signal.aborted) controller.close();
    },
    cancel() {
      cancelado.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
