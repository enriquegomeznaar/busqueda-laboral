"use client";

import { useActionState } from "react";
import type { SimpleState } from "../job-fields";

export function DeleteButton({
  action,
}: {
  action: () => Promise<SimpleState>;
}) {
  const [state, formAction, pending] = useActionState<SimpleState>(
    action,
    {},
  );

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (
          !window.confirm(
            "¿Seguro que querés borrar este aviso? No se puede deshacer.",
          )
        ) {
          e.preventDefault();
        }
      }}
      className="flex flex-col gap-2 sm:flex-row sm:items-center"
    >
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-red-600 px-4 py-2 text-red-600 disabled:opacity-50"
      >
        {pending ? "Borrando…" : "Borrar aviso"}
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
