// Ayuda para los tests del agente: entrar con las cuentas de prueba anotadas
// en .env.test.local.
import { createClient } from "@supabase/supabase-js";

const cuentas = {
  A: [process.env.TEST_USER_A_EMAIL, process.env.TEST_USER_A_PASSWORD],
  B: [process.env.TEST_USER_B_EMAIL, process.env.TEST_USER_B_PASSWORD],
};

export const hayCuentas = [...cuentas.A, ...cuentas.B].every(Boolean);

export async function entrarCon(cuenta: "A" | "B") {
  const cliente = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const [email, password] = cuentas[cuenta];
  const { data, error } = await cliente.auth.signInWithPassword({
    email: email!,
    password: password!,
  });
  if (error) {
    throw new Error(`No se pudo entrar con la cuenta ${cuenta}: ${error.message}`);
  }
  return { cliente, idUsuario: data.user.id };
}
