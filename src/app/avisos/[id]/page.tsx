import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FreshOnReturn } from "@/lib/fresh-on-return";
import { createClient } from "@/lib/supabase/server";
import {
  deleteJob,
  updateJob,
  updateJobDraft,
  updateJobStatus,
} from "../actions";
import { UUID_RE, isWebUrl, statusLabel } from "../job-fields";
import { JobForm } from "../job-form";
import { DeleteButton } from "./delete-button";
import { DraftForm } from "./draft-form";
import { StatusForm } from "./status-form";

export const metadata: Metadata = { title: "Aviso · TrackHire" };

const AVISOS: Record<string, string> = {
  estado: "Listo, se guardó el estado.",
  datos: "Listo, se guardaron los cambios del aviso.",
  postulacion: "Listo, se guardó la postulación.",
  "sin-postulacion": "Listo, se borró la postulación.",
};

export default function JobPage({
  params,
  searchParams,
}: PageProps<"/avisos/[id]">) {
  return (
    <main className="flex flex-1 justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl">
        <Link href="/" className="text-sm text-zinc-500 underline">
          ← Volver a mis avisos
        </Link>
        <Suspense fallback={<p className="mt-4 text-zinc-500">Cargando…</p>}>
          <JobDetail params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

function NotFound() {
  return (
    <p className="mt-6">
      No encontramos ese aviso. Puede que lo hayas borrado.{" "}
      <Link href="/" className="underline">
        Ver mis avisos
      </Link>
    </p>
  );
}

async function JobDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/avisos/[id]">["params"];
  searchParams: PageProps<"/avisos/[id]">["searchParams"];
}) {
  // Depende de quién entró, así que se arma en cada visita.
  await connection();
  const { id } = await params;
  const { guardado } = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  if (!UUID_RE.test(id)) return <NotFound />;

  // La seguridad de la base (RLS) solo devuelve el aviso si es tuyo.
  const { data: job, error } = await supabase
    .from("job_posts")
    .select(
      "id, company, title, url, description, status, score, score_reason, application_draft, updated_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("No se pudo leer el aviso:", error);
    return (
      <p role="alert" className="mt-6 text-sm text-red-600">
        No se pudo cargar el aviso. Probá recargar la página en un rato.
      </p>
    );
  }
  if (!job) return <NotFound />;

  // Cada formulario se arma de cero si cambia el usuario o su propio dato
  // guardado (lección del día 2: nunca mostrar datos viejos o ajenos). Si
  // cambia otra cosa, como el puntaje, no se pierde lo que estás escribiendo.
  const clave = (...datos: string[]) =>
    JSON.stringify([auth.user.id, job.id, ...datos]);
  const aviso = typeof guardado === "string" ? AVISOS[guardado] : undefined;

  return (
    <div className="mt-3 flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{job.company}</h1>
        {job.title && <p className="text-zinc-600 dark:text-zinc-400">{job.title}</p>}
      </div>

      {aviso && (
        <p
          role="status"
          className="rounded-md border border-green-700 px-3 py-2 text-sm text-green-700"
        >
          {aviso}
        </p>
      )}

      <section className="flex flex-col gap-2">
        <p className="text-sm text-zinc-500">
          Estado actual: <strong>{statusLabel(job.status)}</strong>
        </p>
        <FreshOnReturn key={clave(job.status)}>
          <StatusForm
            action={updateJobStatus.bind(null, job.id)}
            current={job.status}
          />
        </FreshOnReturn>
      </section>

      <section>
        <h2 className="mb-1 font-semibold">Puntaje</h2>
        {job.score === null ? (
          <p className="text-sm text-zinc-500">
            Sin puntaje todavía. Pedile al agente: “Puntuá mis avisos”.
          </p>
        ) : (
          <p>
            <strong>{job.score}</strong>/100
            {job.score_reason && (
              <span className="block text-sm text-zinc-600 dark:text-zinc-400">
                {job.score_reason}
              </span>
            )}
          </p>
        )}
      </section>

      {job.url && (
        <section>
          <h2 className="mb-1 font-semibold">Link</h2>
          {isWebUrl(job.url) ? (
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-sm underline"
            >
              {job.url}
            </a>
          ) : (
            <p className="break-all text-sm">{job.url}</p>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-1 font-semibold">Texto del aviso</h2>
        <p className="whitespace-pre-wrap rounded-md bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
          {job.description}
        </p>
      </section>

      {job.application_draft && (
        <section>
          <h2 className="mb-1 font-semibold">Postulación</h2>
          <p className="whitespace-pre-wrap rounded-md bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
            {job.application_draft}
          </p>
          <FreshOnReturn key={clave(job.application_draft)}>
            <DraftForm
              action={updateJobDraft.bind(null, job.id, job.updated_at)}
              draft={job.application_draft}
            />
          </FreshOnReturn>
        </section>
      )}

      {/* Todo el panel se arma de cero al guardar y al volver a la página,
          así queda cerrado y se ve el aviso normal. */}
      <FreshOnReturn
        key={clave(job.company, job.title, job.url, job.description)}
      >
        <details className="rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
          <summary className="cursor-pointer font-semibold">
            Editar datos del aviso
          </summary>
          <div className="mt-4">
            <JobForm
              action={updateJob.bind(null, job.id)}
              initial={{
                company: job.company,
                title: job.title,
                url: job.url,
                description: job.description,
              }}
              submitLabel="Guardar cambios"
              requireChanges
            />
          </div>
        </details>
      </FreshOnReturn>

      <section className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <FreshOnReturn key={clave()}>
          <DeleteButton action={deleteJob.bind(null, job.id)} />
        </FreshOnReturn>
      </section>
    </div>
  );
}
