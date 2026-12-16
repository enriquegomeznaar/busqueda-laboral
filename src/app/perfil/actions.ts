"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { SaveState } from "./profile-fields";
import { readProfile, validateProfile } from "./profile-validation";

export async function saveProfile(
  _prev: SaveState,
  formData: FormData,
): Promise<SaveState> {
  const values = readProfile(formData);

  // Se valida en el servidor porque esta acción se puede llamar desde afuera.
  const problema = validateProfile(values);
  if (problema) return { status: "error", message: problema, values };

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
