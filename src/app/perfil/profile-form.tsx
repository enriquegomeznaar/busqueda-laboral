"use client";

import { useActionState, useState } from "react";
import { formChanged } from "@/lib/form-changed";
import { saveProfile } from "./actions";
import {
  LIMITS,
  WORK_MODES,
  type ProfileValues,
  type SaveState,
} from "./profile-fields";

const inputClass =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";

export function ProfileForm({ initial }: { initial: ProfileValues }) {
  const [state, formAction, pending] = useActionState<SaveState, FormData>(
    saveProfile,
    { status: "idle", values: initial },
  );
  // Si cambiás algo después de guardar, el aviso de "se guardó" ya no vale.
  const [editedSinceSubmit, setEditedSinceSubmit] = useState(false);
  // Solo se puede guardar si algo es distinto de lo guardado.
  const [changed, setChanged] = useState(false);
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
      <label className="flex flex-col gap-1 text-sm">
        Texto de tu CV
        <textarea
          name="cv_text"
          defaultValue={v.cv_text}
          rows={12}
          maxLength={LIMITS.cv_text}
          placeholder="Pegá acá el texto completo de tu CV."
          className={`${inputClass} min-h-48 resize-y`}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Rol que buscás
        <input
          name="desired_role"
          defaultValue={v.desired_role}
          maxLength={LIMITS.desired_role}
          placeholder="Ej.: Analista de datos"
          className={inputClass}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Sueldo pretendido
        <input
          name="salary_expectation"
          defaultValue={v.salary_expectation}
          maxLength={LIMITS.salary_expectation}
          placeholder="Ej.: ARS 2.000.000 brutos por mes"
          className={inputClass}
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Modalidad
          <select
            name="work_mode"
            defaultValue={v.work_mode}
            className={inputClass}
          >
            {WORK_MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          Ubicación
          <input
            name="location"
            defaultValue={v.location}
            maxLength={LIMITS.location}
            placeholder="Ej.: CABA, Argentina"
            className={inputClass}
          />
        </label>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={pending || !changed}
          className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-50 sm:w-auto dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>

        <p
          role="status"
          aria-live="polite"
          className={`text-sm ${state.status === "error" ? "text-red-600" : "text-green-700"}`}
        >
          {!pending && !editedSinceSubmit && state.message}
        </p>
        {!changed && !state.message && (
          <p className="text-sm text-zinc-500">No hay cambios para guardar.</p>
        )}
      </div>
    </form>
  );
}
