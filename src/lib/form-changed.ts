// ¿Lo que hay escrito en el formulario es distinto de lo guardado?
// Se compara igual que como se guarda: sin espacios al principio o al final,
// y con los saltos de línea normalizados.
export function formChanged(
  form: HTMLFormElement,
  saved: Record<string, string>,
): boolean {
  const data = new FormData(form);
  return Object.entries(saved).some(
    ([name, value]) =>
      String(data.get(name) ?? "").replace(/\r\n/g, "\n").trim() !==
      value.trim(),
  );
}
