# Coffee & Credits · M6B: medición agregada

**Estado:** solo local, en borrador. El Worker de métricas no comparte
bindings, secretos, datos ni despliegue con el Worker de búsqueda.
No hay D1 remoto, cron, GA4, exportación pública, identificadores de
visitante ni almacenamiento de eventos individuales.

## Preview y modos

```sh
node scripts/generate-closecut-campaigns.mjs --check
node --test scripts/*.test.mjs
python3 -m http.server 8765 --bind 127.0.0.1
```

- [Sin métricas](http://127.0.0.1:8765/_campaign-preview/generated/closecut/coffee-and-credits/centro/001/):
  modo `disabled`, predeterminado, sin solicitudes de medición.
- [Métricas simuladas](http://127.0.0.1:8765/_campaign-preview/generated/closecut/coffee-and-credits/centro/001/?metricas=mock):
  abrir «Métricas simuladas · solo este documento» al final. Los contadores
  se calculan en memoria y desaparecen al navegar. No se envía tráfico.
- [Fallo simulado](http://127.0.0.1:8765/_campaign-preview/generated/closecut/coffee-and-credits/centro/001/?metricas=mock-error):
  la emisión local se rechaza sin interrumpir el boleto.
- `live` no se puede activar por URL. La build actual mantiene
  `connect-src 'none'`, omite endpoint y exige aprobación explícita y una
  función de permiso antes de siquiera construir un transporte live.
  `mock` y `mock-error` solo funcionan en HTTP loopback y en rutas
  generadas de preview. El flag no se propaga al navegar.

## Matriz de eventos

| Evento | Punto exacto | Repetición permitida |
|---|---|---|
| `campaign_view` | Al montar la landing editorial. No cuenta el selector de preguntas. | Una vez por documento; una recarga crea otra vista. |
| `qr_landing_view` | Al resolver una entrada física válida, con edición y sucursal del manifiesto. | Una vez por documento; no por regresar de un paso. |
| `experience_started` | Pulsar la acción de inicio desde la invitación. | Una vez por borrador. Reiniciar o eliminar habilita otro intento. |
| `movie_selected` | Confirmar título y año válidos y avanzar al paso de reflexión. No cuenta escribir o escoger una sugerencia antes de confirmar. | Una vez por borrador. |
| `ticket_created` | Disponible el primer PNG válido después de crear el boleto. Un error de render no cuenta. | Una vez por borrador; no por edición, formato, privacidad o reintento exitoso posterior. |
| `ticket_downloaded` | Clic en la descarga con PNG disponible. Abrir la imagen no cuenta. | Cada clic explícito; no confirma guardado final. |
| `ticket_share_clicked` | Clic de compartir con el archivo preparado; se registra el intento incluso si el sistema pierde soporte o se cancela. | Cada intento explícito, no publicación. |
| `app_store_clicked` | Clic en el enlace anotado que realmente apunta a App Store. El enlace alternativo de CloseCut en Android no cuenta. | Cada clic; no instala ni registra primera apertura. |
| `partner_profile_clicked` | Clic en un enlace anotado hacia el perfil de Samperio’s. | Cada clic; no afirma visita física. |
| `partner_instagram_clicked` | Clic en un enlace oficial anotado en la landing o el perfil. | Cada clic; no confirma follow. |
| `partner_directions_clicked` | Clic en mapas de una ubicación aprobada, desde QR o perfil. | Cada clic; exige ID de destino verificado y distingue origen físico. Como las sucursales actuales son provisionales, ningún mapa se instrumenta aún. |

La deduplicación existe solo en el documento/borrador, no identifica
personas. No hay reintentos automáticos ni cola persistente; se puede
perder un evento al salir, sin afectar la navegación ni la descarga.

## API privada por diseño de datos, no por autenticación

`POST /v1/events`, `application/json` UTF-8, máximo 512 bytes incluso
con streaming. Solo seis campos exactos; toda propiedad extra se rechaza:

```json
{"campaign_id":"coffee-and-credits","edition_id":"001","location_id":"centro","entry_channel":"qr","event_type":"qr_landing_view","destination_location_id":null}
```

El Worker valida los IDs contra la configuración de campaña, y las
combinaciones tanto en el contrato como en SQLite. `qr` exige edición y
ubicación; `editorial` nunca tiene ubicación. `partner` y `homepage`
no tienen edición ni ubicación de origen. Homepage queda reservado: no
se añade código a las páginas públicas. Desde el perfil no se reconstruye
un origen de un documento anterior. Destino solo para indicaciones
verificadas. No se aceptan día, conteo ni atributos del navegador.

Respuesta éxito `204`; `400` contrato/preflight, `403` origen, `404`
ruta, `405` método, `413` tamaño, `415` MIME, `429` límite y `503`
apagado/fallo. El origen permitido se devuelve explícitamente sin
credenciales. **No hay GET, endpoint admin ni lectura pública**. CORS no
es autenticación. El adaptador live previsto usa `fetch` con keepalive,
sin cookies ni referrer y sin esperar antes de navegar.

## D1, cuotas y retención

Las [migraciones](../_campaign-services/metrics/migrations) crean dos
tablas estrictas e independientes. `daily_metrics` contiene solo día UTC,
campaña, edición, sucursal de origen, canal, evento, sucursal de destino y
contador. La clave primaria compuesta comienza por día: permite buscar el
total diario y purgar por fecha sin un índice secundario por evento.
Los nulos del contrato se convierten en cadena vacía para que SQLite no
permita claves duplicadas por NULL. Un solo UPSERT parametrizado comprueba
la suma del día e incrementa atómicamente. No hay una fila por acción.

Propuesta: **5,000 escrituras aceptadas/día** para esta base y **30
solicitudes/minuto/IP por región** en el binding, más límites perimetrales
por verificar. El tope de escrituras no detiene lecturas, preflight ni
solicitudes rechazadas. Un bot puede falsear contadores o agotar la cuota;
el límite regional es aproximado y no mide personas. El Worker live falla
cerrado sin aprobación, D1, rate limit o IP confiable. La IP se usa
transitoriamente como clave del proveedor, nunca en D1 ni en los CSV.
No se ha verificado la retención real de los logs de Cloudflare.

`day` se asigna en el servidor en **UTC**. En Ciudad de México, a UTC−06,
un cambio de día UTC ocurre a las 18:00 locales del día previo; no comparar
cortes diarios con registros cerrados a medianoche local sin conciliación.
La propuesta es **90 días inclusivos** para contadores diarios, con
`day < asOf menos 89 días` como corte. Exportaciones agregadas históricas
tienen su propia caducidad por acordar. El registro operativo de
distribución se mantiene separado. D1
[Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
puede restaurar datos borrados dentro de su ventana (7 días Free, 30 Paid
según la documentación consultada); reejecutar purga tras restaurar.
No hay tarea programada. En una etapa aprobada, probar dry-run, revisión
del borde UTC y ejecución con Cron UTC o herramienta operativa equivalente.

## Operación local y CSV

Node 22.13+ con `node:sqlite` permite aplicar las migraciones sin
cuenta Cloudflare. El CLI no se puede llamar por HTTP y escribe en
`_campaign-services/metrics/.local/`, excluido de Git y Pages. Solo
administradores con acceso local al archivo pueden exportar.

```sh
node _campaign-services/metrics/admin.mjs init
node _campaign-services/metrics/admin.mjs export metrics 2026-12-01 2026-12-12 centro
node _campaign-services/metrics/admin.mjs purge 2026-12-12
```

Para aplicar una purga verificada, repetir con `--apply`. Para registrar
distribución, copiar la [plantilla CSV vacía](../_campaign-services/metrics/distribution.template.csv)
a un directorio privado, completar datos reales y ejecutar
`node _campaign-services/metrics/admin.mjs import-distribution RUTA.csv`.
Cada fila asigna a un día UTC, sucursal y edición: impresión asignada al
lote del día, remanente disponible y entregas efectuadas. Disponibles +
entregados no puede exceder lo impreso/asignado. No dupliques stock de
arrastre como impresión nueva. Reimportar **reemplaza** el estado de ese
día/sucursal/edición; filas duplicadas en el mismo archivo o desconocidas
fallan en bloque. No se incluyeron cifras reales ni inventadas. Usar
`export distribution` para la salida operativa.

Para una etapa remota, solo administradores autorizados pueden obtener
agregados con herramientas D1 de lectura/mínimo privilegio. Si hace falta
CSV, depositar el export en un soporte privado y formatearlo fuera del
Worker. No publicar CSV, consultas SQL ni archivos de base de datos.
Compartir con el partner solo agregados aprobados, agrupando celdas pequeñas
cuando corresponda. El CLI local no se conecta a D1 remoto.

## Indicadores y limitaciones

| Interés | Definición |
|---|---|
| Campaña: aperturas por boleto | `qr_landing_view / distributed`, en cohortes de fechas UTC y misma sucursal/edición, solo si hay entregas verificadas. No dividir entre impresos. Lecturas tardías o reenviadas pueden exceder 100%. |
| Campaña: inicios | `experience_started / qr_landing_view` en canal QR. Para editorial, `experience_started / campaign_view` es solo un proxy de tráfico que incluye entradas directas que no tienen vista de landing; no reportarlo como conversión exacta. No sumar denominadores incompatibles. |
| CloseCut: creación y descarga | `ticket_created / experience_started` y `ticket_downloaded / ticket_created`, con el mismo alcance; una creación y varias descargas pueden elevar la razón. |
| CloseCut: interés de instalación | Conteo de `app_store_clicked`. No prueba instalaciones ni usuarios activos. |
| Samperio’s: navegación | Conteos separados de perfil, Instagram e indicaciones. Desglosar origen y destino en indicaciones; no inferir afluencia física. |

Devolver «sin base» cuando el denominador sea cero. No deducir usuarios
únicos ni conversiones causales: las recargas, navegaciones y bots pueden
alterar los cocientes. Reportar periodos, canal, sucursal y tamaño del
denominador junto al indicador.

## Aviso de privacidad — borrador, no publicar aún

> Si decides permitir la medición de Coffee & Credits, contaremos acciones
> como abrir la campaña, iniciar la experiencia, preparar o descargar un
> boleto y tocar enlaces hacia CloseCut o Samperio’s. El conteo se agrupa por
> día, canal, edición y sucursal cuando corresponde. No se envían tu
> película, año, búsqueda, reflexión o imagen; no creamos un identificador
> de seguimiento ni usamos cookies para medir esta campaña. Cloudflare
> procesa las solicitudes y puede tratar datos técnicos de red para operar
> y limitar abuso. Proponemos guardar contadores diarios 90 días para
> evaluar la colaboración y compartir reportes agregados. Puedes completar
> la experiencia y descargar tu boleto aunque la medición esté apagada.

Antes de habilitar live, validar responsable y canal de contacto, roles de
CloseCut/Samperio’s/Cloudflare, logs efectivos, plazos, derechos, jurisdicción
y mecanismo de permiso conforme a la
[LFPDPPP mexicana](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf)
y al marco que corresponda. Propuesta conservadora: opt-in claro antes de
emitir y revocación sin degradar el flujo. Que D1 no guarde IP ni texto
privado no hace anónima toda la infraestructura. Este borrador no es
una declaración de cumplimiento ni se presenta al público en M6B.

## Preparación futura, no ejecutada

- Revisar versiones de Node y Wrangler y acceso del operador. Para
  emular D1 en local en una etapa posterior, copiar
  [la configuración de ejemplo](../_campaign-services/metrics/wrangler.example.toml)
  a `wrangler.local.toml`, fijar `METRICS_MODE="mock"`, aplicar con
  `npx wrangler d1 migrations apply METRICS_DB --local --config wrangler.local.toml`
  y arrancar `npx wrangler dev --local --config wrangler.local.toml`.
  La prueba implementada usa SQLite nativo y un doble del binding D1.
- Solo tras aprobación crear D1 de staging y producción independientes,
  con [CLI D1](https://developers.cloudflare.com/d1/cli-commands/) y
  permisos mínimos. Sustituir el UUID de ejemplo, declarar binding y
  allowlists exactas por entorno, revisar nombres y namespaces de los
  límites, aplicar [migraciones D1](https://developers.cloudflare.com/d1/reference/migrations/)
  a staging primero y desplegar el Worker de métricas apagado. No reutilizar
  namespaces o servicios de búsqueda. Corroborar writes concurrentes, UTC,
  cuota, CORS, fallos, tráfico, Telemetry/Logpush y ausencia de cuerpos o IP
  persistidos por la configuración final.
- Después de aprobar aviso, permiso y coste, permitir únicamente el host
  de métricas en CSP y configurar endpoint y función de consentimiento
  aprobados en frontend. Activar explícitamente Worker y cliente. Para
  rollback, apagar ambos, restaurar `connect-src 'none'` y conservar la
  política de borrado de lo ya medido. No añadir GA4 ni bloquear descargas.
- Cuotas consultadas: [Workers](https://developers.cloudflare.com/workers/platform/pricing/)
  Free anuncia 100,000 solicitudes/día y 10 ms CPU por invocación;
  [D1](https://developers.cloudflare.com/d1/platform/pricing/) Free,
  5 M filas leídas/día, 100,000 escritas/día y 5 GB. Con 5,000 sesiones de
  experiencia **estimadas** × 8 acciones son 40,000 POST al mes, además de
  preflight y rechazos. Cada POST aceptado hace un UPSERT más una suma
  limitada a las combinaciones activas de ese día; medir filas leídas en
  picos, además de exportaciones, purgas, CPU y tráfico automatizado.
  El coste puede ser USD 0 si el piloto cabe en Free; Workers Paid parte
  de USD 5/mes, más uso atribuible. Un límite de escrituras no es un
  presupuesto de cuenta. No se creó un recurso remoto ni se desplegó cron.
