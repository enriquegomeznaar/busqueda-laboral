// Campos de un aviso, compartidos entre páginas, formularios y acciones.

export type JobValues = {
  company: string;
  title: string;
  url: string;
  description: string;
};

export const EMPTY_JOB: JobValues = {
  company: "",
  title: "",
  url: "",
  description: "",
};

// Tienen que coincidir con la migración 0003 (límites en la base).
export const JOB_LIMITS: Record<keyof JobValues, number> = {
  company: 200,
  title: 300,
  url: 2000,
  description: 30000,
};

// Largo máximo de la postulación guardada (migración 0003).
export const DRAFT_LIMIT = 20000;

// Tienen que coincidir con el tipo job_status de la base (migración 0001).
export const JOB_STATUSES = [
  { value: "guardado", label: "Guardado" },
  { value: "postulado", label: "Postulado" },
  { value: "entrevista", label: "Entrevista" },
  { value: "oferta", label: "Oferta" },
  { value: "rechazado", label: "Rechazado" },
  { value: "descartado", label: "Descartado" },
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number]["value"];

export function statusLabel(status: string): string {
  return JOB_STATUSES.find((s) => s.value === status)?.label ?? status;
}

// Solo se muestran como link las direcciones web comunes (http/https).
export function isWebUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type JobFormState = {
  status: "idle" | "error";
  message?: string;
  values: JobValues;
};

export type SimpleState = { error?: string };
