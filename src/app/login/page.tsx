import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar · Búsqueda laboral" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-semibold">Búsqueda laboral</h1>
        <p className="mb-6 text-sm text-zinc-500">
          Entrá o creá tu cuenta para seguir tus postulaciones.
        </p>
        <LoginForm />
      </div>
    </main>
  );
}
