"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

const YA_EXISTE = "Este correo ya existe. Entrá con tu contraseña.";

function readForm(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  };
}

export async function authenticate(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { email, password } = readForm(formData);
  const mode = formData.get("mode");

  if (!email || !password) {
    return { error: "Completá el mail y la contraseña." };
  }

  const supabase = await createClient();

  if (mode === "signup") {
    if (password.length < 6) {
      return { error: "La contraseña tiene que tener al menos 6 caracteres." };
    }
    const h = await headers();
    const origin =
      h.get("origin") ??
      `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${origin}/auth/confirm` },
    });
    if (error) return { error: traducir(error.message) };

    // Si el mail ya tiene una cuenta confirmada, Supabase no da error ni manda
    // nada: devuelve un usuario sin identidades. Es la única señal.
    if (data.user?.identities?.length === 0) return { error: YA_EXISTE };

    // Si Supabase no pide confirmar el mail, la sesión ya queda abierta.
    if (data.session) redirect("/");
    return {
      message:
        "Te mandamos un mail para confirmar la cuenta. Abrí el link y vas a entrar directo.",
    };
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: traducir(error.message) };
  redirect("/");
}

function traducir(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "Mail o contraseña incorrectos.";
  if (m.includes("email not confirmed"))
    return "Todavía no confirmaste el mail. Revisá tu casilla.";
  if (m.includes("already registered"))
    return YA_EXISTE;
  if (m.includes("rate limit"))
    return "Demasiados intentos seguidos. Esperá unos minutos.";
  return message;
}
