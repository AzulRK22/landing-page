# M2 · Decisión propuesta: Campaign API

**Estado:** diseño para aprobación, sin implementación ni infraestructura.
Complementa los ADR de [catálogo](coffee-and-credits-adr-catalog.md) y
[medición](coffee-and-credits-adr-measurement.md). Fuentes de precios revisadas
el 12 de diciembre de 2026; importes en USD, sin impuestos ni licencia TMDB.

## Plataforma y coste estimado

Recomiendo **dos Cloudflare Workers independientes**: uno para búsqueda, sin
acceso a D1 de métricas; otro para métricas, sin acceso a TMDB ni a su secreto.
Cada uno tiene su propio destino API, interruptor, cuotas, configuración de
entorno y rollback. GitHub Pages y las URLs impresas no se mueven. Una caída
o apagado de cualquiera no bloquea el otro ni el recorrido manual. Las cuotas
de cuenta pueden ser compartidas: separar proyectos no es aislamiento de
facturación, por lo que cada servicio debe reservar su propio presupuesto de
operación y poder degradarse. No se ha reservado ningún dominio o subdominio.

| Alternativa | Estimación inicial y decisión |
|---|---|
| **Cloudflare Workers + D1** | [Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) documenta 100 mil solicitudes/día y 10 ms de CPU por invocación; [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) incluye 100 mil filas escritas/día, 5 millones leídas/día y 5 GB. **USD 0/mes** si el volumen, picos y ejecución caben en los límites; en pago, **desde USD 5/mes por cuenta**, antes de excedentes. Workers Paid incluye 10 M solicitudes y 30 M ms de CPU/mes; D1 incluye 50 M filas escritas, 25 mil M leídas y 5 GB. D1 sirve únicamente para medición. |
| **Vercel Functions** | API HTTP viable sin migrar Pages, con almacenamiento aparte, límites e inspección de logs. Presupuestar [Pro](https://vercel.com/docs/plans/pro-plan): **USD 20/mes** de base con crédito de consumo; [uso de funciones](https://vercel.com/docs/functions/usage-and-pricing), almacenamiento, asientos adicionales y excesos aparte cuando apliquen. Alternativa si ya se dispone de una cuenta Pro autorizada y de operación/almacenamiento aislados. |
| **Firebase/Google Cloud** | La [política de CloseCut](../closecut/privacy/es/index.html) documenta Firebase en el producto, no autorización de un endpoint público de campaña. [Blaze](https://firebase.google.com/pricing) ofrece cuota sin coste en invocaciones de Cloud Functions (2 M/mes en la tabla) y cobra por uso; compute, egress, Secret Manager, logs y Firestore deben estimarse aparte. Evaluar solo si el owner confirma proyecto, permisos, separación de IAM y presupuesto; no reutilizar secretos ni proyecto iOS automáticamente. |

Escenario ilustrativo para dimensionar: **5 mil intentos/mes × 3 búsquedas
y × 8 eventos = 55 mil POST/mes**, antes de OPTIONS, bloqueos y tráfico
automatizado. Una escritura D1 por evento sería 40 mil filas/mes antes de
índices, mantenimiento, cuota y exportaciones. El promedio no garantiza
límites diarios: simular el día pico y medir CPU por invocación. Incluir
coste y operaciones adicionales si se usa un coordinador de cuota estricta
como [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/).
En plan gratuito, exceder cuota puede detener el servicio por ese día;
en plan de pago, una alerta de presupuesto no es un tope duro. No incluyo
licenciamiento TMDB, administración, impuestos ni gasto por abuso en el
estimado base.

## Movie Search — contrato propuesto

`POST /v1/movies/search`, HTTPS, JSON. Solo se aceptan `query` y `locale`:

```json
{"query":"Película de ejemplo","locale":"es-MX"}
```

Recortar espacios, normalizar a NFC, aceptar 2–80 puntos de código y
rechazar caracteres de control, tipos inválidos, campos extra y cuerpos
>1 KiB. Locale permitido inicialmente: `es-MX`. Ejemplo **sintético**:

```json
{"results":[{"id":123,"title":"Película de ejemplo","originalTitle":"Example Film","releaseYear":2023}]}
```

Hasta ocho resultados de la primera página. `id` entero positivo;
`releaseYear` entero o nulo; `originalTitle` solo cuando aporte contexto.
`posterPath` opcional y omitido en el piloto inicial: si se licencia luego,
validar solo rutas de imagen del proveedor y construir destinos en el host
de imágenes aprobado. No reenviar payload, popularidad, reparto o sinopsis.

- Adaptador servidor a [GET /3/search/movie](https://developer.themoviedb.org/reference/search-movie),
  host y ruta constantes; construir parámetros con `URLSearchParams`,
  `language=es-MX`, `include_adult=false` y `page=1`. No aceptar URL,
  cabeceras del proveedor ni redirecciones del upstream. No transmitir
  reflexión, cookies, cabeceras originales ni IP del visitante al upstream.
- **Secreto:** exclusivamente `TMDB_READ_TOKEN`, [Worker Secret](https://developers.cloudflare.com/workers/configuration/secrets/)
  del servicio de búsqueda, administrado fuera del repo por personal con
  permisos. Se usa solo como `Authorization: Bearer` en el upstream. No
  introducir valores en prompts, HTML, JS, bundles, URLs, logs, Pages o Git.
  Preferir credencial separada de iOS si TMDB permite aplicación/licencia
  independiente, con revocación y rotación propias. Los previews usan mock
  sin secreto; un entorno real de staging solo con aprobación separada.
- **Controles iniciales a medir:** debounce de 300 ms, abortar solicitud
  desactualizada, máximo 2 s para upstream. CORS con orígenes exactos:
  `https://www.azulrk.com` en producción y solo previews explícitos en
  desarrollo/staging; `Vary: Origin`, sin credenciales. Rechazar origen
  no autorizado, pero un cliente no navegador puede falsificarlo: aplicar
  límites antes del upstream, p. ej. 12 envíos/minuto por clave efímera de
  red y 2 mil solicitudes upstream/día globales, ajustados tras la prueba.
  El [rate limit regional](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
  no garantiza la cuota global; usar reserva atómica en coordinador
  dedicado antes del fetch, cerrar búsqueda si falla y nunca reintentar
  automáticamente contra TMDB. No guardar consultas ni cachearlas en V1.
- **Estados:** 200 con `results: []` si no hay coincidencia; 400 inválido,
  403 origen, 413 tamaño, 429 límite propio o del upstream con
  `Retry-After` cuando corresponda, 503 si está apagado o TMDB devuelve
  401/403 (alerta operativa sin detalles al cliente), 502 para fallo upstream
  y 504 para timeout. Errores solo con códigos estables, sin eco de inputs.
  Captura manual visible todo el tiempo y habilitada de inmediato ante
  cualquier fallo. Probar con mocks de datos, vacío, 401, 429, 5xx, timeout
  y respuestas fuera de orden; no se hicieron consultas reales.
- **Bloqueo previo:** tener el token no acredita uso promocional/comercial.
  Confirmar con TMDB licencia y alcance, y seguir su [FAQ de atribución](https://developer.themoviedb.org/docs/faq):
  logo aprobado, crédito en Acerca de/Créditos y aviso de no respaldo.
  No usar logo en boletos ni material impreso sin autorización aplicable.
  Auditar que logs, trazas, analítica de plataforma y reportes de errores
  no capturen consultas, URL upstream ni encabezado de autorización.

## Campaign Metrics — propuesta de contadores

`POST /v1/metrics/events`: un evento permitido por solicitud; no incluir
texto ni identificador de visitante. El servidor asigna día de campaña
en `America/Mexico_City`. Identificador de combinación:

```text
(day, campaign_id, edition_id, location_id, destination_location_id, entry_channel, event_type)
```

`location_id` es **origen del impreso**; `destination_location_id` solo
existe para clics de indicaciones y debe ser una sucursal verificada del
partner. Para otros eventos y dimensiones no aplicables, normalizar a una
clave interna no nula reservada para no perder unicidad por SQL NULL.
`edition_id` y `location_id` se validan contra una allowlist derivada del
manifiesto activo; el canal es `editorial` o `qr`. En QR se exige el par
edición/sucursal; en editorial la sucursal de origen no aplica.
No incluir `platform_category` ni `ticket_format` inicialmente: no hay
decisión del piloto que dependa de esos desgloses.

| Eventos permitidos | Interpretación |
|---|---|
| `campaign_view`, `qr_landing_view` | Cargas editoriales y de QR respectivamente; no personas únicas. |
| `experience_started`, `movie_selected`, `ticket_created` | Acciones del flujo; el evento de selección jamás incluye título, ID de película o consulta. |
| `ticket_downloaded`, `ticket_share_clicked` | Descarga iniciada e intento de compartir, no guardado ni publicación confirmados. |
| `app_store_clicked` | Clic para CloseCut, no instalación ni activación. |
| `partner_profile_clicked`, `partner_instagram_clicked`, `partner_directions_clicked` | Descubrimiento de Samperio’s; clic en indicaciones no equivale a visita física. |

**Escritura y abuso.** Clave primaria compuesta y una sentencia parametrizada
`INSERT ... ON CONFLICT ... DO UPDATE SET count = count + 1`; no almacenar
filas por evento. Rechazar enums y dimensiones desconocidos o incompatibles,
campos extra y cuerpos >1 KiB. Límite regional, presupuesto diario global
separado de búsqueda, límites por evento, detección de anomalías y apagado.
Usar claves temporales de rate limiting sin exportarlas a D1; no almacenar
IP, nombres, emails, coordenadas, consultas, títulos, notas, referrers, URL
cruda ni identificadores persistentes. Un cliente público puede repetir o
fabricar eventos: emitir una vez por acción cuando sea posible, no reintentar
automáticamente tras un resultado de red ambiguo; no prometer deduplicación
perfecta, personas únicas ni atribución causal. Fallos/429 no cambian el UX.

**Operación.** D1 de producción separado de staging; preview local usa mocks
y jamás la base de producción. Proponer 90 días pospiloto para contadores
diarios y total agregado pactado después; comprobar restauraciones y
[retención de backups de D1](https://developers.cloudflare.com/d1/reference/time-travel/).
Exportación interna bajo IAM de mínimo privilegio; no crear endpoint admin
público. Entregar a Samperio’s solo agregados, con celdas pequeñas suprimidas
cuando proceda. Excluir logs de cuerpos/trazas, revisar IP/retención que
trate la plataforma y acordar aviso y consentimiento antes de emitir
eventos. No reactivar GA4. Complementar clics con recuento físico agregado.

**Aprobaciones que desbloquean trabajo futuro:** titular/licencia y credencial
independiente TMDB; proveedor y límites operativos; política, consentimiento,
retención y permisos de exportación; definición de picos y presupuesto.
Aunque se apruebe un servicio, el otro no se activa por implicación.
