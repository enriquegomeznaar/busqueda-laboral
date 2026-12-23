// Qué modelo usa el agente. Para cambiarlo, se toca solo esta línea. Se eligió
// Sonnet el día 8: en los evals rindió igual que Opus y costó casi la mitad.
export const MODELO = "claude-sonnet-5-6";

// Topes de cada pedido: evitan respuestas eternas y gastos inesperados.
export const TOPES = {
  // Tokens que puede escribir en cada vuelta (incluye lo que piensa).
  tokensPorVuelta: 16000,
  // Cuántas veces puede usar sus tools antes de contestar.
  vueltas: 12,
  // Cuántos avisos completos puede leer de una vez.
  avisosPorLectura: 10,
  // Cuántos avisos completos puede leer en total para contestar una pregunta.
  avisosPorPregunta: 20,
  // Cuántos cambios (puntajes, estados, postulaciones) puede hacer por pregunta.
  cambiosPorPregunta: 20,
  // Cuántas empresas puede buscar en la web por pregunta, cuántas consultas
  // puede hacer por cada una y cuántos segundos tiene.
  busquedasPorPregunta: 2,
  consultasPorBusqueda: 2,
  segundosBusqueda: 45,
  // Segundos para contestar. Tiene que ser menor que maxDuration de la ruta.
  segundos: 110,
} as const;
