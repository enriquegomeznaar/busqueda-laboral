import { describe, expect, test } from "vitest";
import { readJob, validateJob } from "@/app/avisos/job-validation";
import type { JobValues } from "@/app/avisos/job-fields";

const avisoOk: JobValues = {
  company: "Globant",
  title: "Analista de datos",
  url: "https://www.globant.com/careers/123",
  description: "Buscamos analista con SQL y Python.",
};

function form(campos: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

describe("Validación de avisos (criterio 6)", () => {
  test("un aviso completo es válido", () => {
    expect(validateJob(avisoOk)).toBeNull();
  });

  test("sin empresa no se guarda y dice qué falta", () => {
    expect(validateJob({ ...avisoOk, company: "" })).toBe(
      "Falta completar la empresa.",
    );
  });

  test("sin texto no se guarda y dice qué falta", () => {
    expect(validateJob({ ...avisoOk, description: "" })).toBe(
      "Falta completar el texto del aviso.",
    );
  });

  test("sin empresa ni texto dice las dos cosas", () => {
    expect(validateJob({ ...avisoOk, company: "", description: "" })).toBe(
      "Falta completar la empresa y el texto del aviso.",
    );
  });

  test("puesto y link son opcionales", () => {
    expect(validateJob({ ...avisoOk, title: "", url: "" })).toBeNull();
  });

  test("un texto de aviso demasiado largo se rechaza", () => {
    expect(
      validateJob({ ...avisoOk, description: "x".repeat(30001) }),
    ).toMatch(/demasiado largo/);
  });

  test("un link peligroso (javascript:) se rechaza", () => {
    expect(validateJob({ ...avisoOk, url: "javascript:alert(1)" })).toMatch(
      /http/,
    );
  });
});

describe("Lectura del formulario de avisos", () => {
  test("solo empresa con espacios cuenta como vacía", () => {
    const values = readJob(form({ company: "   ", description: "Texto" }));
    expect(validateJob(values)).toBe("Falta completar la empresa.");
  });

  test("ignora campos de más, como un user_id metido a mano", () => {
    const values = readJob(
      form({ ...avisoOk, user_id: "00000000-0000-0000-0000-000000000000" }),
    );
    expect(values).toEqual(avisoOk);
  });

  test("los saltos de línea de Windows cuentan como uno", () => {
    const values = readJob(
      form({ company: "Acme", description: "línea 1\r\nlínea 2" }),
    );
    expect(values.description).toBe("línea 1\nlínea 2");
  });
});
