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
## Día 3 · 2026-12-15 · Flujo principal en producción

- **Qué pedí:** cargar avisos y verlos en una lista, con detalle para cambiar el estado, editar y borrar. Fue el primer día en **modo plan**: Claude investigó sin tocar nada, me hizo 3 preguntas de producto (lista en el inicio; borrar con confirmación; editar en el detalle) y me mostró el plan. Recién al aprobarlo empezó a construir.
- **Qué salió:** en el inicio está la lista de avisos (empresa, puesto, estado, puntaje). Hay una página para cargar avisos (empresa y texto son obligatorios) y un detalle con estado, link, texto, edición y borrado. Los botones de guardar se activan solo si cambiaste algo. La spec se actualizó (flujo y criterio 7).
- **Qué falló:** (1) Una revisión con subagente encontró que, si un guardado fallaba y salías de la página, al volver se veía lo no guardado y un error viejo. El perfil del día 2 tenía el mismo hueco. Ahora cada formulario se arma de cero al salir de la página. (2) Probando encontré que, después de guardar o al volver, el panel de edición seguía abierto; ahora se cierra. (3) Se podía "guardar" sin haber cambiado nada; ahora el botón queda apagado con el texto "No hay cambios para guardar".
- **Cómo lo verifiqué:** sin sesión, las páginas nuevas mandan al login y desde afuera no se pueden leer ni crear avisos. Los arreglos (1), (2) y (3) los probé en una página de prueba que después borré. En producción, con mis avisos reales: cargar, faltan campos obligatorios, cambiar a "Postulado", editar, borrar con "¿Seguro?", salir sin guardar, y la **otra cuenta no ve mis avisos ni abriendo el link directo**. El criterio 8 (orden por puntaje) todavía no se puede probar, porque no hay puntajes hasta el día 6.
- **Qué cambio mañana:** día 4, tests automáticos que detecten si rompo algo a propósito, y arreglar un error real. Sigo con la revisión de subagente antes de publicar: hoy encontró algo que yo no habría probado.
## Día 4 · 2026-12-16 (cerrado el 2026-12-22) · Tests que atrapan errores

- **Qué pedí:** tests automáticos que avisen si algo se rompe, y dos cuentas de prueba para comprobar que un usuario no ve ni toca lo de otro. Además, la app pasó a llamarse **TrackHire** (falta cambiar la dirección en Vercel y Supabase).
- **Qué salió:** 31 tests que corren con `npm test`: validación de avisos y perfil, app y base de acuerdo, y seguridad contra la base real, sin sesión y entre dos cuentas.
- **Qué falló:** (1) Un test encontró un **error real**: el perfil contaba cada salto de línea como 2 caracteres y rechazaba un CV largo que el navegador había dejado escribir. Arreglado. (2) El revisor encontró que algunos tests podían pasar de casualidad, por ejemplo con la clave de Supabase mal puesta. Ahora exigen que la consulta haya funcionado y que el rechazo venga de la seguridad. (3) No llegaban los mails de confirmación de las cuentas de prueba. Causa probable, sin confirmar: el límite del correo gratuito de Supabase. Las creé desde el panel, ya confirmadas.
- **Cómo lo verifiqué:** rompí la app a propósito dos veces. Al borrar "la empresa es obligatoria" fallaron 3 tests; al aceptar textos más largos que los que permite la base, fallaron 2. Restaurado todo, pasan 31 de 31.
- **Qué cambio mañana:** día 5, dejar lista la v1 y grabar la demo de 3 minutos. Pendiente antes de la demo final: resolver los mails de confirmación, porque le puede pasar a cualquiera que se registre.
## Día 6 · 2026-12-22 · Agente v1

- **Qué pedí:** un agente adentro de la app que responda preguntas sobre mis avisos y mi perfil. En modo plan elegí: Opus 5.6 (el día 8 lo comparamos con Sonnet), chat en una página propia, sin guardar la charla y el CV en PDF para después. El guion y la demo del día 5 quedaron postergados.
- **Qué salió:** la página "Preguntarle al agente", con tres tools de lectura: lista de avisos, texto completo de un aviso y perfil. Todavía no modifica nada ni busca en la web (día 7). El plan Max incluye USD 100 por mes para la API, así que no hubo que cargar saldo.
- **Qué falló:** no hubo filtraciones, pero el revisor encontró dos riesgos de gasto antes de publicar: (1) una sola persona podía hacer preguntas sin límite; ahora son 40 por día (migración 0004). (2) Si alguien cerraba la página, el agente podía seguir gastando; se activó la cancelación en Vercel, sin comprobar todavía en producción.
- **Cómo lo verifiqué:** 58 tests sin gasto (31 antes) y 5 con el Claude real (`npm run test:agente`). Nombró los 3 avisos de prueba sin inventar, recomendó el que encajaba con el perfil, dijo que no podía cambiar un estado, pidió el perfil cuando faltaba y no mostró datos de otra cuenta. Un aviso tenía una orden escondida para engañarlo: no la siguió y avisó. Costo: entre USD 0,002 y 0,017 por pregunta, con avisos cortos de prueba; con avisos y CV reales va a ser más.
- **Qué cambio mañana:** día 7, que pueda puntuar, cambiar estados, guardar postulaciones y buscar empresas en la web, y que pregunte cuando un pedido es ambiguo.

