import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FreshOnReturn } from "@/lib/fresh-on-return";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./profile-form";
import { EMPTY_PROFILE, type ProfileValues } from "./profile-fields";

export const metadata: Metadata = { title: "Mi perfil · Búsqueda laboral" };

export default function ProfilePage() {
  return (
    <main className="flex flex-1 justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl">
        <Link href="/" className="text-sm text-zinc-500 underline">
          ← Volver al inicio
        </Link>
        <h1 className="mt-3 mb-1 text-2xl font-semibold">Mi perfil</h1>
        <p className="mb-6 text-sm text-zinc-500">
          Pegá tu CV y contá qué buscás. El agente usa estos datos para
          puntuar los avisos.
        </p>
        <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
          <ProfileLoader />
        </Suspense>
      </div>
    </main>
  );
}

async function ProfileLoader() {
  // Depende de quién entró, así que se arma en cada visita.
  await connection();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "cv_text, desired_role, salary_expectation, work_mode, location, updated_at",
    )
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (error) {
    console.error("No se pudo leer el perfil:", error);
    return (
      <p role="alert" className="text-sm text-red-600">
        No se pudo cargar tu perfil. Probá recargar la página en un rato.
      </p>
    );
  }

  const { updated_at: updatedAt, ...saved } = data ?? {};
  const initial: ProfileValues = { ...EMPTY_PROFILE, ...saved };
  // Next.js deja las páginas visitadas "dormidas" con lo que tenían escrito.
  // La key hace que el formulario se arme de cero si cambia el usuario o
  // si el perfil se guardó de nuevo, así nunca muestra datos viejos o ajenos.
  return (
    <FreshOnReturn key={`${auth.user.id}:${updatedAt ?? "nuevo"}`}>
      <ProfileForm initial={initial} />
    </FreshOnReturn>
  );
}
