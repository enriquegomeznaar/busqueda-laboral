import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Cerrar sesión con un formulario común (no una acción de Next.js) hace que el
// navegador recargue la página entera. Así se borra todo lo que quedó en
// memoria del usuario anterior y el siguiente no puede verlo.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.nextUrl.origin), {
    status: 303,
  });
}
