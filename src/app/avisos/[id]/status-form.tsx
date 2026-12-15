"use client";

import { useActionState, useState } from "react";
import { JOB_STATUSES, type SimpleState } from "../job-fields";

export function StatusForm({
  action,
  current,
}: {
  action: (prev: SimpleState, formData: FormData) => Promise<SimpleState>;
  current: string;
}) {
  const [state, formAction, pending] = useActionState<SimpleState, FormData>(
    action,
    {},
  );
  // Solo se puede guardar si elegiste un estado distinto del actual.
  const [selected, setSelected] = useState(current);
  const sinCambios = selected === current;

  return (
    <form
      action={formAction}
      className="flex flex-col gap-2 sm:flex-row sm:items-center"
    >
      <label className="flex items-center gap-2 text-sm">
        Estado
        <select
          name="status"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="rounded-md border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
        >
          {JOB_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={pending || sinCambios}
        className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Guardando…" : "Guardar estado"}
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
