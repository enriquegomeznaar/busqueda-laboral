"use client";

import { useActionState, useState } from "react";
import { authenticate, type AuthState } from "./actions";

type Modo = "login" | "signup";

const TEXTOS = {
  login: {
    boton: "Entrar",
    pregunta: "¿No tenés cuenta?",
    cambiar: "Creá una",
  },
  signup: {
    boton: "Crear cuenta",
    pregunta: "¿Ya tenés cuenta?",
    cambiar: "Entrá",
  },
};

export function LoginForm() {
  const [modo, setModo] = useState<Modo>("login");
  // El mail se guarda acá para no tener que escribirlo de nuevo al cambiar
  // entre entrar y crear cuenta.
  const [email, setEmail] = useState("");

  return (
    <>
      {/* La key borra la contraseña y los avisos al cambiar de modo. */}
      <Formulario key={modo} modo={modo} email={email} setEmail={setEmail} />
      <p className="mt-6 text-center text-sm text-zinc-500">
        {TEXTOS[modo].pregunta}{" "}
        <button
          type="button"
          onClick={() => setModo(modo === "login" ? "signup" : "login")}
          className="p-1 font-medium text-zinc-900 underline dark:text-zinc-100"
        >
          {TEXTOS[modo].cambiar}
        </button>
      </p>
    </>
  );
}

function Formulario({
  modo,
  email,
  setEmail,
}: {
  modo: Modo;
  email: string;
  setEmail: (email: string) => void;
}) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    authenticate,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="mode" value={modo} />
      <label className="flex flex-col gap-1 text-sm">
        Mail
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-md border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {modo === "login" ? "Contraseña" : "Contraseña (mínimo 6 caracteres)"}
        <input
          name="password"
          type="password"
          required
          minLength={6}
          autoComplete={modo === "login" ? "current-password" : "new-password"}
          className="rounded-md border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
      </label>

      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="text-sm text-green-700">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-2 rounded-md bg-zinc-900 px-3 py-2 text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {TEXTOS[modo].boton}
      </button>
    </form>
  );
}
