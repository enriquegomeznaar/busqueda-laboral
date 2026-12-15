import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Adonde llega el link del mail de confirmación. Abre la sesión y manda al inicio.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let ok = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    ok = !error;
  }

  if (ok) return NextResponse.redirect(new URL("/", origin));

  // Si el link traía "code" pero no se pudo abrir la sesión, casi siempre es
  // porque el mail se abrió en otro dispositivo o navegador. El mail igual
  // quedó confirmado: le avisamos que entre con su contraseña.
  const aviso = code ? "confirmado" : "link-invalido";
  return NextResponse.redirect(new URL(`/login?aviso=${aviso}`, origin));
}
