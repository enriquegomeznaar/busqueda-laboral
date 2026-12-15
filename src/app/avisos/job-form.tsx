"use client";

import { useActionState, useState } from "react";
import { formChanged } from "@/lib/form-changed";
import { JOB_LIMITS, type JobFormState, type JobValues } from "./job-fields";

const inputClass =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";

// Formulario de un aviso: se usa para cargar uno nuevo y para editarlo.
export function JobForm({
  action,
  initial,
  submitLabel,
  requireChanges = false,
}: {
  action: (prev: JobFormState, formData: FormData) => Promise<JobFormState>;
  initial: JobValues;
  submitLabel: string;
  // Al editar: solo se puede guardar si algo es distinto de lo guardado.
  requireChanges?: boolean;
}) {
  const [state, formAction, pending] = useActionState<JobFormState, FormData>(
    action,
    { status: "idle", values: initial },
  );
  // Si cambiás algo después del error, el mensaje viejo ya no vale.
  const [editedSinceSubmit, setEditedSinceSubmit] = useState(false);
  const [changed, setChanged] = useState(false);
  const sinCambios = requireChanges && !changed;
  const v = state.values;

  return (
    <form
      action={formAction}
      onSubmit={() => setEditedSinceSubmit(false)}
      onChange={(e) => {
        setEditedSinceSubmit(true);
        setChanged(formChanged(e.currentTarget, initial));
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Empresa *
          <input
            name="company"
            defaultValue={v.company}
            required
            maxLength={JOB_LIMITS.company}
            placeholder="Ej.: Mercado Libre"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Puesto
          <input
            name="title"
            defaultValue={v.title}
            maxLength={JOB_LIMITS.title}
            placeholder="Ej.: Analista de datos"
            className={inputClass}
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        Link del aviso
        <input
          name="url"
          type="url"
          defaultValue={v.url}
          maxLength={JOB_LIMITS.url}
          placeholder="https://…"
          className={inputClass}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Texto del aviso *
        <textarea
          name="description"
          defaultValue={v.description}
          required
          rows={12}
          maxLength={JOB_LIMITS.description}
          placeholder="Pegá acá el texto completo del aviso."
          className={`${inputClass} min-h-48 resize-y`}
        />
      </label>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={pending || sinCambios}
          className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-50 sm:w-auto dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "Guardando…" : submitLabel}
        </button>
        <p role="alert" aria-live="polite" className="text-sm text-red-600">
          {!pending && !editedSinceSubmit && state.message}
        </p>
        {sinCambios && !state.message && (
          <p className="text-sm text-zinc-500">No hay cambios para guardar.</p>
        )}
      </div>
      <p className="text-xs text-zinc-500">* Obligatorio</p>
    </form>
  );
}
