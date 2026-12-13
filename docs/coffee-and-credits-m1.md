# Coffee & Credits · Operación de M1

M1 es una base local revisable. No incluye publicación, catálogo, analytics,
formulario interactivo, diseño final ni QR. No introducir material privado de
Samperio’s en este repositorio: excluir archivos de Pages no los oculta en Git.

## Configuración y generación

- [Configuración](../closecut/campaigns/coffee-and-credits.json): partner, campaña,
  ediciones y sucursales. Los EntryPoint se derivan cruzando las ediciones y
  las sucursales autorizadas en la configuración. El manifiesto incluye esas
  referencias, la URL HTTPS prevista y la ruta local de revisión.
- [Contratos](../closecut/campaigns/contracts.mjs): IDs conservados como cadenas,
  referencias al partner, estados, colores, intenciones y destinos HTTPS sin
  credenciales. No convertir `001` en `1`.
- [Salida versionada](../_campaign-preview/generated/routes.json): 3 documentos
  editoriales/de experiencia y 12 físicos. Son HTML inicial sin JavaScript.
  Las rutas previstas son compatibles con el patrón directorio/`index.html`
  del sitio; todavía no existen en el árbol público ni en el sitemap.

Desde la raíz, con Node 20 o posterior:

```sh
node scripts/generate-closecut-campaigns.mjs
node scripts/generate-closecut-campaigns.mjs --check
node --test scripts/generate-closecut-campaigns.test.mjs
node scripts/audit-site.mjs
python3 -m http.server 8765 --bind 127.0.0.1
```

Abrir [el manifiesto local](http://127.0.0.1:8765/_campaign-preview/generated/routes.json)
y seguir los valores de `previewPath`. El modo `--check` no escribe; compara
contenido esperado, salidas faltantes y archivos huérfanos. Si cambia un slug y
queda un archivo huérfano, revisar y retirar ese archivo de preview antes de
regenerar. No editar manualmente la salida.

## Estados, permanencia y futuros partners

- **draft**: datos preliminares y revisión local; no indexar ni enlazar desde
  producción. **live**: estado de campaña aprobada; requiere ubicaciones
  verificadas. **archived**: conservar las URLs impresas con contenido histórico
  y sin promesas del piloto activo. M1 reconoce los tres estados, pero su
  generador es **solo de preview para todos ellos**. No hay modo de publicar.
- La salida vive en `_campaign-preview` y [Jekyll](../_config.yml) excluye tanto
  ese árbol como las fuentes de campaña. Si Pages cambia a publicación directa
  de artefactos, su empaquetador deberá preservar ambas exclusiones; no copiar
  la raíz indiscriminadamente. `noindex` no es un control de acceso.
- Añadir un JSON de campaña en el mismo directorio y usar un ID/slug estable;
  si reutiliza partner y locale, mantener el mismo ID, nombre y slug del
  perfil. Los recuentos de Coffee & Credits están en su prueba, no en el motor.
  El producto cartesiano se aplica a las sucursales incluidas en cada campaña;
  no agregar sucursales ajenas o no autorizadas a esa lista.
- Confirmar IDs impresos con el propietario. Tras imprimir, no reutilizar ni
  retirar destinos; congelar manifiesto y validar los doce HTTPS 200 antes de
  generar futuros QR. Los IDs físicos no son nombres comerciales.
- El flujo futuro mantiene reflexiones en el dispositivo, sin URL pública,
  persistencia no consentida ni envío a terceros. La búsqueda y la medición
  tendrán fronteras separadas, decisiones pendientes y nunca bloquearán el
  boleto. Véanse los ADR de [catálogo](coffee-and-credits-adr-catalog.md) y
  [medición](coffee-and-credits-adr-measurement.md).

## Spike aislado

Resultado M1: Chrome de escritorio en modo headless verificó las fuentes reales,
el ajuste medido del texto y un Blob PNG de 1080 × 1920 (338 462 bytes);
descargó el archivo, decodificó el Blob del enlace alternativo y confirmó
que la URL anterior dejó de funcionar al regenerar. No se comprobó el
diálogo de guardado ni dispositivos móviles. Safari WebDriver devolvió
`Could not create a session: You must enable 'Allow remote automation' in the Developer section of Safari Settings to control Safari via WebDriver.`
Tras habilitar esa opción, el único reintento agotó el plazo de 10 segundos
en `POST /session` (`TimeoutError: timed out`), antes de cargar el prototipo.
Safari queda sin validar.
El navegador integrado no inició: `node_repl kernel exited unexpectedly`,
`OpenSSL configuration error: ... BIO_new_file:Operation not permitted ... fopen(/System/Library/OpenSSL//openssl.cnf, rb)`.
Se usó Chrome de escritorio como alternativa, con perfil temporal.

Abrir [la prueba local](http://127.0.0.1:8765/_campaign-preview/spike/) en Safari
y Chrome con red para las fuentes que ya usa el sitio. Solo usa texto sintético:

1. Esperar mensaje de fuentes cargadas y PNG 1080 × 1920. Confirmar en red que
   se descargaron las fuentes; repetir sin red para comprobar el error visible,
   sin entregar como correcto un PNG renderizado con fuente de fallback.
2. Revisar que se vean acentos/signos y que la palabra larga salte de línea.
3. Descargar y abrir el archivo; verificar dimensiones y comparación con el
   lienzo. Probar también **Abrir PNG para guardarlo manualmente**.
4. Regenerar, cambiar de página y volver: el enlace anterior no se reutiliza.
   El código revoca la URL anterior al regenerar y al salir; al volver desde
   la caché de navegación crea un Blob nuevo. Verificar el enlace nuevo.
5. Repetir en Safari de un iPhone y Chrome de un Android reales antes de
   declarar compatibilidad móvil. El spike no usa Web Share ni cubre Portrait.
