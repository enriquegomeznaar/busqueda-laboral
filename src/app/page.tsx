import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./login/actions";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md">
        <h1 className="mb-4 text-2xl font-semibold">Búsqueda laboral</h1>
        <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
          <Welcome />
        </Suspense>
      </div>
    </main>
  );
}

async function Welcome() {
  // Esta parte depende de quién entró, así que se arma en cada visita
  // (Supabase consulta la hora para validar la sesión).
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  return (
    <div className="flex flex-col gap-4">
      <p>
        Hola, <strong>{data.user.email}</strong>. Iniciaste sesión.
      </p>
      <p className="text-sm text-zinc-500">
        Acá van a aparecer tus avisos y el agente que te ayuda a priorizarlos.
      </p>
      <Link
        href="/perfil"
        className="rounded-md bg-zinc-900 px-3 py-2 text-center text-white dark:bg-zinc-100 dark:text-zinc-900"
      >
        Mi perfil (CV y preferencias)
      </Link>
      <form action={signOut}>
        <button
          type="submit"
          className="rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700"
        >
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}
