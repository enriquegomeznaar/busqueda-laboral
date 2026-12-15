"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  JOB_LIMITS,
  JOB_STATUSES,
  UUID_RE,
  isWebUrl,
  type JobFormState,
  type JobValues,
  type SimpleState,
} from "./job-fields";

const SESION_CERRADA = "Tu sesión se cerró. Volvé a entrar y probá de nuevo.";
const NO_ENCONTRADO = "No encontramos ese aviso. Puede que ya lo hayas borrado.";
const ERROR_GENERAL = "No se pudo guardar. Probá de nuevo en un rato.";

function readJob(formData: FormData): JobValues {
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

// Se valida en el servidor porque estas acciones se pueden llamar desde afuera.
function validateJob(values: JobValues): string | null {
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

async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

export async function createJob(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const values = readJob(formData);
  const problema = validateJob(values);
  if (problema) return { status: "error", message: problema, values };

  const { supabase, user } = await currentUser();
  if (!user) return { status: "error", message: SESION_CERRADA, values };

  // El dueño (user_id) lo pone la base con auth.uid(): no viene del formulario.
  const { error } = await supabase.from("job_posts").insert(values);
  if (error) {
    console.error("No se pudo crear el aviso:", error);
    return { status: "error", message: ERROR_GENERAL, values };
  }

  revalidatePath("/");
  redirect("/?guardado=aviso");
}

export async function updateJob(
  id: string,
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const values = readJob(formData);
  if (!UUID_RE.test(id)) {
    return { status: "error", message: NO_ENCONTRADO, values };
  }
  const problema = validateJob(values);
  if (problema) return { status: "error", message: problema, values };

  const { supabase, user } = await currentUser();
  if (!user) return { status: "error", message: SESION_CERRADA, values };

  // La seguridad de la base (RLS) hace que solo se actualice si es tuyo.
  const { data, error } = await supabase
    .from("job_posts")
    .update(values)
    .eq("id", id)
    .select("id");
  if (error) {
    console.error("No se pudo editar el aviso:", error);
    return { status: "error", message: ERROR_GENERAL, values };
  }
  if (!data?.length) return { status: "error", message: NO_ENCONTRADO, values };

  revalidatePath("/");
  revalidatePath(`/avisos/${id}`);
  redirect(`/avisos/${id}?guardado=datos`);
}

export async function updateJobStatus(
  id: string,
  _prev: SimpleState,
  formData: FormData,
): Promise<SimpleState> {
  const status = String(formData.get("status") ?? "");
  if (!UUID_RE.test(id)) return { error: NO_ENCONTRADO };
  if (!JOB_STATUSES.some((s) => s.value === status)) {
    return { error: "Elegí un estado válido." };
  }

  const { supabase, user } = await currentUser();
  if (!user) return { error: SESION_CERRADA };

  const { data, error } = await supabase
    .from("job_posts")
    .update({ status })
    .eq("id", id)
    .select("id");
  if (error) {
    console.error("No se pudo cambiar el estado:", error);
    return { error: ERROR_GENERAL };
  }
  if (!data?.length) return { error: NO_ENCONTRADO };

  revalidatePath("/");
  revalidatePath(`/avisos/${id}`);
  redirect(`/avisos/${id}?guardado=estado`);
}

export async function deleteJob(id: string): Promise<SimpleState> {
  if (!UUID_RE.test(id)) return { error: NO_ENCONTRADO };

  const { supabase, user } = await currentUser();
  if (!user) return { error: SESION_CERRADA };

  const { data, error } = await supabase
    .from("job_posts")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    console.error("No se pudo borrar el aviso:", error);
    return { error: "No se pudo borrar. Probá de nuevo en un rato." };
  }
  if (!data?.length) return { error: NO_ENCONTRADO };

  revalidatePath("/");
  redirect("/?guardado=borrado");
}
