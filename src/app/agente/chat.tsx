"use client";

import { useRef, useState } from "react";
import {
  LIMITE_PREGUNTA,
  recortarCharla,
  type Evento,
  type Mensaje,
} from "@/lib/agente/mensajes";

const EJEMPLOS = [
  "¿Qué avisos tengo?",
  "¿Cuál me conviene más y por qué?",
  "¿Qué me falta para el puesto que mejor encaja conmigo?",
];

const SIN_CONEXION =
  "Se cortó la conexión con el agente. Fijate si tenés internet y probá de nuevo.";

// Error con un mensaje listo para mostrar.
class ErrorVisible extends Error {}

// Lee la respuesta a medida que llega: una línea de JSON por evento.
async function* leerEventos(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pendiente = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    const lineas = (pendiente + decoder.decode(value, { stream: true })).split(
      "\n",
    );
    pendiente = lineas.pop()!;
    for (const linea of lineas) if (linea) yield JSON.parse(linea) as Evento;
  }
}

export function Chat({ usuario }: { usuario: string }) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [respuesta, setRespuesta] = useState("");
  const [paso, setPaso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enCurso = useRef<AbortController | null>(null);
  const ocupado = paso !== null;

  async function preguntar(pregunta: string) {
    const contenido = pregunta.trim();
    if (!contenido || enCurso.current) return;

    const pedido = new AbortController();
    enCurso.current = pedido;
    const anteriores = mensajes;
    const charla: Mensaje[] = [
      ...anteriores,
      { role: "user", content: contenido },
    ];
    setMensajes(charla);
    setTexto("");
    setRespuesta("");
    setError(null);
    setPaso("Pensando…");

    try {
      const res = await fetch("/api/agente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario, mensajes: recortarCharla(charla) }),
        signal: pedido.signal,
      });
      if (!res.ok || !res.body) {
        const datos = await res.json().catch(() => null);
        throw new ErrorVisible(datos?.error ?? "Algo falló. Probá de nuevo.");
      }

      let completa = "";
      let termino = false;
      for await (const evento of leerEventos(res.body)) {
        if (pedido.signal.aborted) return;
        if (evento.tipo === "paso") {
          setPaso(evento.texto);
        } else if (evento.tipo === "texto") {
          completa += evento.texto;
          setRespuesta(completa);
          setPaso("Escribiendo…");
        } else if (evento.tipo === "error") {
          throw new ErrorVisible(evento.mensaje);
        } else {
          termino = true;
        }
      }
      if (pedido.signal.aborted) return;
      if (!termino) throw new ErrorVisible(SIN_CONEXION);
      setMensajes([...charla, { role: "assistant", content: completa }]);
    } catch (e) {
      // Si tocó "Nueva conversación", no hay nada que avisar.
      if (pedido.signal.aborted) return;
      // La pregunta vuelve al cuadro, así no hay que escribirla de nuevo.
      // Si mientras tanto escribió otra cosa, se respeta lo nuevo.
      setMensajes(anteriores);
      setTexto((actual) => actual || contenido);
      setError(e instanceof ErrorVisible ? e.message : SIN_CONEXION);
    }
    enCurso.current = null;
    setRespuesta("");
    setPaso(null);
  }

  function empezarDeNuevo() {
    enCurso.current?.abort();
    enCurso.current = null;
    setMensajes([]);
    setTexto("");
    setRespuesta("");
    setPaso(null);
    setError(null);
  }

  const vacio = mensajes.length === 0;

  return (
    <div className="flex flex-col gap-4">
      {vacio && (
        <div className="flex flex-col gap-2">
          {EJEMPLOS.map((ejemplo) => (
            <button
              key={ejemplo}
              type="button"
              onClick={() => preguntar(ejemplo)}
              className="rounded-md border border-zinc-300 px-3 py-2 text-left text-sm hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              {ejemplo}
            </button>
          ))}
        </div>
      )}

      <div aria-label="Conversación" className="flex flex-col gap-3">
        {mensajes.map((m, i) => (
          <Burbuja key={i} de={m.role} texto={m.content} />
        ))}
        {respuesta && <Burbuja de="assistant" texto={respuesta} />}
      </div>

      {paso && (
        <p role="status" className="animate-pulse text-sm text-zinc-500">
          {paso}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          preguntar(texto);
        }}
        className="flex flex-col gap-2"
      >
        <label htmlFor="pregunta" className="sr-only">
          Tu pregunta
        </label>
        <textarea
          id="pregunta"
          rows={3}
          maxLength={LIMITE_PREGUNTA}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            // Enter manda; Shift+Enter baja de renglón.
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              preguntar(texto);
            }
          }}
          placeholder="Escribí tu pregunta…"
          className="w-full rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-base dark:border-zinc-700"
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={ocupado || !texto.trim()}
            className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            Preguntar
          </button>
          {!vacio && (
            <button
              type="button"
              onClick={empezarDeNuevo}
              className="rounded-md border border-zinc-300 px-4 py-2 dark:border-zinc-700"
            >
              Nueva conversación
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function Burbuja({ de, texto }: { de: Mensaje["role"]; texto: string }) {
  const esPersona = de === "user";
  return (
    <div
      className={`max-w-[90%] rounded-lg px-3 py-2 break-words whitespace-pre-wrap ${
        esPersona
          ? "self-end bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
          : "self-start bg-zinc-100 dark:bg-zinc-800"
      }`}
    >
      <span className="sr-only">{esPersona ? "Vos: " : "Agente: "}</span>
      {texto}
    </div>
  );
}
