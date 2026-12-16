// Reglas para validar el perfil. Están aparte de la acción para poder
// probarlas con tests sin necesitar la base de datos.
import { LIMITS, WORK_MODES, type ProfileValues } from "./profile-fields";

export function readProfile(formData: FormData): ProfileValues {
  // Los saltos de línea del navegador llegan como \r\n: se cuentan como uno,
  // igual que en el navegador (si no, un CV que te dejó escribir se rechaza).
  const text = (name: string) =>
    String(formData.get(name) ?? "").replace(/\r\n/g, "\n").trim();
  return {
    cv_text: text("cv_text"),
    desired_role: text("desired_role"),
    salary_expectation: text("salary_expectation"),
    work_mode: text("work_mode"),
    location: text("location"),
  };
}

// Devuelve el problema en palabras, o null si está todo bien.
export function validateProfile(values: ProfileValues): string | null {
  if (!WORK_MODES.some((m) => m.value === values.work_mode)) {
    return "Elegí una modalidad válida.";
  }
  for (const [field, max] of Object.entries(LIMITS)) {
    if (values[field as keyof ProfileValues].length > max) {
      return `Hay un campo demasiado largo (máximo ${max.toLocaleString("es-AR")} caracteres).`;
    }
  }
  return null;
}
