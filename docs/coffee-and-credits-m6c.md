# Coffee & Credits · M6C: homepage y preparación de staging

**Estado:** integración en preview, campaña en draft. No se autorizó
staging remoto, publicación, QR, TMDB live ni métricas live.

## Homepage y visibilidad

[Preview ES-MX](http://127.0.0.1:8765/_campaign-preview/generated/homepage/es/).
El generador usa el HTML real de CloseCut ES-MX y añade la sección después
de Guías, antes de Privacidad. Solo el preview cambia robots a
`noindex, nofollow` y enlaza al CSS acotado de la sección. Hero, CTAs
existentes y navegación se preservan. La sección usa el mismo Partner,
Campaign, edición, paleta y wordmarks de los hitos anteriores; no carga
código de servicios. Los modelos alimentan también la landing y el perfil.

| Estado | Regla editorial |
|---|---|
| draft | Se muestra solo en preview con aviso. El renderer público lo omite incluso si está en la configuración. |
| live | Elegible para destacar en la homepage de su locale; la elegibilidad no autoriza publicar. |
| archived | Solo se incluye cuando se pide explícitamente, rotulado como archivo; las futuras rutas impresas conservarán su destino. |

Hay **15 páginas de campaña** y **1 preview de homepage**. El manifiesto
las distingue: `homepagePreview` no es una nueva ruta comercial. La
homepage pública y el sitemap no cambian.

**Idiomas:** ES-MX primero. EN y PT-BR conservan navegación y contenido
actuales. Más adelante, un CTA traducido puede indicar «en español» /
«em espanhol» y apuntar con `hreflang="es-MX"`. No fabricar URLs,
traducciones completas ni equivalentes hreflang para una campaña no traducida.

## Metadata y assets

Título propuesto: **Coffee & Credits — Samperio’s × CloseCut**.
Descripción: **Un café. Una película. Un recuerdo. Seis preguntas para
recordar historias, en colaboración con Samperio’s Coffee Shops.**
Canonical previsto: `https://www.azulrk.com/closecut/es/coffee-and-credits/`.
El preview genera Open Graph y etiquetas de tarjeta con `es_MX`, URL
canónica y el texto propuesto. No declara una imagen que no existe ni
permite que un boleto personalizado entre al sitemap.

**Composición social propuesta, 1200 × 630:** fondo crema, encabezado de
Coffee & Credits y tagline en espresso a la izquierda, tres boletos
pastel del sistema M3 a la derecha. Firma de ambas marcas en la franja
inferior, con margen exterior y contraste para recortes de plataformas.
Sin posters, QR ni contenido real de usuarios. Al aprobar la imagen,
configurar su ruta local autorizada, dimensiones y alt, y habilitar la
tarjeta grande. El generador rechaza referencias a un archivo ausente.

| Asset | Situación para el lanzamiento |
|---|---|
| Fotografías autorizadas de Samperio’s | Pendientes. No se sustituyeron con imágenes de otra cafetería. |
| Wordmark de Samperio’s y CloseCut Movie Journal | Los PNG entregados en M5 se usan sin recrearlos en el preview. Confirmar aprobación y rutas de publicación de ambas marcas. |
| Arte físico definitivo | Pendiente de validación; los boletos tipográficos no son artes para imprenta. |
| Imagen Open Graph | Pendiente de arte aprobado y validación de recortes, peso y alt. |
| Fotografía editorial del equipo | Pendiente de entrega y autorización. |
| Asset de atribución TMDB | Solo si se aprueba licenciamiento y búsqueda live; no se solicitó ni se descargó para la campaña. |

## Revisión de staging: evidencia y límites

| Servicio | Implementado y probado localmente | Gate en Cloudflare antes de activar |
|---|---|---|
| Movie Search | Contrato POST, input y DTO, CORS exacto, manejo de 401/403, 429, 5xx, timeout, tamaño y redirecciones, upstream falso, cliente manual/mock, configuración fail-closed, código de límite regional y reserva diaria en Durable Object. No se encontró token en configuración versionada ni salida generada. | Confirmar licencia y atribución, configurar acceso y secreto independiente solo por canal aprobado, habilitar Worker de staging inicialmente disabled/mock, validar origen HTTPS real, timeout y headers, trazas sin consulta o bearer, cuota y concurrencia global/por región, y fallback físico. No ejecutar llamadas reales sin autorización explícita. |
| Campaign Metrics | Contrato y dimensiones verificadas, SQLite aplica ambas migraciones, incrementos atómicos y cuota con doble de D1, UTC/retención, importación y exportación agregadas, flags y simulación independiente. No se expone reporte o endpoint de lectura. | Aprobar aviso, mecanismo de permiso, caducidad, roles y acceso a agregados. Validar D1 y bindings por entorno, IP transitoria/Logpush/observabilidad, cuotas y coste de lecturas, abandono de navegación, rollback y purga tras restauraciones. No activar medición real mientras queden estos gates. |

Detalles operativos y precios: [M6A](coffee-and-credits-m6a.md) y
[M6B](coffee-and-credits-m6b.md). Verificar también capturas y descargas
en Safari iOS y Chrome Android físicos; Chrome desktop no los certifica.

| Búsqueda | Métricas | Comportamiento y rollback independiente |
|---|---|---|
| disabled | disabled | **Configuración base para una publicación futura; sigue en draft.** Manual y boleto completos; sin requests de servicios. |
| live | disabled | Catálogo opcional, con fallback manual; apagar cliente/Worker de búsqueda y retirar solo su host de CSP. |
| disabled | live | Manual completa; medir solo tras permiso aprobado y sin bloquear. Apagar cliente/Worker de métricas y retirar solo su host de CSP; conservar la purga. |
| live | live | Dos hosts y bindings independientes. El fallo o apagado de uno no deshabilita el otro ni afecta la creación de boletos. |

Los modos live no se seleccionan por URL. Mock queda en loopback. La
matriz se probó a nivel de resolución de flags, no conectando a Workers
vivos. El build actual no contiene endpoints live. Validar las cuatro
combinaciones en staging antes de permitir la última.

## Artifact safety: Pages

La API pública documenta el [run de Pages para bf202d0](https://github.com/AzulRK22/landing-page/actions/runs/49038549588):
workflow dinámico, entorno `github-pages`, paso **Build with Jekyll** en
`ghcr.io/actions/jekyll-build-pages:v1.0.13`. Esa versión usa
[github-pages 232](https://raw.githubusercontent.com/actions/jekyll-build-pages/v1.0.13/Gemfile).
La única Actions del checkout es la del snapshot de idiomas; la consulta
no autenticada de Settings/Pages devuelve 404, así que no se certificó
el ajuste privado del origen de publicación. La evidencia del run
sí confirma el motor efectivo del build observado.

[`_config.yml`](../_config.yml) excluye carpetas de preview e
infraestructura, migraciones, herramientas y documentación de campaña,
fixtures, archivos de secretos/configuraciones locales e insumos admin
privados. Con el resultado **desempaquetado** de un build, ejecutar:

```sh
node scripts/check-pages-artifact.mjs RUTA_DEL_ARTEFACTO
```

El verificador falla ante rutas no publicables, enlaces simbólicos o
marcadores privados y exige las tres homepages y el sitemap intactos.
El gate de M6C es para **draft**: rechaza las rutas públicas de campaña.
Una publicación futura necesitará una allowlist explícita para las rutas
aprobadas, sin relajar las exclusiones de código, datos ni secretos.
Es una defensa adicional: no sustituye el control de acceso, la revisión
de secretos ni la inspección del artefacto Actions exacto del candidato.
Un servidor de archivos HTTP de preview no valida exclusiones de Jekyll.

**Resultado M6C:** se ejecutó `github-pages build --source … --destination …`
en temporal con `github-pages` 232 y Jekyll 3.10.0, la misma versión del
motor observada en el workflow. El verificador pasó sobre la salida real:
no se empaquetaron previews, Workers, migraciones, configuración privada,
fixtures ni herramientas administrativas; las tres homepages públicas
y el sitemap coinciden byte por byte. El entorno local no es idéntico al
contenedor Linux de Actions y no se usó un token GitHub; el plugin de
metadata emitió su aviso normal por ausencia de autenticación. Todavía
debe verificarse el artefacto Actions del candidato aprobado antes de
publicar. El build local no se desplegó.

Como comprobación adicional, el auditor general de fuentes se ejecutó
también sobre las salidas Jekyll de HEAD y de M6C. Ambos artefactos dieron
las mismas **660 observaciones**, sin altas ni bajas: Jekyll convierte
Markdown existente (principalmente Library y operaciones) en páginas
que no cumplen la convención de metadata que el auditor exige al HTML
fuente. No es una regresión de M6C ni un resultado aprobado del auditor
general sobre artefactos. El auditor sobre fuentes y el gate específico
de aislamiento sí pasaron. Revisar esa diferencia en el control de M7.

## Git y plan de sincronización

Preflight: `HEAD 9d851f4`, `origin/main bf202d0` (0 commits locales por
delante y 1 por detrás). La API remota de solo lectura devolvió el mismo
SHA completo. El commit remoto solo cambia el snapshot de aprendizaje:
no se solapa con los archivos de campaña ni con el único cambio
versionado local, las reglas de ignore. No se alteraron referencias,
rama ni historial.

Con aprobación posterior: guardar un respaldo del diff y de archivos
nuevos **revisados**, sin bases de datos locales, secretos, cachés ni
exports. Materializar una rama local de trabajo o un worktree separado
desde el remoto recién verificado; aplicar allí solo esos cambios,
comparar el diff y volver a ejecutar pruebas y gate de Pages. No hay
necesidad de modificar el checkout activo para evaluar la integración.
Si se requiere actualizar `main`, hacerlo en una etapa aprobada tras
asegurar que el trabajo queda preservado y que la actualización es
fast-forward. Evitar operaciones destructivas y no dar permisos de
publicación por supuestos.

## Checklist de lanzamiento y próximo hito

**Publicación base (manual, sin servicios):**

- [ ] Aprobación comercial de Samperio’s: copy, logos, fotos, identidad y
  datos verificados de ambas sucursales.
- [ ] Validar rutas permanentes, estados editoriales, landing, perfil y
  política pública. Publicar homepage, metadata social y sitemap solo con
  el destino canónico aprobado y comprobado.
- [ ] Arte físico aprobado, contrastes y respaldo de URL; probar la
  microexperiencia en iOS/Android físicos, accesibilidad, descarga y
  compartir antes de generar QR finales.
- [ ] Revisar artefacto exacto de Pages, rollback y responsables de
  publicación. Mantener ambos servicios apagados si no están aprobados.

**Servicios opcionales (gates adicionales, no bloquean el boleto manual):**

- [ ] TMDB: autorización de uso, atribución y credencial separada,
  límites/timeout y staging aprobados.
- [ ] Métricas: aviso y permiso, retención, acceso de operadores,
  presupuesto y pruebas de recolección/purga.
- [ ] Cloudflare: cuenta y despliegues independientes, CORS, bindings,
  atención a abusos, revisión de logs y pruebas de rollback.

**M7 recomendado, no iniciado:** revisión de QA en dispositivos físicos,
cierre de aprobaciones editoriales y de sucursales, y checklist de build
del candidato. Preparar staging remoto solo con aprobación; no asumir
servicios live ni QR como requisito del build manual.
