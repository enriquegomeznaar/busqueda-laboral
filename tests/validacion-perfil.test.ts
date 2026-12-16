import { describe, expect, test } from "vitest";
import { LIMITS, type ProfileValues } from "@/app/perfil/profile-fields";
import { readProfile, validateProfile } from "@/app/perfil/profile-validation";

const perfilOk: ProfileValues = {
  cv_text: "Analista con 5 años de experiencia en datos.",
  desired_role: "Analista de datos",
  salary_expectation: "ARS 2.000.000",
  work_mode: "remoto",
  location: "CABA",
};

function form(campos: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

describe("Validación del perfil (criterio 4)", () => {
  test("un perfil completo es válido", () => {
    expect(validateProfile(perfilOk)).toBeNull();
  });

  test("un perfil vacío también se puede guardar", () => {
    expect(
      validateProfile({
        cv_text: "",
        desired_role: "",
        salary_expectation: "",
        work_mode: "",
        location: "",
      }),
    ).toBeNull();
  });

  test("una modalidad inventada se rechaza", () => {
    expect(validateProfile({ ...perfilOk, work_mode: "marte" })).toBe(
      "Elegí una modalidad válida.",
    );
  });

  test("un CV demasiado largo se rechaza", () => {
    expect(
      validateProfile({ ...perfilOk, cv_text: "x".repeat(LIMITS.cv_text + 1) }),
    ).toMatch(/demasiado largo/);
  });

  test("ignora campos de más, como un user_id metido a mano", () => {
    const values = readProfile(form({ ...perfilOk, user_id: "otro" }));
    expect(values).toEqual(perfilOk);
  });

  test("un CV en el límite con saltos de línea de Windows se acepta", () => {
    // El navegador cuenta cada salto de línea como 1 carácter, pero lo manda
    // como 2 (\r\n). Un CV que el navegador dejó escribir no se puede rechazar.
    const renglon = "x".repeat(99);
    const cvEnElNavegador = Array(300).fill(renglon).join("\n"); // 29.999 caracteres
    expect(cvEnElNavegador.length).toBeLessThanOrEqual(LIMITS.cv_text);

    const enviado = cvEnElNavegador.replace(/\n/g, "\r\n");
    const values = readProfile(form({ ...perfilOk, cv_text: enviado }));
    expect(validateProfile(values)).toBeNull();
  });
});
