# Coffee & Credits · M2

El Partner Profile se genera dentro del mismo preview determinista de M1.
Para revisarlo desde la raíz:

```sh
node scripts/generate-closecut-campaigns.mjs --check
python3 -m http.server 8765 --bind 127.0.0.1
```

[Perfil local](http://127.0.0.1:8765/_campaign-preview/generated/closecut/es/collaborations/samperios/).
Destino previsto: `/closecut/es/collaborations/samperios/`, aún no publicado.
La landing, microexperiencia y prototipo Canvas no se amplían en M2.

## Referencia y edición

La [referencia editorial de Figma](https://www.figma.com/design/IksZzOUlXhGJLU06s5A7vX?node-id=22-4)
y los frames de QR y boletos no pudieron leerse: Figma MCP devolvió su
límite de llamadas del plan Starter. No se modificó Figma. El perfil usa
el brief M2, los tokens espresso/cream de M1 y las familias Syne/DM Sans
de la base del sitio; no se afirmó equivalencia visual con esos frames.

En la [configuración](../closecut/campaigns/coffee-and-credits.json), completar
`partner.editorial` solo con material autorizado: `introduction`, `history`,
`foundingYear`, `specialty`, `photo` y `wordmark`. Los assets aprobados
requieren ruta local bajo los assets de CloseCut, dimensiones y alt
descriptivo. Sin aprobación explícita, no se muestra ninguno de estos campos.
Para cada sucursal, `details` admite `name`, `address`, `hours` y
`directionsUrl`. No pasar a `verified` hasta confirmar los datos con el
propietario. Se muestran indicaciones solo con URL aprobada; no hay pines
ficticios ni enlaces de mapa vacíos. No guardar material interno en Git.

El modo editorial sin preview omite avisos, campos no aprobados, ubicaciones
provisionales y enlaces a campañas draft. Es una prueba de frontera, no un
modo de publicación. El generador sigue produciendo solamente previews
`noindex`, bajo exclusión de Pages; no modifica sitemap ni navegación pública.

## Servicios

Consultar [decisión técnica de Campaign API](coffee-and-credits-m2-api.md).
No se añadió runtime, credencial o llamada a servicios. No se repitió Safari
WebDriver: la validación de Safari, iOS y Android queda en dispositivos reales.
