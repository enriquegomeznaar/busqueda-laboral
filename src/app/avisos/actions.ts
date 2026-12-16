"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  JOB_STATUSES,
  UUID_RE,
  type JobFormState,
  type SimpleState,
} from "./job-fields";
// Se valida en el servidor porque estas acciones se pueden llamar desde afuera.
import { readJob, validateJob } from "./job-validation";

const SESION_CERRADA = "Tu sesión se cerró. Volvé a entrar y probá de nuevo.";
const NO_ENCONTRADO = "No encontramos ese aviso. Puede que ya lo hayas borrado.";
const ERROR_GENERAL = "No se pudo guardar. Probá de nuevo en un rato.";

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
