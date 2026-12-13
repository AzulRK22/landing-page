# Coffee & Credits · M5

Dentro del preview local, el boleto de M4 ahora se puede exportar sin cuenta
ni servicios. Desde la raíz:

```sh
node scripts/generate-closecut-campaigns.mjs --check
node --test scripts/*.test.mjs
node scripts/audit-site.mjs
python3 -m http.server 8765 --bind 127.0.0.1
```

[Prueba Nostalgia](http://127.0.0.1:8765/_campaign-preview/generated/closecut/coffee-and-credits/centro/001/)
o abre el [selector editorial](http://127.0.0.1:8765/_campaign-preview/generated/closecut/es/coffee-and-credits/experiencia/).
Los quince documentos siguen fuera del árbol publicable.

## Contrato y composición

`ticketSnapshot` v1 sigue siendo la entrada. M5 añade los campos públicos
`campaign.tagline`, `campaign.volume` y el wordmark opcional de CloseCut
a la misma versión; no agrega ubicación, canal, datos de seguimiento ni
póster al arte. `exportTicket(snapshot, format, includeReflection = false)`
selecciona explícitamente los campos permitidos. Devuelve formato,
dimensiones, nombre seguro y la representación que comparten HTML y Canvas.
El renderer entrega un Blob PNG con cabecera y dimensiones comprobadas. La
vista accesible HTML sigue disponible aunque la imagen no pueda generarse.

El marco doble, las perforaciones, la numeración, el título protagonista y
la firma de ambas marcas se dibujan con una grilla común; el área vertical y
la escala se calculan por separado, no por recorte.

| Formato | Dimensiones | Márgenes de marco | Título | Reflexión |
|---|---:|---|---|---|
| Stories | 1080 × 1920 | 80 px lateral, 180 px vertical | 64–110 px | 36–44 px |
| Portrait | 1080 × 1350 | 80 px lateral y vertical | 56–96 px | 30–40 px |

Se mide el ancho y la altura reales del texto. Se respetan los saltos y,
cuando está disponible, los grafemas de Intl.Segmenter. No se recorta texto
ni se usa tipografía menor al mínimo; combinaciones extremas devuelven un
error recuperable. Los márgenes son del diseño, no una garantía de zona
segura para todas las interfaces sociales.

## Origen y uso de los assets

- [Samperio’s](../_campaign-preview/assets/brand/samperios.png) y
  [CloseCut Movie Journal](../_campaign-preview/assets/brand/closecut.png):
  los dos PNG RGBA proporcionados por la usuaria para este hito. Son copias
  sin reconstrucción ni modificación, en el árbol excluido de publicación.
  Su uso en el preview no supone autorización nueva de publicación o
  reventa. Las dimensiones están verificadas en la configuración.
- Syne Bold 700 Latin y DM Sans Medium 500 Latin: archivos WOFF2 del
  [CSS oficial de Google Fonts](https://fonts.googleapis.com/css2?family=DM+Sans:wght@500&family=Syne:wght@700&display=swap),
  respectivamente [Syne v24](https://fonts.gstatic.com/s/syne/v24/8vIS7w4qzmVxsWxjBZRjr0FKM_3fvg6jTY8.woff2)
  y [DM Sans v17](https://fonts.gstatic.com/s/dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAkJxRSW32.woff2).
  Licencias SIL OFL 1.1 conservadas junto a las fuentes:
  [Syne](../_campaign-preview/experience/fonts/OFL-syne.txt) y
  [DM Sans](../_campaign-preview/experience/fonts/OFL-dm-sans.txt).
  Canvas solo carga estos archivos locales, no sustituye una fuente que
  falló; reintentar vuelve a solicitarla. Los caracteres ajenos al subset
  Latin, incluidos emojis, dependen de los glifos del sistema operativo.
- No se encontró `Coffee_Credits_Print_Design.zip` en el workspace y no
  se reintentó la lectura de Figma. La fotografía editorial del equipo está
  pendiente y no forma parte del PNG.

## Privacidad, descarga y compartir

«Incluir mi reflexión personal» nace desactivado para cada boleto nuevo.
El control actualiza la vista accesible y la imagen, pero no borra el
borrador original. No se agregan campos de identificación; no compartir
texto que la persona haya escrito si desea mantenerlo privado. No se
publica un enlace ni se transmiten datos: las URLs Blob son locales y se
revocan al sustituir la imagen, editar, reiniciar, borrar o salir.

Solo se renderiza un Canvas a la vez. Los cambios rápidos invalidan el
resultado anterior y conservan únicamente el siguiente trabajo más reciente;
no se habilita descargar o compartir un resultado obsoleto. El Canvas se
libera después de codificar. Los nombres son del tipo
`coffee-and-credits-001-story.png` y no incluyen el título o la reflexión.

Descarga usa un enlace explícito; el aviso confirma que se inició la
descarga, no que se guardó. «Abrir imagen PNG» da una recuperación aparte.
Compartir solo aparece si `navigator.canShare` confirma archivos y se
ejecuta desde el gesto usando un File ya preparado. Si se cancela, se
mantiene el boleto; si no hay soporte o falla, descargar o abrir siguen
disponibles. No se confirma publicación en ninguna app.

## QA móvil pendiente

| Caso | Safari iOS físico | Chrome Android físico |
|---|---|---|
| Render de ambos formatos | Entrar desde cámara, editar título largo con acentos y nota máxima, alternar privacidad y esperar la imagen correcta. | Repetir con teclado virtual y texto ampliado. Confirmar que los glifos del equipo no desborden. |
| Descarga | Descargar Stories y Portrait por separado, localizar el PNG en Archivos y verificar dimensiones. Si falla, probar abrir y guardar manualmente. | Descargar cada formato, localizarlo en Descargas; comprobar «Abrir imagen PNG» aparte. |
| Compartir | Confirmar aparición según `canShare`, abrir la hoja, cancelar y repetir con un archivo sintético a un destino de prueba. | Repetir con el selector de aplicaciones; si no hay soporte, compartir un PNG ya guardado. |
| Privacidad y recuperación | Probar cambio rápido de formato, nota desactivada, volver a editar, borrar, recargar y fallos de fuente. Revisar VoiceOver. | Mismos pasos y revisión con TalkBack, teclado y foco. |

La matriz móvil queda pendiente; la emulación de tamaños no certifica iOS
o Android. M6 es posterior: definir y aprobar búsqueda opcional y medición
agregada, sin bloquear el boleto ni enviar reflexiones.
