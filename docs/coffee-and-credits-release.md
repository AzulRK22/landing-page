# Coffee & Credits · Candidato de marketing

El repositorio sigue en draft. El candidato es una superposición determinista sobre un build equivalente a GitHub Pages; la proyección publicable no escribe cambios a la fuente. No subir el directorio que contiene la revisión o el manifiesto: el artefacto publicable es únicamente site.

## Publicación (solo tras autorización expresa)

1. Aprobar textos y recursos finales y completar QA iPhone/Android. Confirmar el canal de publicación y proteger el artefacto anterior.
2. Compilar la base desde la revisión autorizada con la misma versión de github-pages/Jekyll que usa Pages. Generar la superposición con `node scripts/coffee-and-credits-release.mjs BASE_PAGES_ARTIFACT NUEVO_DIRECTORIO`. El script exige una base sin campaña pública y un directorio de salida externo y nuevo.
3. Publicar únicamente site mediante un flujo autorizado de GitHub Pages que admita el artefacto completo (el build de rama convencional no ejecuta esta superposición). No cambiar el método de publicación sin autorización. Verificar homepage ES, ambos editoriales indexables, sitemap y rutas noindex. Solo después de validar destinos autorizar imprimir/generar QR.
4. Para deshacer el primer lanzamiento, redeplegar el artefacto anterior antes de que circulen QR. Si ya hay QR impresos o distribuidos, no volver a una versión que haga 404: preservar las doce URLs y servir la última versión manual estable, o páginas de cierre con enlaces a CloseCut y Samperio’s. Mantener todos los identificadores y el formato de URL. Registrar el SHA/artefacto y los resultados de la verificación.

Desde el directorio externo del candidato, comprobar los doce destinos tras el despliegue (no ejecutado durante preparación):

~~~sh
set -e
node -e 'for (const { url } of require("./qr-manifest.json").destinations) console.log(url)' |
while IFS= read -r url; do
  file=$(mktemp)
  code=$(curl --silent --show-error --max-time 15 --output "$file" --write-out '%{http_code}' "$url")
  if [ "$code" != 200 ] || ! grep -Fq "href=\"$url\"" "$file" ||
    ! grep -Fq 'content="noindex, nofollow"' "$file"; then
    rm -f "$file"
    printf 'Fallo: %s (%s)\n' "$url" "$code" >&2
    exit 1
  fi
  rm -f "$file"
  printf 'OK %s\n' "$url"
done
~~~

## Servicios independientes

El lanzamiento manual no depende de TMDB, métricas ni GA4. Para una futura activación, seguir el [preflight](./coffee-and-credits-m7d1.md); revisar configuración cliente y CSP y volver a compilar en los mismos paths, sin añadir parámetros a las rutas impresas. Mantener captura manual y apagados independientes.

## QA manual pendiente

| Dispositivo real | Prueba | Criterio |
|---|---|---|
| iPhone / Safari y Android / Chrome | Homepage → landing → selector → boleto; entrada directa por sucursal; regreso a ambas marcas | No hay rutas sin salida, texto cortado ni scroll horizontal; enfoque y lectura adecuados en VoiceOver/TalkBack. |
| Ambos | Stories y Portrait, con y sin reflexión; volver, editar y reiniciar | Tamaños 1080×1920 y 1080×1350; la reflexión no se exporta sin selección explícita. La descarga/abrir PNG sigue disponible. |
| Ambos, HTTPS protegido | Compartir archivo y cancelar el menú nativo | PNG válido o fallback; cancelar no pierde el boleto. El staging requiere autorización separada. |
| Ambos | Informar evidencia | Dispositivo, SO, navegador, ruta/edición, esperado/observado y captura sintética. No usar reflexiones reales. |

Se omiten historia, imágenes no autorizadas y horarios no confirmados. La autorización de la colaboración ya está registrada; no es necesario reaprobar cada iteración con el propietario.

## Perfil editorial definitivo · revisión del 13 de diciembre de 2026

- [Acrópolis, 9 de diciembre de 2025](https://revistaacropolis.com/index.php/samperios-coffee-shop-abre-nueva-barra-en-pachuca/empresarial/): segunda barra en Madero y procedencias documentadas de Veracruz, Chiapas y Nayarit. No se presentan como proveedores vigentes ni se usa la referencia comercial a Emiratos.
- [Pachuca VIVE, 31 de enero de 2024](https://www.pachucavive.com/un-viaje-de-sabor-lanzan-nueva-edicion-del-pasaporte-del-cafe-en-pachuca/): Samperio’s figura entre los participantes de la segunda edición del Pasaporte del Café Hidalgo. No se afirma disponibilidad actual.
- Foto principal: JPG del equipo facilitado por la responsable de CloseCut para este perfil; tres derivados WebP de 360, 540 y 768 px, sin crop ni EXIF. Las capturas del feed son referencia, no assets. Sin autorizaciones individuales para fotografías secundarias, se omitieron galería y material del feed. Se mantienen solo las direcciones indicadas para publicación, sin horarios.
- La responsable aprobó la experiencia base; no reportó en este brief una matriz identificable de navegador, dispositivo y casos ejecutados. No registrar aprobación específica de Safari iPhone, Chrome Android ni Web Share.

Tras aceptación expresa: reconfirmar la configuración de publicación y el HEAD remoto. Si Pages sigue publicando desde rama, preparar un commit de materialización con **solo** el delta del artefacto sobre el árbol de fuentes (homepage ES-MX, sitemap, quince documentos y assets promocionados); no copiar el HTML heredado compilado ni cambiar el mecanismo existente. Recompilar ese árbol con Jekyll y comparar sus páginas/recursos con el candidato antes de integrar. Si el mecanismo se cambió, verificar la configuración efectiva antes de actuar. Esta preparación no autoriza un push, despliegue ni generación de QR.
