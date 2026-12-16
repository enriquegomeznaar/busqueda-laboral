// Reglas para validar un aviso. Están aparte de las acciones para poder
// probarlas con tests sin necesitar la base de datos.
import { JOB_LIMITS, isWebUrl, type JobValues } from "./job-fields";

export function readJob(formData: FormData): JobValues {
  // Los saltos de línea del navegador llegan como \r\n: se cuentan como uno.
  const text = (name: string) =>
    String(formData.get(name) ?? "").replace(/\r\n/g, "\n").trim();
  return {
    company: text("company"),
    title: text("title"),
    url: text("url"),
    description: text("description"),
  };
}

// Devuelve el problema en palabras, o null si está todo bien.
export function validateJob(values: JobValues): string | null {
  const faltan: string[] = [];
  if (!values.company) faltan.push("la empresa");
  if (!values.description) faltan.push("el texto del aviso");
  if (faltan.length > 0) return `Falta completar ${faltan.join(" y ")}.`;

  for (const [field, max] of Object.entries(JOB_LIMITS)) {
    if (values[field as keyof JobValues].length > max) {
      return `Hay un campo demasiado largo (máximo ${max.toLocaleString("es-AR")} caracteres).`;
    }
  }
  if (values.url && !isWebUrl(values.url)) {
    return "El link tiene que ser una dirección web que empiece con http:// o https://.";
  }
  return null;
}
