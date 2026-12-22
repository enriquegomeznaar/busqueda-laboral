import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { statusLabel } from "./avisos/job-fields";

const AVISOS: Record<string, string> = {
  perfil: "Listo, se guardó tu perfil.",
  aviso: "Listo, se guardó el aviso.",
  borrado: "Listo, se borró el aviso.",
};

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex flex-1 justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl">
        <h1 className="mb-4 text-2xl font-semibold">TrackHire</h1>
        <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
          <Welcome searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Welcome({
  searchParams,
}: {
  searchParams: PageProps<"/">["searchParams"];
}) {
  // Esta parte depende de quién entró, así que se arma en cada visita
  // (Supabase consulta la hora para validar la sesión).
  await connection();
  const { guardado } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  const aviso = typeof guardado === "string" ? AVISOS[guardado] : undefined;

  return (
    <div className="flex flex-col gap-4">
      {aviso && (
        <p
          role="status"
          className="rounded-md border border-green-700 px-3 py-2 text-sm text-green-700"
        >
          {aviso}
        </p>
      )}
      <p className="text-sm text-zinc-500">
        Entraste como <strong>{data.user.email}</strong>.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link
          href="/avisos/nuevo"
          className="rounded-md bg-zinc-900 px-4 py-2 text-center text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          + Cargar aviso
        </Link>
        <Link
          href="/perfil"
          className="rounded-md border border-zinc-300 px-4 py-2 text-center dark:border-zinc-700"
        >
          Mi perfil
        </Link>
        <Link
          href="/agente"
          className="rounded-md border border-zinc-300 px-4 py-2 text-center dark:border-zinc-700"
        >
          Preguntarle al agente
        </Link>
        {/* Formulario común (no acción de Next.js): recarga la página entera al
            salir y así no quedan datos de este usuario en memoria. */}
        <form method="post" action="/auth/signout" className="sm:ml-auto">
          <button
            type="submit"
            className="w-full rounded-md border border-zinc-300 px-4 py-2 dark:border-zinc-700"
          >
            Cerrar sesión
          </button>
        </form>
      </div>

      <JobList />
    </div>
  );
}

async function JobList() {
  const supabase = await createClient();
  // La seguridad de la base (RLS) solo devuelve los avisos de quien entró.
  // Orden: mayor puntaje primero; sin puntaje al final, los más nuevos antes.
  const { data: jobs, error } = await supabase
    .from("job_posts")
    .select("id, company, title, status, score")
    .order("score", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("No se pudieron leer los avisos:", error);
    return (
      <p role="alert" className="text-sm text-red-600">
        No se pudieron cargar tus avisos. Probá recargar la página en un rato.
      </p>
    );
  }

  return (
    <section className="mt-2">
      <h2 className="mb-2 text-lg font-semibold">
        Mis avisos {jobs.length > 0 && `(${jobs.length})`}
      </h2>
      {jobs.length === 0 ? (
        <p className="rounded-md border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
          Todavía no cargaste avisos. Tocá <strong>+ Cargar aviso</strong> para
          sumar el primero.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {jobs.map((job) => (
            <li key={job.id}>
              <Link
                href={`/avisos/${job.id}`}
                className="flex items-center gap-3 rounded-md border border-zinc-200 p-3 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{job.company}</p>
                  {job.title && (
                    <p className="truncate text-sm text-zinc-500">{job.title}</p>
                  )}
                </div>
                <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-800">
                  {statusLabel(job.status)}
                </span>
                <span className="w-14 shrink-0 text-right text-sm tabular-nums">
                  {job.score === null ? (
                    <span className="text-zinc-400">—</span>
                  ) : (
                    <strong>{job.score}</strong>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
