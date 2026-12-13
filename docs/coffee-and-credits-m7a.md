# Coffee & Credits — RC1 local · M7A

Candidato para QA, no para producción. La campaña sigue en **draft**; TMDB, métricas y GA4 siguen deshabilitados. El manifiesto conserva las doce rutas físicas previstas y las rutas editoriales; no se publican ni se imprimen QR. El material de marca y las fotografías requieren aprobación antes de producción.

## Base Git y respaldo

La rama local feature/coffee-and-credits parte de bf202d0649b76c5d7758510ba016ae3ebb55655f, confirmado por lectura de GitHub. El único commit entre esa base y la versión original 9d851f4 cambia tres líneas por otras tres en el snapshot de aprendizaje de idiomas. RC1 no modifica ese archivo ni las páginas públicas. No se actualizó main.

La carpeta hermana coffee-and-credits-m7a contiene el worktree, qa, verification y un directorio backup de acceso local. El respaldo M1-M6C-overlay.tar.gz contiene 76 archivos de trabajo, incluidos dos PNG de marca y dos fuentes WOFF2. El manifiesto adjunto lista las rutas y SHA-256 del archivo y de cada entrada. La recuperación se comprobó extrayendo en un directorio vacío y cotejando todos los hashes. Para reproducirla, verifica primero el SHA-256 del tar con shasum -a 256, revisa las rutas con tar -tzf y extrae con tar -xzf en un directorio vacío; para reconstruir una rama, usa la base indicada en el manifiesto en un worktree nuevo. No extraigas sobre el workspace original. No se copiaron secretos, SQLite local, exports de operación ni temporales.

## Validación y seguridad

- Generación y comprobación de paridad, auditoría de fuentes y enlaces locales, sintaxis JS y XML: correctas. 51 pruebas aprobadas. Fuentes: 40 documentos independientes, incluidos 15 previews de campaña y uno de homepage; 22 canónicas públicas y 22 URLs en sitemap.
- Build local de Pages con github-pages 232 / Jekyll 3.10.0 y [verificador del artefacto](../scripts/check-pages-artifact.mjs): los tres homepages y sitemap permanecen intactos; no salen previews, configuración de campaña, Workers, fixtures, migraciones, utilidades administrativas ni archivos privados. El índice visual vive fuera del worktree.
- Revisados: configuración de Workers de ejemplo sin valores reales; reglas de Git para .env, .dev.vars, configuración local y datos del operador; esquema y límites de búsqueda y métricas; rutas y destinos; CSP de previews instrumentados (connect-src bloqueado); borradores/reflexión en memoria y reflexión en PNG solo por decisión explícita; gestión de Blob y descarga; tipografías locales de campaña y dependencias existentes del marketing, incluido Google Fonts. El navegador no llamó a catálogo ni a analítica durante el flujo sintético.
- La exclusión de Pages no hace confidenciales los archivos de Git: código, SQL, plantillas y documentación podrían ser visibles tras un futuro push. Las credenciales, bases y exports reales quedan fuera del árbol a versionar. Las directivas noindex tampoco son control de acceso.

## Comparación del auditor compilado

660 observaciones, idénticas línea por línea contra la base remota con el mismo entorno y revisión de compilación; 0 nuevas:

| Hallazgo | Cantidad | Severidad y efecto |
|---|---:|---|
| Robots ausente | 132 | Media: estos documentos generados pueden indexarse si son accesibles. No es una fuga introducida por RC1. |
| Canónica generada fuera del sitemap (host de contexto Pages del build local) | 132 | Media para descubrimiento e indexación. No prueba que producción use ese host ni que una canónica exponga información privada. |
| CSS del tema y favicon no resueltos bajo el prefijo local de Pages | 264 (132 + 132) | Media para presentación del CSS y baja para el favicon. No son 264 enlaces de navegación rotos; el prefijo de producción requiere comprobación aparte. |
| Más de un H1 | 132 | Baja a media de semántica/accesibilidad; no es una exposición. |

