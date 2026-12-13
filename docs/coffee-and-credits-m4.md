# Coffee & Credits · M4

M4 es una microexperiencia local del preview estático, sin API, instalación,
cuenta, almacenamiento persistente ni exportación. Ejecuta desde la raíz:

```sh
node scripts/generate-closecut-campaigns.mjs --check
node --test scripts/*.test.mjs
node scripts/audit-site.mjs
python3 -m http.server 8765 --bind 127.0.0.1
```

- [Entrada física Nostalgia · Centro](http://127.0.0.1:8765/_campaign-preview/generated/closecut/coffee-and-credits/centro/001/)
- [Entrada física Comfort · Campestre](http://127.0.0.1:8765/_campaign-preview/generated/closecut/coffee-and-credits/campestre/002/)
- [Selector editorial sin sucursal](http://127.0.0.1:8765/_campaign-preview/generated/closecut/es/coffee-and-credits/experiencia/)
- [Connection](http://127.0.0.1:8765/_campaign-preview/generated/closecut/es/coffee-and-credits/experiencia/?edicion=003),
  [Identity](http://127.0.0.1:8765/_campaign-preview/generated/closecut/es/coffee-and-credits/experiencia/?edicion=004),
  [Discovery](http://127.0.0.1:8765/_campaign-preview/generated/closecut/es/coffee-and-credits/experiencia/?edicion=005) y
  [Together](http://127.0.0.1:8765/_campaign-preview/generated/closecut/es/coffee-and-credits/experiencia/?edicion=006).
  La numeración siempre conserva tres dígitos.

Las doce rutas físicas comparten el template y reciben su ficha a partir del
EntryPoint del generador. En editorial `?edicion=` solo admite IDs exactos
y únicos; un fragmento previo `#edicion-001` también funciona al llegar.
Sin selección válida aparece la colección; no se asigna sucursal por defecto.
Sin JavaScript, el HTML físico conserva la pregunta, la edición y los enlaces
a colección/partner; la ruta editorial muestra las seis preguntas.

## Flujo y privacidad

1. **Recuerda:** invitación, pregunta y bienvenida de la edición.
2. **Elige:** título manual (1–120 puntos de código, sin truncado); año
   opcional de cuatro dígitos entre **1888 y 2100**. Cubre películas antiguas
   y estrenos anunciados; validar un año no verifica su existencia.
3. **Reflexiona:** prompt de edición y nota opcional de hasta 280 puntos de
   código. Contador visible y asociado al campo; si se rebasa el límite
   no se corta el texto. Se puede editar, volver o continuar sin reflexión.
4. **Conserva:** boleto HTML, no exportación. Editar devuelve al paso de
   reflexión. Los CTA de descubrimiento aparecen después del boleto.
   En Android se ofrece el sitio de CloseCut y se identifica iOS como la
   disponibilidad en App Store. Las indicaciones geográficas aparecen
   únicamente para una entrada física con destino aprobado.

`schemaVersion`, `campaignId`, `editionId`, `locationId` nullable y
`entryChannel` describen el contexto. `currentStep`, `movie`, `reflection`
y `ticketSnapshot` viven en memoria. El formulario conserva sus valores al
retroceder internamente; borrar, reiniciar, salir o recargar descarta los
datos, incluidos campos y DOM de vista previa. Se limpia también al
restaurar desde la caché de navegación. Nada del usuario forma parte del
manifiesto ni de las URLs. No hay almacenamiento web, clipboard ni servicios.
La CSP de estas páginas bloquea conexiones y envío de formularios. Fuentes
preexistentes pueden hacer solicitudes de CSS/fuentes al cargar la página,
sin usar entradas del usuario.

## Contrato de render M5

`ticketSnapshot` v1 se crea en `finish`: `campaign: {id, name}`,
`edition: {id, name, intent}`, `palette: {espresso, cream, edition}`,
`movie: {title, year|null}`, `reflection: string|null`, `result` y
`brand: {partner, closecut, partnerWordmark|null}`. El asset opcional
proviene solo de configuración aprobada e incluye ruta local, alt y
dimensiones. La captura manual no necesita resultados ni posters.

M5 puede consumir este mismo snapshot para 1080 × 1920 y 1080 × 1350.
Preparar la variante compartible copiando el snapshot con
`reflection: null`; no leer la nota desde el DOM ni incluirla salvo
consentimiento explícito para la variante privada. Resolución, wrapping,
carga de fuentes, calidad y exportación quedan fuera de M4.

## Límites y validación pendiente

La captura manual se puede extender junto a la selección de película
(`chooseMovie`). El punto para medición futura es la transición exitosa
del flujo, no la captura del texto. Ninguno de los dos tiene adaptador,
feature flag remoto ni transporte en M4.

Validar después Safari iOS y Chrome Android reales: entrada desde la cámara,
teclado virtual, VoiceOver/TalkBack, retroceso del navegador, descarga futura
y lectura a tamaños de texto mayores. El objetivo de 30–60 segundos requiere
medición con personas; no queda demostrado por la automatización. No se volvió
a usar Safari WebDriver ni se accedió a Figma debido al límite ya conocido.
