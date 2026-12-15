"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";

// Cuando salís de una página, Next.js la deja "dormida" con todo lo que tenía:
// lo que escribiste sin guardar y los mensajes de error. Al dormirse, este
// componente cambia su número y así lo de adentro se arma de cero: al volver
// ves siempre lo que de verdad está guardado, sin errores viejos.
export function FreshOnReturn({ children }: { children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  useEffect(() => () => setGeneration((g) => g + 1), []);
  return <Fragment key={generation}>{children}</Fragment>;
}