El compilado incluye documentación heredada de biblioteca y operaciones; su accesibilidad e indexación son un riesgo editorial real si esos documentos no se pretendían públicos. Son parte del artefacto base y no se observó contenido privado de campaña nuevo. Revisar su política de publicación en una tarea separada, sin modificar la biblioteca en M7A.

## QA móvil

El índice de revisión en Mac es http://127.0.0.1:8777/. Solo sirve el espejo qa: previews, recursos mínimos del sitio y evidencia sintética; no incluye el repositorio, respaldos, servicios ni datos del operador. La navegación al resto del sitio no es una réplica completa. El catálogo simulado interactivo está limitado a loopback; en LAN usa la captura de error y prueba la captura manual.

1. Conecta iPhone/Android y Mac a la misma red Wi-Fi de confianza. En Ajustes del Sistema → Red → Wi-Fi → Detalles → TCP/IP identifica la IP privada del Mac.
2. Desde Terminal, ejecuta el comando siguiente sustituyendo IP_DEL_MAC por la IP. Autoriza acceso entrante si macOS lo solicita y solo para esa prueba; no uses una red pública, túnel ni reenvío de puertos.

   ~~~sh
   python3 -m http.server 8765 --bind IP_DEL_MAC --directory "$HOME/Documents/GitHub/coffee-and-credits-m7a/qa"
   ~~~

3. Abre http://IP_DEL_MAC:8765/ en el teléfono. En cada dispositivo verifica inicio, ida y vuelta entre pasos, reflow, entrada manual, con/sin reflexión, descarga y apertura de Stories y Portrait. Comprueba navegación con el lector de pantalla cuando esté disponible.
4. Registra fecha, modelo/dispositivo, versión de SO y navegador, ruta y edición, pasos, esperado/observado y captura con datos sintéticos. No incluyas reflexiones reales. Detén el servidor con Ctrl+C.
5. HTTP por LAN normalmente no es un contexto seguro: valida descarga/apertura, pero deja Web Share de archivos pendiente. Usa después un staging HTTPS protegido y separado solo si se autoriza. Chrome de escritorio no sustituye Safari en iPhone ni Chrome en Android.

## Matriz de lanzamiento

| Grupo | Control | Estado |
|---|---|---|
| A · Base | Generador, aislamiento draft, páginas públicas intactas y flags deshabilitados | Passed |
| A · Base | Experiencia manual, fallback y doce PNG en Chrome macOS | Passed |
| A · Base | QA iPhone y Android; evidencias de descarga y compartir en HTTPS | Pending |
| A · Base | Autorización general de Samperio’s y delegación creativa, técnica y de producto, confirmadas por la responsable de CloseCut | Passed |
| A · Base | Revisión creativa por CloseCut; derechos de uso de recursos, datos objetivos, ubicaciones, links y metadatos finales | Pending |
| A · Base | Autorización para publicar y revisión de cambios de estado y canónicas | Pending |
| A · Base | Activar GA4, TMDB o métricas para poder lanzar manualmente | Not applicable |
| B · TMDB | Contrato, mock y fallback; cierre por falta de autorización/secretos/controles | Passed |
| B · TMDB | Licencia y atribución; aprobación explícita, secreto, límites/cuotas y staging protegido | Pending |
| C · Métricas | Esquema, privacidad, agregación y exclusión de Pages comprobados localmente | Passed |
| C · Métricas | Aviso/consentimiento según corresponda, accesos, retención, D1/cuotas y staging | Pending |
| D · Físico | Seis ediciones, dos IDs provisionales y doce destinos únicos en preview | Passed |
| D · Físico | Validar sucursales, aprobar artes, escanear pruebas impresas y verificar destinos finales | Pending |
| A–D | Controles RC1 que deban marcarse Failed | Not applicable |

M7B sugerido, no iniciado: QA móvil con evidencia y revisión creativa por CloseCut y verificación de ubicaciones, luego decisión explícita de publicación de base. TMDB y métricas conservan sus gates independientes y el trabajo físico sigue bloqueado hasta que se aprueben destinos y artes.
