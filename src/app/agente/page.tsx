import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { Chat } from "./chat";

export const metadata: Metadata = { title: "Agente · TrackHire" };

export default function AgentPage() {
  return (
    <main className="flex flex-1 justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl">
        <Link href="/" className="text-sm text-zinc-500 underline">
          ← Volver al inicio
        </Link>
        <h1 className="mt-3 mb-1 text-2xl font-semibold">Agente</h1>
        <p className="mb-6 text-sm text-zinc-500">
          Preguntale por tus avisos o pedile que los puntúe, les cambie el
          estado, redacte una postulación o busque una empresa. Para responder,
          lee tu perfil y tus avisos con Claude, la IA de Anthropic. La app no
          guarda la charla.
        </p>
        <Suspense fallback={<p className="text-zinc-500">Cargando…</p>}>
          <ChatLoader />
        </Suspense>
      </div>
    </main>
  );
}

async function ChatLoader() {
  // Depende de quién entró, así que se arma en cada visita.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  // La charla sigue ahí si vas a otra página y volvés (Next.js recuerda las
  // últimas 3 visitadas). La key hace que empiece de cero si cambia el
  // usuario: nunca se ve la de otra cuenta.
  return <Chat key={data.user.id} usuario={data.user.id} />;
}
