# Coffee & Credits · M6A: búsqueda de películas

La campaña sigue en borrador. No hay backend desplegado, endpoint en el
frontend, credencial local ni llamadas reales a TMDB. La captura manual y
el boleto M5 no dependen del catálogo.

## Prueba local sin credenciales

```sh
node scripts/generate-closecut-campaigns.mjs --check
node --test scripts/*.test.mjs
python3 -m http.server 8765 --bind 127.0.0.1
```

- [Captura manual, modo por defecto](http://127.0.0.1:8765/_campaign-preview/generated/closecut/coffee-and-credits/centro/001/).
- [Catálogo simulado, solo en loopback](http://127.0.0.1:8765/_campaign-preview/generated/closecut/coffee-and-credits/centro/001/?catalogo=mock).
  Buscar «café» muestra dos resultados sintéticos con años distintos;
  «error» permite probar recuperación; un término sin coincidencias muestra
  el estado vacío. El simulador del navegador no hace solicitudes de búsqueda.
- El [Worker](../_campaign-services/movie-search/worker.mjs) reutiliza los
  mismos fixtures cuando su modo local es `mock`. Los tests llaman al handler
  con Request/Response y simulan el upstream y los bindings; no equivalen a
  un despliegue ni certifican el runtime de Cloudflare.

`disabled` es el valor inicial. `mock` en el cliente exige HTTP, host
loopback, ruta generada de preview y un único `catalogo=mock`. `live`
requiere un endpoint HTTPS explícito, autorización de build, CSP acotada y
configuración del Worker. El enlace de preview no puede activar `live`;
el build actual mantiene `connect-src 'none'`.

## Contrato y límites

`POST /v1/movies/search` con `application/json` UTF-8 y un origen exacto
autorizado. Máximo **1,024 bytes**, incluyendo cuerpos por streaming.
Solo `query` (2–80 puntos de código, normalizado a NFC, sin caracteres de
control ni de direccionamiento bidi) y `locale: "es-MX"`.

```json
{"query":"café","locale":"es-MX"}
```

```json
{"results":[{"id":1,"title":"Café de prueba","year":1998}]}
```

El ejemplo es sintético. Hasta ocho resultados con ID entero positivo,
título y año verificable o nulo. `originalTitle` se incluye únicamente
cuando difiere. El año se acota al rango del formulario; fechas válidas
fuera de ese rango pasan a nulo. Se valida la forma, tamaño y fechas de
la respuesta upstream; se excluyen resultados marcados como adultos. No se
reenvían pósters, imágenes, sinopsis, ratings ni la respuesta upstream.

| Respuesta | Comportamiento |
|---|---|
| `200` | Resultados o array vacío. |
| `204` | Preflight válido con POST y Content-Type. |
| `400/403/404/405/413/415` | Entrada, origen, ruta, método, tamaño o MIME no admitido. |
| `429` | Límite regional, cuota diaria o límite de TMDB. `Retry-After` acotado; sin reintento automático. |
| `502/503/504` | Upstream inválido/fallido, búsqueda cerrada (incluye 401/403 upstream) o timeout. Mensajes sin eco de la consulta. |

El adaptador solo transmite el valor escrito explícitamente en el buscador.
Hay debounce de 300 ms, cancelación y descarte de respuestas obsoletas,
timeout local de 4.5 s y timeout upstream de 2 s. Elegir un resultado llena
los campos editables y lleva el foco a Continuar. El estado local retiene
`source` manual o tmdb y `catalogId` solo para una selección live no editada.
Las selecciones mock se tratan como manuales. El snapshot v1 y el PNG
reciben solo título y año; editar cualquiera elimina la procedencia.

## Seguridad y separación

El Worker acepta exclusivamente la ruta documentada, no toma hosts ni URLs
del cliente y consulta solo [TMDB /3/search/movie](https://developer.themoviedb.org/reference/search-movie)
con `include_adult=false` y `redirect:"error"`. CORS no autentica:
el navegador puede aplicarlo, pero otro cliente puede enviar un Origin
arbitrario. El modo live falla cerrado si falta autorización, secreto,
binding regional, coordinador global o IP de Cloudflare. El límite del
ejemplo es **12/minuto por IP en cada región**; un Durable Object SQLite
reserva **hasta 2,000 intentos upstream/día UTC** de manera transaccional.
Un intento fallido consume cupo; no se reintenta. El coordinador solo
mantiene un contador del día, sin consulta, cuenta o historial.

El Worker no registra ni guarda consultas. El rate limiter administrado
recibe la IP de entrada como clave transitoria del límite; no se copia
al coordinador, al cuerpo ni a TMDB. El upstream ve la consulta y la
conexión del Worker. La plataforma y el proveedor pueden tratar metadatos
de red; el código no puede prometer retención cero de terceros. Evitar
capturar URL upstream, autorización, IP, cuerpos o respuestas en trazas,
Tail, Logpush y herramientas de observabilidad; revisar configuración de
cuenta y política del proveedor antes de activar. No enviar reflexiones,
títulos manuales, boleto, edición, sucursal, cookies ni referrer.

`_campaign-services` y `_campaign-preview` están excluidos de Pages.
`.dev.vars*`, `.env*`, `.wrangler/` y `wrangler.local.toml` se excluyen
de Git y Pages. La prueba de generación comprueba que HTML/manifiesto no
contengan el Worker, su endpoint upstream ni el nombre del secreto. Antes
de publicar, inspeccionar también el artefacto real de Pages y cualquier
configuración propia de su pipeline. Si más tarde se usa una publicación
sin Jekyll, replicar las exclusiones en el empaquetador.

## Preparación futura, no ejecutada

1. Responsable de cuenta Cloudflare autorizado, Workers, Durable Objects
   SQLite y permisos de configuración/secrets; Node y versión vigente de
   Wrangler con soporte para Rate Limiting y Durable Objects. Para dev,
   copiar [wrangler.example.toml](../_campaign-services/movie-search/wrangler.example.toml)
   a `wrangler.local.toml`, cambiar solo `SEARCH_MODE` a `mock` y,
   desde el servicio, usar `npx wrangler dev --local --config wrangler.local.toml`.
   No usar conexiones o bindings remotos. Para probar la API local:
   `curl -H 'Origin: http://127.0.0.1:8765' -H 'Content-Type: application/json' --data '{"query":"café","locale":"es-MX"}' http://127.0.0.1:8787/v1/movies/search`.
2. Confirma la licencia para el piloto comercial y la aprobación explícita
   antes de toda llamada real. El [FAQ oficial de TMDB](https://developer.themoviedb.org/docs/faq)
   requiere logo aprobado, menos prominente que la marca principal, y su
   aviso de no certificación/respaldo en About/Credits. Hay espacio oculto
   para atribución en búsqueda; no se descargó un asset TMDB. El token
   disponible no acredita licencia y no se debe reutilizar del app nativa
   sin autorización.
3. En una etapa aprobada, definir staging y producción separados, bindings
   con namespaces independientes, origen HTTPS exacto, límites de solicitudes
   perimetrales para métodos/preflight, presupuesto y observabilidad revisada.
   Declarar explícitamente variables y bindings no heredables en cada
   entorno de Wrangler. Con el modo todavía deshabilitado, el responsable
   podrá crear y desplegar primero el Worker de staging desde Wrangler
   (`npx wrangler deploy --env staging --config wrangler.approved.toml`,
   solo en esa etapa y con la configuración aprobada); usar un destino
   staging autorizado. La migración SQLite del ejemplo provisionará el
   coordinador con el despliegue, no en este hito.
   Guardar únicamente `TMDB_READ_TOKEN` en Worker Secrets desde el dashboard
   o con `npx wrangler secret put TMDB_READ_TOKEN --env staging` para el
   ambiente previsto; introducirlo en el prompt seguro, no como argumento,
   variable de Wrangler, archivo versionado o mensaje. Revisar y rotar los
   secretos independientemente por ambiente.
4. Probar primero staging con mocks. Con autorización separada: revisar
   logs/trazas, probar protección real de cuotas y fallos, headers de CORS,
   consumo, `429`, respuesta inválida, móvil y compatibilidad con el boleto.
   Después de aprobar la atribución, configurar explícitamente el endpoint
   del cliente y añadir **solo** su origen a CSP. Habilitar `SEARCH_MODE=live`
   y `TMDB_AUTHORIZED=true` en el Worker, además del flag de cliente, en
   una revisión deliberada. No se ha hecho ninguno de estos cambios.
5. Rollback rápido: poner el Worker en `disabled`, desactivar el cliente
   y restaurar `connect-src 'none'`. La captura manual y los boletos siguen
   operativos. Revocar el secreto si hubo sospecha de exposición.

Coste: no hay infraestructura existente creada en M6A. El
[plan Workers](https://developers.cloudflare.com/workers/platform/pricing/)
y [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/)
pueden costar USD 0 si el piloto cabe en las cuotas; Workers Paid parte
de USD 5/mes antes de excesos y licencia TMDB. Cada intento admitido
implica una solicitud al Worker y una reserva en el coordinador; incluir
preflight, rechazos, escrituras y picos en el cálculo. La cuota local no
es un tope de facturación de Cloudflare: tráfico rechazado todavía puede
consumir solicitudes. En Free, al alcanzar límites diarios el servicio
puede quedar temporalmente indisponible; la entrada manual es el fallback.
Por ejemplo, 5,000 experiencias × 3 términos son 15,000 POST, como máximo
15,000 reservas y hasta 15,000 preflights si no se reutiliza ninguno.
La media encaja holgadamente en las cuotas de solicitudes, pero el pico
diario, la CPU y el volumen de otras apps de la cuenta se deben medir.
No hay D1 ni analytics.
