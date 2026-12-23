// Lo que viaja entre la pantalla del chat y el servidor. Lo usan los dos
// lados, así que acá no va nada secreto.
export type Mensaje = { role: "user" | "assistant"; content: string };

// Lo que el servidor va mandando mientras el agente trabaja (una línea de
// JSON por cada uno).
export type Evento =
  | { tipo: "paso"; texto: string }
  | { tipo: "texto"; texto: string }
  // Algo que ya quedó cambiado en la base. Lo avisa la app, no el modelo.
  | { tipo: "cambio"; texto: string }
  // Páginas que respaldan una búsqueda. Las da el buscador, no el modelo.
  | { tipo: "fuentes"; fuentes: Fuente[] }
  | { tipo: "fin" }
  | { tipo: "error"; mensaje: string };

export type Fuente = { titulo: string; url: string };

export const LIMITE_PREGUNTA = 4000;
export const LIMITE_RESPUESTA = 60000;
export const LIMITE_MENSAJES = 21;
// Largo de toda la charla junta: cada pregunta la manda entera y se paga.
export const LIMITE_CHARLA = 80000;

const largo = (mensajes: Mensaje[]) =>
  mensajes.reduce((total, m) => total + m.content.length, 0);

// La charla que se manda: los últimos mensajes, empezando siempre por uno
// de la persona (lo exige la API).
export function recortarCharla(mensajes: Mensaje[]): Mensaje[] {
  let ultimos = mensajes.slice(-LIMITE_MENSAJES);
  if (ultimos[0]?.role !== "user") ultimos = ultimos.slice(1);
  // Si es muy larga, se olvida de a una pregunta con su respuesta.
  while (ultimos.length > 1 && largo(ultimos) > LIMITE_CHARLA) {
    ultimos = ultimos.slice(2);
  }
  return ultimos;
}

// Revisa lo que llega del navegador: nunca se confía en eso a ciegas.
export function leerMensajes(
  body: unknown,
): { ok: true; mensajes: Mensaje[] } | { ok: false; error: string } {
  const invalido = { ok: false, error: "El pedido no es válido." } as const;
  if (typeof body !== "object" || body === null) return invalido;
  const lista = (body as { mensajes?: unknown }).mensajes;
  if (!Array.isArray(lista) || lista.length === 0) return invalido;
  const muyLarga = {
    ok: false,
    error: "La conversación es muy larga. Empezá una nueva.",
  } as const;
  if (lista.length > LIMITE_MENSAJES) return muyLarga;

  const mensajes: Mensaje[] = [];
  for (const [i, item] of lista.entries()) {
    if (typeof item !== "object" || item === null) return invalido;
    const { role, content } = item as Record<string, unknown>;
    // Tienen que alternarse: persona, agente, persona…
    if (role !== (i % 2 === 0 ? "user" : "assistant")) return invalido;
    if (typeof content !== "string" || !content.trim()) return invalido;
    const limite = role === "user" ? LIMITE_PREGUNTA : LIMITE_RESPUESTA;
    if (content.length > limite) {
      return {
        ok: false,
        error: `El mensaje es muy largo (máximo ${LIMITE_PREGUNTA} caracteres).`,
      };
    }
    mensajes.push({ role, content } as Mensaje);
  }
  if (mensajes.at(-1)!.role !== "user") return invalido;
  if (largo(mensajes) > LIMITE_CHARLA) return muyLarga;
  return { ok: true, mensajes };
}
