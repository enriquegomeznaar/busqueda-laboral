"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  LIMITS,
  WORK_MODES,
  type ProfileValues,
  type SaveState,
} from "./profile-fields";

function readForm(formData: FormData): ProfileValues {
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  return {
    cv_text: text("cv_text"),
    desired_role: text("desired_role"),
    salary_expectation: text("salary_expectation"),
    work_mode: text("work_mode"),
    location: text("location"),
  };
}

export async function saveProfile(
  _prev: SaveState,
  formData: FormData,
): Promise<SaveState> {
  const values = readForm(formData);

  // Se valida en el servidor porque esta acción se puede llamar desde afuera.
  if (!WORK_MODES.some((m) => m.value === values.work_mode)) {
    return { status: "error", message: "Elegí una modalidad válida.", values };
  }
  for (const [field, max] of Object.entries(LIMITS)) {
    if (values[field as keyof ProfileValues].length > max) {
      return {
        status: "error",
        message: `Hay un campo demasiado largo (máximo ${max.toLocaleString("es-AR")} caracteres).`,
        values,
      };
    }
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return {
      status: "error",
      message: "Tu sesión se cerró. Volvé a entrar y guardá de nuevo.",
      values,
    };
  }

  const { error } = await supabase.from("profiles").upsert({
    user_id: data.user.id,
    ...values,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    console.error("No se pudo guardar el perfil:", error);
    return {
      status: "error",
      message: "No se pudo guardar. Probá de nuevo en un rato.",
      values,
    };
  }

  revalidatePath("/perfil");
  // Después de guardar se vuelve al inicio, que muestra el aviso.
  redirect("/?guardado=perfil");
}
