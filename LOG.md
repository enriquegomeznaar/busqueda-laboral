# Log diario

## Día 1 · 2026-12-14 · Setup y dominio

- **Qué pedí:** elegir el dominio (búsqueda laboral) y armar una app mínima con login usando Supabase.
- **Qué salió:** app Next.js con login (crear cuenta, entrar y salir), código en GitHub y publicada en https://busqueda-laboral-mu.vercel.app.
- **Qué falló:** aviso de Next.js por leer la hora al validar la sesión (arreglado). El push a GitHub falló por un acceso viejo guardado en Windows (se borró y se autorizó por navegador). En Supabase hubo que crear una organización antes del proyecto. Claude Duet parece estar disponible solo en EE. UU. (preview con lista de espera): pendiente confirmar y avisar.
- **Cómo lo verifiqué:** en local creé una cuenta, confirmé el mail, entré y salí. La URL pública abre y manda al login sin sesión. En la URL pública creé un segundo usuario con otro mail, confirmé, entré y cerré sesión.
- **Qué cambio mañana:** escribir la spec con criterios que puedan fallar y armar el modelo de datos de avisos.

## Día 2 · 2026-12-15 · Definir "terminado"

- **Qué pedí:** decidir cómo cargar avisos (pegar texto), cómo dar el perfil (pegar CV) y cómo priorizar (puntaje 0–100 con motivo); una spec con criterios que puedan fallar; el modelo de datos; y la página de Perfil, pedida dos veces para el experimento.
- **Qué salió:** [SPEC.md](SPEC.md) con 17 criterios. Tablas de perfil y avisos en Supabase, protegidas para que cada usuario vea solo lo suyo. Página de Perfil (CV, rol, sueldo, modalidad, ubicación) publicada. Claude Duet funciona desde Argentina: ya entré.
- **Qué falló:** probando encontré 3 errores. (1) Después de guardar, el perfil mostraba datos viejos hasta recargar. (2) **Al cerrar sesión y entrar con otra cuenta, se veía el perfil de la cuenta anterior** hasta recargar. La base nunca entregó datos ajenos: era una copia que guardaba el navegador. (3) Lo que cambiaba sin guardar parecía guardado. Causa común: Next.js deja "dormidas" las páginas visitadas con lo que tenían. Arreglos: cerrar sesión recarga la página entera; el formulario se rearma si cambia el usuario o el perfil; lo no guardado se descarta al salir.
- **Cómo lo verifiqué:** desde afuera y sin sesión, no se pueden leer ni escribir datos. Probé el perfil en las dos versiones con los criterios del pedido B y vi las dos en tamaño celular. Repetí en producción las pruebas de los 3 errores y ya no pasan. La prueba clave: cuenta A visita el perfil → cierra sesión → cuenta B entra → perfil vacío sin recargar.
- **Qué cambio mañana:** cargar avisos y verlos en una lista (flujo principal). Agregar a cada prueba "¿qué pasa si salgo sin guardar, vuelvo o cambio de usuario?", porque ahí aparecieron los errores de hoy.

**Experimento del día 2 (pedido vago vs. pedido con problema y criterio)**
- *Documento de entrevistas* ([A](experimento-dia-2/A.md) / [B](experimento-dia-2/B.md)): A, el vago, salió más largo (1362 palabras) y cubrió solo una entrevista. B cubrió todo el proceso, de la postulación a la entrevista final, y lo que buscan las empresas, como pedí. "Breve" se cumplió a medias (913 palabras): no es medible. "Máximo una página" sí lo sería.
- *Página de Perfil*: A ("Hacé una página de perfil") cumplió 5 de 6 criterios, pero no tenía campo para el CV ni para el sueldo, que son los dos datos que el agente más necesita. Inventó nombre y habilidades. B cumplió 6 de 6. Ninguno de los dos volvía al inicio después de guardar, porque ninguno de los pedidos lo decía.
- **Lección:** lo que no pedís, el agente lo decide por su cuenta. Un criterio sirve si se puede comprobar ("una página", "al recargar sigue ahí"), no si es una impresión ("breve").

**Revisión con un subagente (antes de arrancar el día 3)**
- **Qué pedí:** que un agente nuevo, sin ver la conversación ni los errores de ayer, revisara el código buscando errores y fallas de seguridad, sin cambiar nada.
- **Qué salió:** no encontró nada grave: ni filtraciones entre usuarios ni forma de saltear el login. Además confirmó por su cuenta que los arreglos de ayer estaban bien. Marcó 8 detalles menores, y los comprobé todos en el código antes de decidir.
- **Qué arreglé:** (1) Si creás la cuenta en la compu y abrís el mail en el celular, antes te mandaba al login sin explicar nada; ahora muestra "Tu mail quedó confirmado, entrá con tu contraseña". No lo habíamos visto porque probé crear y confirmar en el mismo celular. (4) La regla de páginas públicas era floja: una ruta futura como `/authorizations` habría quedado pública. (5) Límites de largo también en la base (migración 0003), no solo en la app.
- **Qué dejé para después, y por qué:** el link del mail depende de la dirección desde donde se creó la cuenta (hoy anda porque las direcciones están configuradas en Supabase); cookies viejas cuando vence la sesión (sin riesgo); un CV de casi 30.000 caracteres con muchos renglones podría rechazarse (caso muy raro); otra web podría cerrarte la sesión, y cerrar sesión cierra en todos los dispositivos (molesto, no peligroso); una advertencia técnica de Supabase (riesgo mínimo).
- **Cómo lo verifiqué:** en el navegador, un link de confirmación inválido muestra el aviso correcto, y `/authorizations` sin sesión manda al login. Compila sin errores.
- **Lección:** el revisor encontró un caso que no se me había ocurrido probar (dos dispositivos), y también marcó cosas que no valía la pena arreglar. Lo que dice hay que comprobarlo, no aceptarlo a ciegas.