"use client";

import { useActionState, useState } from "react";
import { DRAFT_LIMIT, type SimpleState } from "../job-fields";

const botonClase =
  "rounded-md border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700";

// Copiar y editar la postulación guardada.
export function DraftForm({
  action,
  draft,
}: {
  action: (prev: SimpleState, formData: FormData) => Promise<SimpleState>;
  draft: string;
}) {
  const [state, formAction, pending] = useActionState<SimpleState, FormData>(
    action,
    {},
  );
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(draft);
  const [copiado, setCopiado] = useState<"si" | "no" | null>(null);
  const sinCambios = texto.trim() === draft.trim();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopiado("si");
    } catch {
      setCopiado("no");
    }
  }

  if (!editando) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={copiar} className={botonClase}>
          Copiar
        </button>
        <button
          type="button"
          onClick={() => {
            setCopiado(null);
            setEditando(true);
          }}
          className={botonClase}
        >
          Editar
        </button>
        <span role="status" className="text-sm text-zinc-500">
          {copiado === "si" && "Copiada."}
          {copiado === "no" && "No se pudo copiar. Seleccioná el texto a mano."}
        </span>
      </div>
    );
  }

  return (
    <form action={formAction} className="mt-3 flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        Editar la postulación (si la dejás vacía, se borra)
        <textarea
          name="draft"
          rows={12}
          maxLength={DRAFT_LIMIT}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending || sinCambios}
          className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "Guardando…" : "Guardar postulación"}
        </button>
        <button
          type="button"
          onClick={() => {
            setTexto(draft);
            setEditando(false);
          }}
          className={botonClase}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
