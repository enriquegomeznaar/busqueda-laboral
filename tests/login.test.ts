// Crear una cuenta con un mail que ya existe tiene que avisar, sin cambiar nada
// de la cuenta. Va contra Supabase de verdad, con la cuenta de prueba A (ya
// está confirmada, así que no se manda ningún mail).
import { createClient } from "@supabase/supabase-js";
import { describe, expect, test, vi } from "vitest";
import { authenticate } from "@/app/login/actions";
import { entrarCon, hayCuentas } from "./cuentas";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "http://localhost:3000" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (a: string) => {
    throw new Error(`redirige a ${a}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () =>
    createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    ),
}));

const enviar = (mode: string, email: string, password: string) => {
  const form = new FormData();
  form.set("mode", mode);
  form.set("email", email);
  form.set("password", password);
  return authenticate({}, form);
};

describe("Entrar y crear cuenta", () => {
  test.skipIf(!hayCuentas)(
    "crear cuenta con un correo que ya existe avisa y no toca la cuenta",
    async () => {
      const email = process.env.TEST_USER_A_EMAIL!;
      const res = await enviar("signup", email, "otra-clave-cualquiera");
      expect(res).toEqual({
        error: "Este correo ya existe. Entrá con tu contraseña.",
      });
      // La contraseña de siempre sigue funcionando.
      await expect(entrarCon("A")).resolves.toBeTruthy();
    },
  );

  test("una contraseña corta se rechaza al crear la cuenta", async () => {
    const res = await enviar("signup", "nadie@example.com", "12345");
    expect(res.error).toContain("al menos 6");
  });
});
