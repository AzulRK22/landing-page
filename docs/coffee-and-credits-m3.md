# Coffee & Credits · M3

La landing se genera con `campaign.landing`, las ediciones, la paleta y
el partner existentes. No necesita JavaScript. El destino final previsto
es `/closecut/es/coffee-and-credits/`; todavía no está publicado.

Desde la raíz:

```sh
node scripts/generate-closecut-campaigns.mjs --check
python3 -m http.server 8765 --bind 127.0.0.1
```

[Abrir la landing local](http://127.0.0.1:8765/_campaign-preview/generated/closecut/es/coffee-and-credits/).
Los enlaces de edición abren la pregunta correspondiente dentro de la vista
editorial M1. No asignan una sucursal al canal editorial. Las doce entradas
físicas y el manifiesto conservan sus rutas; no hay nuevos QR ni generador.
El perfil M2 permanece igual. No activar TMDB ni medición durante M3.

## Propuesta posterior para la homepage oficial

- **Ubicación:** una franja editorial después de Guías y antes del cierre o
  bloque de privacidad, sin mover el hero ni competir con el CTA a App Store.
- **Copy ES-MX:** «Un café. Una película. Un recuerdo.» Apoyo: «Seis preguntas
  para recordar películas, en colaboración con Samperio’s Coffee Shops».
  CTA: **Explora Coffee & Credits**.
- **Tratamiento:** crema, espresso, un recorte tipográfico ligero de boleto
  y un solo CTA. No usar carrusel, animación al entrar ni publicidad entre
  funciones del producto.
- **Idiomas:** lanzamiento inicial solo en ES-MX. Si se aprueban teasers EN y
  PT-BR antes de traducir la landing, señalar explícitamente que la experiencia
  abre en español. No crear traducciones, redirecciones ni hreflang ficticios.
- **Carga:** preferir tipografía y estilos ya existentes. Si se aprueba una
  miniatura, reservar dimensiones y usar WebP/AVIF optimizado y carga diferida
  bajo el primer viewport. No importar el CSS completo de la campaña,
  scripts, nuevas fuentes o imágenes de boletos en la homepage por defecto.
- **Gate:** solo enlazar al publicar la landing aprobada y comprobar que
  responde 200; revisar después navegación y rendimiento en los tres idiomas.

## Pendientes para M4 y publicación

Implementar después la entrada accesible de selección y el flujo sin cuenta,
con captura manual, reflexión local y recuperación de errores. El generador
final, consentimiento/medición, catálogo con autorización, QA en dispositivos,
wordmarks y fotos aprobados, arte definitivo de imprenta y preview social
permanecen pendientes. No cambiar los IDs físicos ni agregar rutas públicas
en este hito. La página conserva noindex y exclusión de Pages.
