import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar · Búsqueda laboral" };

const AVISOS: Record<string, { texto: string; ok: boolean }> = {
  confirmado: {
    texto:
      "Tu mail quedó confirmado. Si abriste el link en otro dispositivo, entrá acá con tu mail y tu contraseña.",
    ok: true,
  },
  "link-invalido": {
    texto:
      "El link no es válido o ya venció. Probá entrar con tu contraseña o creá la cuenta de nuevo.",
    ok: false,
  },
};

// Muestra el aviso que manda /auth/confirm (por ejemplo ?aviso=confirmado).
async function Aviso({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const { aviso } = await searchParams;
  const datos = typeof aviso === "string" ? AVISOS[aviso] : undefined;
  if (!datos) return null;
  return (
    <p
      role="status"
      className={`mb-4 rounded-md p-3 text-sm ${
        datos.ok
          ? "bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200"
          : "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200"
      }`}
    >
      {datos.texto}
    </p>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-semibold">Búsqueda laboral</h1>
        <p className="mb-6 text-sm text-zinc-500">
          Entrá o creá tu cuenta para seguir tus postulaciones.
        </p>
        <Suspense>
          <Aviso searchParams={searchParams} />
        </Suspense>
        <LoginForm />
      </div>
    </main>
  );
}
