# ADR M1 · Catálogo de películas

**Estado:** propuesta para aprobación; sin implementación.

| Alternativa | Beneficio | Coste y riesgos |
|---|---|---|
| Captura manual | Funciona sin servicios ni credenciales; mantiene el título en el dispositivo. | Sin coste de proveedor. Menos ayuda para variantes de título y año. Es el fallback obligatorio, no la única opción evaluada. |
| Reutilizar infraestructura autorizada | Menos operación si ya existe un endpoint público acotado, independiente de auth nativa, con permisos y cuotas adecuados. | La web no contiene ese endpoint. La política describe TMDB/Firebase en el producto nativo, lo que no acredita acceso para esta campaña. Verificar propietario, contrato, audiencia, cuotas, logs y aislamiento antes de reutilizar. |
| Proxy serverless independiente | La web estática no cambia; permite search de título/año, custodia del secreto y degradación controlada. | Otra operación y coste: una función por búsqueda enviada, cuotas, 429 y supervisión. Ejemplo: [Workers](https://developers.cloudflare.com/workers/platform/pricing/) ofrece nivel gratuito limitado y plan de pago por uso; cotizar aparte el uso de TMDB. No requiere base de datos de campaña. |

**Decisión recomendada:** comprobar primero si existe un proxy autorizado y
adecuado. Si no, evaluar una sola función en una cuenta con responsable,
presupuesto y apagado independiente; si falta autorización comercial, publicar
el flujo manual sin catálogo. No incrustar claves de TMDB en HTML/JS ni usar una
clave de la app por conveniencia.

Solicitar a TMDB confirmación del alcance de este piloto promocional; su
[FAQ](https://developer.themoviedb.org/docs/faq) distingue usos comerciales y
no comerciales y detalla atribución. La atribución de la app no acredita la de
esta experiencia. Mostrar la atribución aplicable en Créditos cuando se habilite
el catálogo. Empezar sin pósters; si se añaden, revisar sus condiciones y uso
por separado. Respetar [429 de TMDB](https://developer.themoviedb.org/docs/rate-limiting),
no tomar sus límites observados como cuota garantizada.

**Contrato operativo propuesto:** POST con título y locale permitidos; longitud,
debounce ~300 ms y cancelación en cliente; timeout, límites por origen de
tráfico con retención mínima, presupuesto duro y apagado en servidor. CORS
restringido no sustituye rate limiting. Un rate limiter regional aproximado no
es un límite global de coste. Secretos del proveedor del lado servidor, sin
reenvío de IP del visitante ni de reflexión a TMDB. Sin registrar cuerpo,
consultas, referrers o URL original; si hay caché, solo conforme a licencia,
retención breve y sin registrar consultas ni persistirlas por defecto.
Resultado mínimo título/año; error, cuota, red lenta y ninguna coincidencia
llevan a captura manual sin perder el borrador.

**Gate:** aprobación de uso/licencia, verificación de propietario y rotación del
secreto, ensayo con datos sintéticos y límites, auditoría real de logs, y
confirmación de que error o apagado no impiden el boleto.
