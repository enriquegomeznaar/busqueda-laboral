// La app y la base tienen que estar de acuerdo: mismos estados y mismos
// límites. Si alguien cambia uno y no el otro, estos tests fallan.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  JOB_LIMITS,
  JOB_STATUSES,
  isWebUrl,
  statusLabel,
} from "@/app/avisos/job-fields";
import { LIMITS, WORK_MODES } from "@/app/perfil/profile-fields";

const migracion = (nombre: string) =>
  readFileSync(`supabase/migrations/${nombre}`, "utf8");

describe("La app coincide con la base de datos", () => {
  test("los estados de un aviso son los mismos", () => {
    const sql = migracion("0001_modelo_de_datos.sql");
    const lista = sql.match(/create type public\.job_status as enum \(([^)]*)\)/);
    const enBase = [...(lista?.[1] ?? "").matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(JOB_STATUSES.map((s) => s.value)).toEqual(enBase);
  });

  test("las modalidades del perfil son las mismas", () => {
    const sql = migracion("0002_perfil_preferencias.sql");
    const lista = sql.match(/work_mode in \(([^)]*)\)/);
    const enBase = [...(lista?.[1] ?? "").matchAll(/'([^']*)'/g)].map((m) => m[1]);
    expect(WORK_MODES.map((m) => m.value)).toEqual(enBase);
  });

  test("los límites de largo son los mismos", () => {
    const sql = migracion("0003_limites_de_largo.sql");
    const limiteEnBase = (tabla: string, campo: string) => {
      const m = sql.match(
        new RegExp(`${tabla}_${campo}_largo check \\(char_length\\(${campo}\\) <= (\\d+)\\)`),
      );
      return m ? Number(m[1]) : undefined;
    };
    for (const [campo, max] of Object.entries(JOB_LIMITS)) {
      expect(limiteEnBase("job_posts", campo), `avisos.${campo}`).toBe(max);
    }
    // work_mode no tiene límite de largo en la base: ya lo acota la lista
    // de modalidades (test de arriba). Todos los demás campos sí.
    for (const [campo, max] of Object.entries(LIMITS)) {
      if (campo === "work_mode") continue;
      expect(limiteEnBase("profiles", campo), `perfil.${campo}`).toBe(max);
    }
  });
});

describe("Detalles que se ven en pantalla", () => {
  test("los estados se muestran en español", () => {
    expect(statusLabel("postulado")).toBe("Postulado");
    expect(statusLabel("entrevista")).toBe("Entrevista");
  });

  test("solo los links web se muestran como link", () => {
    expect(isWebUrl("https://www.linkedin.com/jobs/123")).toBe(true);
    expect(isWebUrl("http://empresa.com")).toBe(true);
    expect(isWebUrl("javascript:alert(1)")).toBe(false);
    expect(isWebUrl("no es un link")).toBe(false);
  });
});