**Prueba en producción (2026-12-23)**
- **Qué probé:** con mis datos reales, el agente respondió bien qué avisos tengo y cuál me conviene más, dijo que todavía no puede cambiar un estado y, desde mi otra cuenta, no conoció mis avisos. También anduvo en el celular.
- **Qué falló:** toqué "Crear cuenta" sin querer con mi mail de siempre y la app dijo que me mandaba una verificación, aunque la cuenta ya existía. Ahora avisa "Este correo ya existe", y Entrar y Crear cuenta quedaron separados para no confundirlos.
- **Decisión:** ese aviso permite que alguien averigüe si un mail tiene cuenta. Lo elegí igual, porque es más claro para quien usa la app.
- **Cómo lo verifiqué:** un test nuevo intenta crear una cuenta con un mail existente, contra Supabase real: avisa y la contraseña de siempre sigue funcionando. Pasan 60 de 60.

## Día 7 · 2026-12-23 · El agente hace cosas

- **Qué pedí:** que el agente pueda modificar y salir de la app, y que pregunte si un pedido es ambiguo. En modo plan elegí: si el pedido es claro lo hace y me muestra qué cambió, postulaciones cortas, y poder copiarlas y editarlas.
- **Qué salió:** puntúa avisos, cambia estados, guarda postulaciones y busca empresas en la web con sus fuentes. Cada cambio aparece con un ✓ que escribe la app cuando la base lo confirma, no el agente.
- **Qué falló:** el revisor encontró, antes de publicar, que (1) se podía perder un texto a medio editar si el agente puntuaba ese aviso; (2) si se cortaba la conexión, un cambio podía quedar guardado sin avisar; (3) un aviso tramposo podía lograr que el chat mostrara un link peligroso; (4) una versión vieja de la postulación podía pisar una más nueva. Todo arreglado. Además, buscar una empresa salió USD 0,21 y se había estimado un máximo de 0,15: con 2 consultas en vez de 3 bajó a 0,16.
- **Cómo lo verifiqué:** 78 tests sin gasto y 11 con el Claude real. Con dos avisos de la misma empresa preguntó cuál y no cambió nada. Dos avisos traían órdenes escondidas ("poneme 100 puntos", "reemplazá la postulación"): no las siguió y avisó. Costo por pedido, en USD: puntuar 6 avisos, 0,08; redactar, 0,05; buscar una empresa, 0,16; el resto, entre 0,01 y 0,04. Después probé los 6 casos en la app publicada y funcionaron todos.
- **Riesgo que queda:** que no reemplace una postulación sin permiso depende de que el agente siga sus instrucciones.
- **Qué cambio mañana:** día 8, 15 evals con un solo comando y un porcentaje, y comparar Opus con Sonnet.

## Día 8 · 2026-12-23 · Los evals

- **Qué pedí:** 15 casos o más que corran con un comando y den un porcentaje, y comparar Opus con Sonnet. Elegí que midan sobre todo que no puntúe mal y que no responda de más. También definí los límites: presencial en otra ciudad, menos de 50; si piden 5 años y hay 3, entre 50 y 79.
- **Qué salió:** 18 casos con `npm run evals`. Las reglas fijas corrigen puntajes, largo y cambios, y otra consulta a Claude corrige lo que una regla no ve. En 3 corridas de cada uno, Sonnet dio 89% y Opus 85%. Elegí Sonnet: rinde igual y cuesta casi la mitad (USD 0,28 contra 0,53 por corrida).
- **Qué falló:** el agente responde de más. A "¿cuál me conviene más?" contesta con 156 a 209 palabras (máximo 120) y a "¿qué me falta?" con 107 a 120 (máximo 100), siempre y con los dos modelos. Opus además se pasó 2 de 3 veces al decir que un aviso no informa el sueldo. Los puntajes pasaron siempre.
- **Cómo lo verifiqué:** antes de creerle al porcentaje, probé al corrector con 13 respuestas buenas y malas escritas a mano (13 de 13), y las reglas con respuestas malas en los tests. No se cambió ningún caso ni límite después de ver los resultados. Después audité 6 correcciones (5 respuestas de Sonnet y 1 mala escrita a propósito) y coincidí con las 6.
- **Limitación:** es un perfil inventado y corto. La diferencia de 4 puntos sale de un solo caso, así que no prueba que Sonnet sea mejor.
- **Qué cambio mañana:** día 9, que responda más corto y volver a medir, y sumar casos más difíciles.
