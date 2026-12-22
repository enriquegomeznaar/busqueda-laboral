// Qué modelo usa el agente. Para cambiarlo, se toca solo esta línea.
export const MODELO = "claude-opus-5-6";

// Topes de cada pedido: evitan respuestas eternas y gastos inesperados.
export const TOPES = {
  // Tokens que puede escribir en cada vuelta (incluye lo que piensa).
  tokensPorVuelta: 16000,
  // Cuántas veces puede ir a buscar datos antes de contestar.
  vueltas: 8,
  // Cuántos avisos completos puede leer de una vez.
  avisosPorLectura: 10,
  // Cuántos avisos completos puede leer en total para contestar una pregunta.
  avisosPorPregunta: 20,
  // Segundos para contestar. Tiene que ser menor que maxDuration de la ruta.
  segundos: 110,
} as const;
