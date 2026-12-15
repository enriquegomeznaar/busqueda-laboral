import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FreshOnReturn } from "@/lib/fresh-on-return";
import { createClient } from "@/lib/supabase/server";
import { createJob } from "../actions";
import { EMPTY_JOB } from "../job-fields";
import { JobForm } from "../job-form";

export const metadata: Metadata = { title: "Cargar aviso · Búsqueda laboral" };

export default function NewJobPage() {
  return (
    <main className="flex flex-1 justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl">
        <Link href="/" className="text-sm text-zinc-500 underline">
          ← Volver al inicio
        </Link>
        <h1 className="mt-3 mb-1 text-2xl font-semibold">Cargar aviso</h1>
        <p className="mb-6 text-sm text-zinc-500">
          Pegá el texto del aviso y completá la empresa. El agente lo va a
          comparar con tu perfil.
        </p>
        <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
          <NewJobLoader />
        </Suspense>
      </div>
    </main>
  );
}

async function NewJobLoader() {
  // Depende de quién entró, así que se arma en cada visita.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  // La key arma el formulario de cero si cambia el usuario.
  return (
    <FreshOnReturn key={data.user.id}>
      <JobForm
        action={createJob}
        initial={EMPTY_JOB}
        submitLabel="Guardar aviso"
      />
    </FreshOnReturn>
  );
}
