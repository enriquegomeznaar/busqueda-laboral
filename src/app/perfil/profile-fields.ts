// Campos del perfil, compartidos entre la página, el formulario y la acción.

export type ProfileValues = {
  cv_text: string;
  desired_role: string;
  salary_expectation: string;
  work_mode: string;
  location: string;
};

export type SaveState = {
  status: "idle" | "saved" | "error";
  message?: string;
  values: ProfileValues;
};

export const EMPTY_PROFILE: ProfileValues = {
  cv_text: "",
  desired_role: "",
  salary_expectation: "",
  work_mode: "",
  location: "",
};

// Tienen que coincidir con el "check" de la tabla profiles.
export const WORK_MODES = [
  { value: "", label: "Sin elegir" },
  { value: "remoto", label: "Remoto" },
  { value: "hibrido", label: "Híbrido" },
  { value: "presencial", label: "Presencial" },
  { value: "indistinto", label: "Me da igual" },
] as const;

export const LIMITS: Record<keyof ProfileValues, number> = {
  cv_text: 30000,
  desired_role: 200,
  salary_expectation: 200,
  work_mode: 20,
  location: 200,
};
