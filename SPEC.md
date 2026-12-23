# Spec: TrackHire

## Qué problema resuelve
Cuando buscás trabajo juntás avisos de muchos lados y es difícil saber a cuáles conviene postularse primero y qué escribir en cada postulación. Esta app guarda tus avisos, un agente de IA los compara con tu perfil, les pone un puntaje y te ayuda a redactar la postulación.

## Usuario
Una persona que busca trabajo y quiere ordenar su búsqueda. Cada usuario ve solo sus propios datos.

## Flujo principal
1. **Perfil:** pego el texto de mi CV y mis preferencias (rol buscado, sueldo, modalidad, ubicación) y lo guardo. Al guardar vuelvo al inicio con el aviso "se guardó tu perfil".
2. **Cargar aviso:** pego el link y el texto del aviso. La app detecta o me deja completar empresa y puesto.
3. **Lista de avisos:** veo todos mis avisos con su estado y su puntaje, ordenados del más al menos conveniente.
4. **Detalle de un aviso:** veo el texto completo, el puntaje con su motivo, y cambio el estado (Guardado → Postulado → Entrevista → Oferta, o Descartado / Rechazado). También puedo corregir empresa, puesto, link y texto, o borrar el aviso (pregunta antes de borrar).
5. **Agente:** le escribo pedidos en lenguaje natural, por ejemplo:
   - "¿Cuál de mis avisos me conviene más y por qué?"
   - "Puntuá los avisos que todavía no tienen puntaje."
   - "Marcá el de Mercado Libre como postulado."
   - "Redactame la postulación para el aviso de Globant."
   - "Buscá información de la empresa de este aviso."

## Qué hace el agente (tools)
| Tool | Tipo | Qué hace |
|---|---|---|
| `ver_avisos` / `ver_aviso` / `ver_perfil` | Lee datos | Trae la lista de avisos, el texto completo de los que necesita y el perfil del usuario |
| `puntuar_aviso` | Modifica datos | Guarda puntaje 0–100 y motivo en un aviso |
| `cambiar_estado` | Modifica datos | Cambia el estado de un aviso |
| `guardar_postulacion` | Modifica datos | Guarda el borrador de postulación de un aviso |
| `buscar_empresa` | Sale de la app | Busca información de la empresa en la web |

Reglas del agente:
- Solo actúa sobre los datos del usuario que está usando la app.
- Si un pedido es ambiguo (por ejemplo, hay dos avisos de la misma empresa), pregunta cuál antes de cambiar nada.
- Si el pedido es claro, lo hace y la app muestra qué cambió. Solo pide permiso antes de reemplazar una postulación ya guardada.
- La postulación es un mensaje corto (120 a 180 palabras) y no inventa experiencia. Se puede copiar y editar en el detalle del aviso.
- Si un pedido está fuera de su alcance (por ejemplo, "postulate por mí en LinkedIn"), dice que no puede. No inventa.
- El puntaje se basa solo en el perfil y el texto del aviso. Si falta el perfil, lo pide.

## Fuera de alcance (no se hace en estas 2 semanas)
- Postularse automáticamente en sitios de empleo.
- Leer avisos directamente desde LinkedIn u otros sitios a partir del link.
- Enviar mails reales a empresas.

## Mejoras planificadas
- **Subir el CV en PDF (después del agente):** subo el PDF, Claude lo lee y completa el texto del CV; yo lo reviso y corrijo antes de guardar. Pedido después de probar el perfil el día 2.

## Criterios de "terminado" (cada uno pasa o no pasa)
Cómo se prueba cada uno está al lado.

**Cuentas y datos**
1. Puedo crear una cuenta, entrar y salir desde la computadora y desde el celular. → *Lo hago en la URL pública.*
2. Lo que guardo sigue ahí después de cerrar sesión y volver a entrar. → *Guardo el perfil, salgo, entro y lo veo igual.*
3. Un usuario no ve los datos de otro. → *Con la cuenta A cargo un aviso; con la cuenta B no aparece, ni en la lista ni pidiéndoselo al agente.*

**Flujo principal**
4. Puedo guardar y editar mi perfil; al guardar vuelvo al inicio y me avisa que se guardó. Si salgo sin guardar, lo que cambié se descarta. → *Lo edito, guardo, veo el aviso en el inicio y el cambio aparece al volver al perfil. Cambio un campo, salgo sin guardar, vuelvo y veo lo guardado.*
5. Puedo cargar un aviso pegando link y texto, y aparece en mi lista. → *Cargo 3 avisos reales y los veo.*
6. Un aviso sin empresa o sin texto no se guarda y me dice qué falta. → *Intento guardarlo vacío.*
7. Puedo cambiar el estado de un aviso y se ve en la lista; puedo editar sus datos y borrarlo (pide confirmación). → *Paso uno a "Postulado", corrijo el puesto de otro y borro uno de prueba.*
8. La lista se ordena por puntaje, de mayor a menor; los avisos sin puntaje van al final. → *Con avisos puntuados y sin puntuar.*

**Agente**
9. Ante "¿qué avisos tengo?", responde con mis avisos reales, sin inventar ninguno. → *Comparo con la lista.*
10. Ante "puntuá mis avisos", cada aviso queda con un puntaje 0–100 y un motivo que menciona algo de mi perfil, y se ve en la app. → *Miro la lista.*
11. Ante "marcá X como postulado", el estado cambia en la app. → *Miro el detalle.*
12. Ante "redactame la postulación para X", guarda un borrador que menciona la empresa y el puesto correctos. → *Lo leo en el detalle.*
13. Ante "buscá información de la empresa X", trae datos de la web con la fuente. → *Abro la fuente.*
14. Ante un pedido ambiguo, pregunta en lugar de adivinar. → *Con dos avisos de la misma empresa, le digo "marcá el de Globant".*
15. Ante un pedido fuera de alcance, dice que no puede. → *Le pido "postulate por mí en LinkedIn".*

**Evals y entrega**
16. Hay al menos 15 casos de prueba del agente que corren con un solo comando y muestran un porcentaje de aprobación.
17. Un cambio chico pedido en vivo queda publicado en menos de 30 minutos.
