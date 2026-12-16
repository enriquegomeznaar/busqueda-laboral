// Prueba la seguridad contra la base real de Supabase (criterio 3):
// nadie sin sesión ve ni escribe nada, y una cuenta no ve ni toca lo de otra.
// Usa dos cuentas de prueba anotadas en .env.test.local (ver .env.test.example).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

function nuevoCliente() {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe("Seguridad sin sesión", () => {
  test("está configurada la conexión a Supabase", () => {
    expect(url, "Falta NEXT_PUBLIC_SUPABASE_URL en .env.local").not.toBe("");
    expect(key, "Falta la clave pública en .env.local").not.toBe("");
  });

  test("no puede leer avisos", async () => {
    const { data } = await nuevoCliente().from("job_posts").select("id");
    expect(data ?? []).toEqual([]);
  });

  test("no puede leer perfiles", async () => {
    const { data } = await nuevoCliente().from("profiles").select("user_id");
    expect(data ?? []).toEqual([]);
  });

  test("no puede crear avisos", async () => {
    const { error } = await nuevoCliente()
      .from("job_posts")
      .insert({ company: "Intruso", description: "No debería guardarse" });
    expect(error).not.toBeNull();
  });
});

const cuentas = {
  a: [process.env.TEST_USER_A_EMAIL, process.env.TEST_USER_A_PASSWORD],
  b: [process.env.TEST_USER_B_EMAIL, process.env.TEST_USER_B_PASSWORD],
};
const hayCuentas = [...cuentas.a, ...cuentas.b].every(Boolean);
if (!hayCuentas) {
  console.warn(
    "\n⚠ Se saltean las pruebas entre dos cuentas: falta .env.test.local (ver .env.test.example).\n",
  );
}

describe.skipIf(!hayCuentas)("Seguridad entre dos cuentas", () => {
  const a = nuevoCliente();
  const b = nuevoCliente();
  let idUsuarioA = "";
  let idAviso = "";

  async function entrar(cliente: SupabaseClient, [email, password]: (string | undefined)[], nombre: string) {
    const { data, error } = await cliente.auth.signInWithPassword({
      email: email!,
      password: password!,
    });
    if (error) throw new Error(`No se pudo entrar con la cuenta ${nombre}: ${error.message}`);
    return data.user.id;
  }

  beforeAll(async () => {
    idUsuarioA = await entrar(a, cuentas.a, "A");
    await entrar(b, cuentas.b, "B");
    const { data, error } = await a
      .from("job_posts")
      .insert({
        company: "Empresa de prueba (test automático)",
        description: "Aviso creado por los tests. Se borra solo al terminar.",
      })
      .select("id")
      .single();
    if (error) throw new Error(`La cuenta A no pudo crear su aviso: ${error.message}`);
    idAviso = data.id;
  });

  afterAll(async () => {
    if (idAviso) await a.from("job_posts").delete().eq("id", idAviso);
    await a.auth.signOut({ scope: "local" });
    await b.auth.signOut({ scope: "local" });
  });

  test("A ve su propio aviso", async () => {
    const { data } = await a.from("job_posts").select("id").eq("id", idAviso);
    expect(data).toHaveLength(1);
  });

  test("B no ve el aviso de A, ni en la lista ni buscándolo", async () => {
    const lista = await b.from("job_posts").select("id");
    expect((lista.data ?? []).map((f) => f.id)).not.toContain(idAviso);
    const directo = await b.from("job_posts").select("id").eq("id", idAviso);
    expect(directo.data ?? []).toEqual([]);
  });

  test("B no puede cambiar el aviso de A", async () => {
    const { data } = await b
      .from("job_posts")
      .update({ status: "descartado", company: "Cambiado por B" })
      .eq("id", idAviso)
      .select("id");
    expect(data ?? []).toEqual([]);
    const { data: real } = await a
      .from("job_posts")
      .select("status, company")
      .eq("id", idAviso)
      .single();
    expect(real).toEqual({
      status: "guardado",
      company: "Empresa de prueba (test automático)",
    });
  });

  test("B no puede borrar el aviso de A", async () => {
    const { data } = await b.from("job_posts").delete().eq("id", idAviso).select("id");
    expect(data ?? []).toEqual([]);
    const { data: sigue } = await a.from("job_posts").select("id").eq("id", idAviso);
    expect(sigue).toHaveLength(1);
  });

  test("B no puede crear un aviso a nombre de A", async () => {
    const { error } = await b.from("job_posts").insert({
      user_id: idUsuarioA,
      company: "Falso",
      description: "B intenta guardar esto como si fuera de A",
    });
    expect(error).not.toBeNull();
  });

  test("B no ve el perfil de A", async () => {
    const { data } = await b.from("profiles").select("user_id").eq("user_id", idUsuarioA);
    expect(data ?? []).toEqual([]);
  });
});
