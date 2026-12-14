# Log diario

## Día 1 · 2026-12-14 · Setup y dominio

- **Qué pedí:** elegir el dominio (búsqueda laboral) y armar una app mínima con login usando Supabase.
- **Qué salió:** app Next.js con login (crear cuenta, entrar y salir), código en GitHub y publicada en https://busqueda-laboral-mu.vercel.app.
- **Qué falló:** aviso de Next.js por leer la hora al validar la sesión (arreglado). El push a GitHub falló por un acceso viejo guardado en Windows (se borró y se autorizó por navegador). En Supabase hubo que crear una organización antes del proyecto. Claude Duet parece estar disponible solo en EE. UU. (preview con lista de espera): pendiente confirmar y avisar.
- **Cómo lo verifiqué:** en local creé una cuenta, confirmé el mail, entré y salí. La URL pública abre y manda al login sin sesión. En la URL pública creé un segundo usuario con otro mail, confirmé, entré y cerré sesión.
- **Qué cambio mañana:** escribir la spec con criterios que puedan fallar y armar el modelo de datos de avisos.
