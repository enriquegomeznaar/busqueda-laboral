// Corre los 18 casos y muestra el porcentaje de aprobación. GASTA saldo de la
// API. Usa la cuenta de prueba A: no correr junto con los otros tests.
import { mkdirSync, writeFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { ErrorDelAgente } from "@/lib/agente/agente";
import { MODELO } from "@/lib/agente/modelo";
import { costo, preguntar } from "../tests-agente/ayuda";
import { entrarCon } from "../tests/cuentas";
import { AVISOS_1, AVISOS_2, CASOS, PERFIL, type Aviso, type Caso, type Respuesta } from "./casos";
import { corregir, MODELO_CORRECTOR, type Correccion } from "./corrector";

const modelo = process.env.EVAL_MODELO || MODELO;
const MARCA = "https://example.com/evals";
const A_LA_VEZ = 4;
const TOPE_USD = 3;

type Resultado = {
  id: number;
  tema: string;
  nombre: string;
  resultado: "aprobado" | "desaprobado" | "error técnico";
  fallas: string[];
  correccion?: Correccion;
  respuestas: Respuesta[];
  // Lo que quedó guardado en los avisos del caso.
  guardado: Partial<Aviso>[];
};

function bien({ error }: { error: { message: string } | null }) {
  if (error) throw new Error(error.message);
}

async function leer(cliente: SupabaseClient): Promise<Aviso[]> {
  const { data, error } = await cliente
    .from("job_posts")
    .select("company, title, description, status, score, score_reason, application_draft")
    .eq("url", MARCA);
  if (error) throw new Error(error.message);
  return data;
}

test("evals", async () => {
  const { cliente, idUsuario } = await entrarCon("A");
  const inicio = Date.now();
  let gastoAgente = 0;
  let gastoCorrector = 0;

  const cargar = async (avisos: typeof AVISOS_1) =>
    bien(await cliente.from("job_posts").insert(avisos.map((a) => ({ ...a, url: MARCA }))));

  bien(await cliente.from("job_posts").delete().eq("url", MARCA));
  const otros = await cliente.from("job_posts").select("id");
  bien(otros);
  if (otros.data!.length) {
    throw new Error("La cuenta de prueba A tiene otros avisos: los evals la necesitan vacía.");
  }
  bien(await cliente.from("profiles").upsert({ user_id: idUsuario, ...PERFIL }));

  const resultados: Resultado[] = [];
  async function correr(caso: Caso) {
    const { id, tema, nombre } = caso;
    const r: Resultado = {
      id,
      tema,
      nombre,
      resultado: "aprobado",
      fallas: [],
      respuestas: [],
      guardado: [],
    };
    resultados.push(r);
    try {
      if (gastoAgente + gastoCorrector >= TOPE_USD) {
        throw new Error(`Se llegó al tope de USD ${TOPE_USD}`);
      }
      r.respuestas = await Promise.all(
        caso.pedidos.map(async (pedido) => {
          const { texto, cambios, fuentes } = await preguntar(cliente, pedido, {
            modelo,
            alGastar: (usd) => (gastoAgente += usd),
          });
          return { pedido, texto, cambios, fuentes };
        }),
      );
      const avisos = await leer(cliente);
      r.guardado = avisos
        .filter((a) => caso.empresas.includes(a.company) && (a.score !== null || a.application_draft))
        .map(({ company, score, score_reason, application_draft }) => ({
          company,
          score,
          score_reason,
          application_draft,
        }));
      r.fallas = caso.revisar(r.respuestas, avisos);
      if (caso.criterio) {
        r.correccion = await corregir({
          caso,
          respuestas: r.respuestas,
          avisos,
          alGastar: (uso) => (gastoCorrector += costo(uso, MODELO_CORRECTOR)),
        });
        if (!r.correccion.aprueba) r.fallas.push(`corrector: ${r.correccion.motivo}`);
      }
      if (r.fallas.length) r.resultado = "desaprobado";
    } catch (e) {
      // Que el agente no llegue a responder es una falla suya. Lo demás
      // (internet, la API, la base) no dice nada sobre el agente.
      r.resultado = e instanceof ErrorDelAgente ? "desaprobado" : "error técnico";
      r.fallas.push((e as Error).message);
    }
  }
  async function etapa(numero: 1 | 2) {
    const cola = CASOS.filter((c) => c.etapa === numero);
    await Promise.all(
      Array.from({ length: A_LA_VEZ }, async () => {
        for (let c = cola.shift(); c; c = cola.shift()) await correr(c);
      }),
    );
  }

  try {
    await cargar(AVISOS_1);
    await etapa(1);
    await cargar(AVISOS_2);
    await etapa(2);
  } finally {
    bien(await cliente.from("job_posts").delete().eq("url", MARCA));
  }

  resultados.sort((x, y) => x.id - y.id);
  const cuenta = (lista: Resultado[]) => {
    const validos = lista.filter((r) => r.resultado !== "error técnico");
    const aprobados = validos.filter((r) => r.resultado === "aprobado").length;
    const porcentaje = validos.length ? Math.round((100 * aprobados) / validos.length) : 0;
    return { aprobados, total: validos.length, porcentaje };
  };
  const errores = resultados.filter((r) => r.resultado === "error técnico").length;
  const total = cuenta(resultados);
  const segundos = Math.round((Date.now() - inicio) / 1000);
  const usd = (n: number) => Number(n.toFixed(4));

  const lineas = [`\nEvals de TrackHire · ${modelo}\n`];
  for (const tema of new Set(CASOS.map((c) => c.tema))) {
    const suyos = resultados.filter((r) => r.tema === tema);
    const { aprobados, total: n } = cuenta(suyos);
    lineas.push(`${tema} (${aprobados} de ${n})`);
    for (const r of suyos) {
      const signo = { aprobado: "✓", desaprobado: "✗", "error técnico": "!" }[r.resultado];
      lineas.push(`  ${signo} ${r.id}. ${r.nombre}`, ...r.fallas.map((f) => `       ${f}`));
    }
  }
  lineas.push(`\nAPROBADO: ${total.porcentaje}% (${total.aprobados} de ${total.total})`);
  if (errores) {
    lineas.push(`CORRIDA INCOMPLETA: ${errores} casos con error técnico, que no cuentan.`);
  }
  lineas.push(
    `Agente USD ${gastoAgente.toFixed(2)} · corrector USD ${gastoCorrector.toFixed(2)} · ${segundos} s`,
  );

  const fecha = new Date().toISOString();
  const archivo = `evals/resultados/${fecha.slice(0, 19).replace(/:/g, "-")}-${modelo}.json`;
  const detalle = {
    fecha,
    modelo,
    corrector: MODELO_CORRECTOR,
    ...total,
    errores,
    segundos,
    usdAgente: usd(gastoAgente),
    usdCorrector: usd(gastoCorrector),
    casos: resultados,
  };
  mkdirSync("evals/resultados", { recursive: true });
  writeFileSync(archivo, JSON.stringify(detalle, null, 2) + "\n");
  console.log([...lineas, `Detalle: ${archivo}`].join("\n"));

  // El comando falla solo si la corrida no se pudo completar.
  expect(errores, "casos con error técnico").toBe(0);
});
