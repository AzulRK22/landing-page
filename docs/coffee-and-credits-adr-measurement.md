# ADR M1 · Medición del piloto

**Estado:** propuesta para aprobación. No se añade etiqueta, recolector,
almacenamiento ni configuración remota; no se reactiva GA4.

| Alternativa | Coste y operación | Privacidad, retención y abuso | Cobertura |
|---|---|---|---|
| Recuento manual por sucursal | Sin proveedor; operación diaria del partner. | Solo entregas agregadas y feedback voluntario; acceso restringido y fecha de borrado acordada. Imprecisión, doble conteo y errores de captura; conciliar por jornada. | Entregas por edición/sucursal si el staff las distingue. No mide uso digital, descargas o clics. |
| SaaS de analytics acotado (p. ej. Plausible) | Suscripción; confirmar plan de eventos y propiedades, límites y exportación. Poco mantenimiento. | Proveedor externo; auditar datos reales, retención/borrado, IP, región, bots, acceso y contrato. Su [política](https://plausible.io/data-policy) describe el cálculo diario de visitantes con señales derivadas, por lo que no es la opción predeterminada para este piloto que busca evitar huellas. | Eventos y dimensiones si el plan los admite. La configuración por defecto puede recoger páginas o URL: no usar sin pruebas de payload. |
| Recolector mínimo + contadores agregados | Una función y almacenamiento de métricas, no un CMS ni base para campañas. Por ejemplo, [Workers](https://developers.cloudflare.com/workers/platform/pricing/) y [D1](https://developers.cloudflare.com/d1/platform/pricing/) costean solicitudes, filas y almacenamiento según nivel; el gratuito tiene topes y puede dejar de medir. Requiere responsable, cuotas y exportación protegida. | Sin registro de eventos crudos ni IDs persistentes; solo contadores diarios por combinaciones permitidas. Revisar logs del proveedor, aplicar límites y revisar anomalías; riesgo residual de eventos falsos/repetidos. | Vistas, inicios, selección, creación, descarga iniciada, intento de compartir y clics por edición/sucursal/canal cuando corresponda. No identifica personas ni mide instalaciones o visitas a una tienda. |

**Recomendación:** recolector mínimo agregado, con recuento manual complementario.
Antes de aprobar hosting, estimar `intentos × eventos por intento` más
reintentos/tráfico automatizado y comparar con cuota; el coste de operación
probablemente domina a la infraestructura en este volumen aún desconocido.
Enviar solo eventos permitidos, IDs de campaña/edición/sucursal válidos,
canal y formato en exportación. Usar política/aviso y consentimiento según
evaluación previa; hacer la instrumentación no bloqueante. No enviar título,
reflexión, URL/referrer crudos, nombres ni trazas del formulario. Contar
intentos, no visitantes ni sesiones deducidas. Separar medidas de las dos marcas:

- **CloseCut:** aperturas físicas/editoriales, inicios, creaciones, descargas
  iniciadas, intentos de compartir y clics de App Store. Instalaciones y
  activaciones provienen, si se autorizan, de métricas aparte.
- **Samperio’s:** clics de perfil, Instagram e indicaciones por destino;
  distinguir sucursal de procedencia del impreso de sucursal de destino.
  Complementar con boletos entregados; clic a mapas no equivale a visita.

**Operación y aceptación:** validación estricta de tipo/tamaño/payload, día
asignado en el servidor, incremento atómico, límites por tipo de evento y
cuota global con apagado, sin reintentos que inflen silenciosamente los conteos.
El [límite regional de Workers](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
es aproximado y no sustituye la cuota global. No conservar datos del mecanismo
de limitación más de lo necesario; revisar y desactivar logs de acceso que
incluyan datos no permitidos. Proponer 90 días tras el piloto para contadores
diarios; después conservar solo totales acordados y suprimir celdas pequeñas al
compartir. Exportación con acceso restringido para ambas marcas. Validar la
política, invariantes de privacidad, abuso y apagado con tráfico sintético antes
de habilitar. No presentar atribución causal de ventas ni tasas de visitantes
únicos donde solo hay recuentos.
