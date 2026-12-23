"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  LIMITE_PREGUNTA,
  recortarCharla,
  type Evento,
  type Fuente,
  type Mensaje,
} from "@/lib/agente/mensajes";

const EJEMPLOS = [
  "¿Qué avisos tengo?",
  "Puntuá mis avisos.",
  "¿Cuál me conviene más y por qué?",
];

const SIN_CONEXION =
  "Se cortó la conexión con el agente. Fijate si tenés internet.";

// Lo que se ve en pantalla: el mensaje y, si hubo, lo que cambió en la app y
// las páginas consultadas.
type MensajeVisto = Mensaje & { cambios?: string[]; fuentes?: Fuente[] };

// Un cambio que estaba en marcha se guarda igual aunque se corte la respuesta.
const PUDO_CAMBIAR =
  "Si habías pedido un cambio, puede haberse guardado: fijate en tus avisos.";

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
  const router = useRouter();
  const [mensajes, setMensajes] = useState<MensajeVisto[]>([]);
  const [texto, setTexto] = useState("");
  const [respuesta, setRespuesta] = useState("");
  // Cambios ya guardados de la pregunta en curso, o de una que se cortó.
  const [cambios, setCambios] = useState<string[]>([]);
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
    const charla: MensajeVisto[] = [
      ...anteriores,
      { role: "user", content: contenido },
    ];
    setMensajes(charla);
    setTexto("");
    setRespuesta("");
    setCambios([]);
    setError(null);
    setPaso("Pensando…");
    const hechos: string[] = [];
    let fuentes: Fuente[] = [];
    let empezo = false;
    let termino = false;

    try {
      const res = await fetch("/api/agente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usuario,
          mensajes: recortarCharla(
            charla.map(({ role, content }) => ({ role, content })),
          ),
        }),
        signal: pedido.signal,
      });
      if (!res.ok || !res.body) {
        const datos = await res.json().catch(() => null);
        throw new ErrorVisible(datos?.error ?? "Algo falló. Probá de nuevo.");
      }

      empezo = true;
      let completa = "";
      for await (const evento of leerEventos(res.body)) {
        if (pedido.signal.aborted) return;
        if (evento.tipo === "paso") {
          setPaso(evento.texto);
        } else if (evento.tipo === "texto") {
          completa += evento.texto;
          setRespuesta(completa);
          setPaso("Escribiendo…");
        } else if (evento.tipo === "cambio") {
          hechos.push(evento.texto);
          setCambios([...hechos]);
        } else if (evento.tipo === "fuentes") {
          fuentes = evento.fuentes;
        } else if (evento.tipo === "error") {
          throw new ErrorVisible(evento.mensaje);
        } else {
          termino = true;
        }
      }
      if (pedido.signal.aborted) return;
      if (!termino) throw new ErrorVisible(SIN_CONEXION);
      setMensajes([
        ...charla,
        { role: "assistant", content: completa, cambios: hechos, fuentes },
      ]);
      setCambios([]);
    } catch (e) {
      // Si tocó "Nueva conversación", no hay nada que avisar.
      if (pedido.signal.aborted) return;
      // La pregunta vuelve al cuadro, así no hay que escribirla de nuevo.
      // Si mientras tanto escribió otra cosa, se respeta lo nuevo.
      setMensajes(anteriores);
      setTexto((actual) => actual || contenido);
      const motivo = e instanceof ErrorVisible ? e.message : SIN_CONEXION;
      // Los cambios que llegaron a avisarse se muestran aparte.
      const dudoso = motivo === SIN_CONEXION && hechos.length === 0;
      setError(dudoso ? `${motivo} ${PUDO_CAMBIAR}` : motivo);
    } finally {
      // El inicio y el detalle tienen que mostrar los datos nuevos. Si se cortó,
      // no se sabe si algo cambió: se actualizan por las dudas.
      if (hechos.length > 0 || (empezo && !termino)) router.refresh();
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
    setCambios([]);
    setPaso(null);
    setError(ocupado ? `Se frenó la respuesta. ${PUDO_CAMBIAR}` : null);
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
          <div key={i} className="flex flex-col gap-2">
            {m.cambios && <Cambios lista={m.cambios} />}
            <Burbuja de={m.role} texto={m.content} />
            {m.fuentes && <Fuentes lista={m.fuentes} />}
          </div>
        ))}
        {error && cambios.length > 0 && (
          <p className="text-sm">
            La respuesta se cortó, pero estos cambios ya quedaron guardados:
          </p>
        )}
        <Cambios lista={cambios} />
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

function Cambios({ lista }: { lista: string[] }) {
  if (lista.length === 0) return null;
  return (
    <ul
      aria-label="Cambios guardados"
      className="flex max-w-[90%] flex-col gap-1 self-start rounded-md border border-green-700 px-3 py-2 text-sm break-words text-green-700 dark:border-green-500 dark:text-green-500"
    >
      {lista.map((texto, i) => (
        <li key={i}>✓ {texto}</li>
      ))}
    </ul>
  );
}

// Son los únicos links del chat: vienen del buscador. Una dirección que escriba
// el modelo queda como texto, porque un aviso tramposo podría haberla sugerido.
function Fuentes({ lista }: { lista: Fuente[] }) {
  if (lista.length === 0) return null;
  return (
    <div className="max-w-[90%] self-start text-sm">
      <p className="text-zinc-500">Fuentes</p>
      <ul className="flex flex-col gap-1">
        {lista.map(({ titulo, url }) => (
          <li key={url} className="break-words">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {titulo || url}
            </a>{" "}
            <span className="text-zinc-500">({new URL(url).hostname})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
