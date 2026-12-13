import { escapeHtml as html, locationDirections, preliminaryLocation, preliminaryLocationCopy } from "./partner-profile.mjs";

function ticketMark(mark, label) {
  return mark ? `<img src="${html(mark.src)}" alt="${html(mark.alt)}" width="${mark.width}" height="${mark.height}">` : html(label);
}

export function renderExperience(config, routes, point = null, { preview = false } = {}) {
  const { campaign, partner, editions, locations } = config;
  const initial = point && editions.find(edition => edition.id === point.editionId);
  const location = point && locations.find(item => item.id === point.locationId);
  const preliminary = location && preliminaryLocation(location, preview);
  const selected = initial ? [initial] : editions;
  const brand = {
    partner: partner.name,
    closecut: `${campaign.brand.wordmark} ${campaign.brand.descriptor}`,
    partnerWordmark: campaign.ticket?.wordmarks.partner ?? (partner.editorial?.approved ? partner.editorial.wordmark ?? null : null),
    closecutWordmark: campaign.ticket?.wordmarks.closecut ?? null,
  };
  const payload = {
    campaign: { id: campaign.id, name: campaign.name, tagline: campaign.tagline, volume: campaign.ticket?.volume ?? "",
      palette: { espresso: campaign.palette.espresso, cream: campaign.palette.cream } },
    brand,
    editions: selected.map(edition => ({ ...edition, color: campaign.palette[edition.color] })),
    entry: point ?? { campaignId: campaign.id, editionId: null, locationId: null, channel: "editorial" },
  };
  const json = JSON.stringify(payload).replaceAll("<", "\\u003c");
  const campaignName = html(campaign.name);
  const identity = `${html(brand.partner)} × ${html(brand.closecut)}`;
  const destination = html(routes.profile);
  const appStore = campaign.landing?.appStoreUrl;
  return `<a class="ccx-skip" href="#experience-main">Saltar al contenido</a>
    <header class="ccx-header">
      <div class="ccx-shell ccx-header-row">
        <a href="${html(routes.landing)}">${campaignName}</a>
        <a href="${destination}" data-metric-event="partner_profile_clicked">Samperio’s</a>
      </div>
    </header>
    <main class="ccx-shell" id="experience-main" tabindex="-1">
      ${preview ? '<p class="ccx-preview">Vista previa · No publicar</p>' : ""}
      <div id="ccx-announcement" class="ccx-visually-hidden" role="status" aria-live="polite"></div>
      <div id="ccx-fallback">
        <p>Para crear un boleto en esta vista previa, activa JavaScript. Puedes leer las preguntas y conocer la colaboración sin activarlo.</p>
      </div>
      ${initial ? "" : `<h1 class="ccx-editorial-title">${campaignName}</h1>`}
      ${initial ? "" : `<section id="ccx-chooser" aria-labelledby="chooser-title">
        <h2 id="chooser-title" tabindex="-1">Elige una edición</h2>
        <ol class="ccx-choices">
          ${editions.map(edition => `<li id="edicion-${html(edition.id)}">
            <a href="?edicion=${html(edition.id)}"><strong>${html(edition.id)} · ${html(edition.name)}</strong><span>${html(edition.question)}</span></a>
          </li>`).join("\n          ")}
        </ol>
      </section>`}
      <div id="ccx-flow"${initial ? "" : " hidden"}>
        <p class="ccx-edition" id="ccx-edition">${initial ? `${html(initial.id)} · ${html(initial.name)}` : ""}</p>
        <p class="ccx-progress" id="ccx-progress" hidden>Acto I · Recuerda · Paso 1 de 4</p>
        <section class="ccx-step" data-step="invitation" aria-labelledby="ccx-question">
          <${initial ? "h1" : "h2"} class="ccx-hero-title" id="ccx-question" data-focus tabindex="-1">${initial ? html(initial.question) : ""}</${initial ? "h1" : "h2"}>
          <p id="ccx-welcome">${initial ? html(initial.experience.welcome) : ""}</p>
          <button type="button" data-action="start" hidden>Tengo una película en mente</button>
          <p class="ccx-signature">${identity}</p>
        </section>
        <section class="ccx-step" data-step="movie" aria-labelledby="ccx-movie-heading" hidden>
          <h2 id="ccx-movie-heading" data-focus tabindex="-1">¿En qué película pensaste?</h2>
          <section id="ccx-search-panel" class="ccx-search-panel" aria-labelledby="ccx-search-heading" hidden>
            <h3 id="ccx-search-heading">Busca por título</h3>
            <p class="ccx-hint" id="ccx-search-mock" hidden>${preview ? "Catálogo simulado · Los resultados de este preview son sintéticos." : ""}</p>
            <form id="ccx-search-form" autocomplete="off" novalidate>
              <label for="ccx-search-term">Título para buscar</label>
              <div class="ccx-search-controls">
                <input type="search" id="ccx-search-term" aria-describedby="ccx-search-help" enterkeyhint="search">
                <button type="submit">Buscar</button>
              </div>
              <p class="ccx-hint" id="ccx-search-help">Solo se usa el término de este campo. También puedes escribir el título manualmente abajo.</p>
            </form>
            <p id="ccx-search-status" class="ccx-hint" role="status" aria-live="polite"></p>
            <ul id="ccx-search-results" class="ccx-search-results" aria-label="Resultados de películas"></ul>
            <button id="ccx-search-retry" type="button" hidden>Reintentar búsqueda</button>
            <p id="ccx-search-attribution" class="ccx-hint" hidden></p>
          </section>
          <form id="ccx-movie-form" autocomplete="off" novalidate>
            <div class="ccx-field">
              <label for="ccx-title">Título de la película</label>
              <input id="ccx-title" aria-describedby="ccx-title-hint ccx-title-error" required>
              <p id="ccx-title-hint" class="ccx-hint">Hasta 120 caracteres.</p>
              <p id="ccx-title-error" class="ccx-error" hidden></p>
            </div>
            <div class="ccx-field ccx-year">
              <label for="ccx-year">Año <span>(opcional)</span></label>
              <input id="ccx-year" inputmode="numeric" aria-describedby="ccx-year-error">
              <p id="ccx-year-error" class="ccx-error" hidden></p>
            </div>
            <div class="ccx-actions"><button type="submit">Continuar</button><button type="button" data-action="back">Volver</button></div>
          </form>
        </section>
        <section class="ccx-step" data-step="reflection" aria-labelledby="ccx-reflection-heading" hidden>
          <h2 id="ccx-reflection-heading" data-focus tabindex="-1">Tu película, tu historia</h2>
          <p id="ccx-selected-movie" class="ccx-movie-name"></p>
          <form id="ccx-reflection-form" autocomplete="off" novalidate>
            <div class="ccx-field">
              <label for="ccx-reflection"><span id="ccx-reflection-prompt"></span> <span>(opcional)</span></label>
              <textarea id="ccx-reflection" rows="5" aria-describedby="ccx-reflection-counter ccx-privacy ccx-reflection-error"></textarea>
              <p id="ccx-reflection-counter" class="ccx-hint">0 de 280 caracteres</p>
              <p id="ccx-privacy" class="ccx-hint">Tu reflexión permanece en este dispositivo durante la experiencia. Usamos memoria temporal, no almacenamiento local: se elimina al salir o recargar. Evita escribir datos que identifiquen a otras personas.</p>
              <p id="ccx-reflection-error" class="ccx-error" hidden></p>
            </div>
            <div class="ccx-actions">
              <button type="submit">Crear mi boleto</button>
              <button type="button" data-action="skip">Continuar sin reflexión</button>
              <button type="button" data-action="back">Volver</button>
            </div>
          </form>
        </section>
        <section class="ccx-step" data-step="ticket" aria-labelledby="ccx-ticket-heading" hidden>
          <h2 id="ccx-ticket-heading" data-focus tabindex="-1">Tu boleto</h2>
          <div id="ccx-export" hidden>
            <fieldset class="ccx-formats">
              <legend>Formato del boleto</legend>
              <label><input type="radio" name="ticket-format" value="story" checked> Stories <span>9:16</span></label>
              <label><input type="radio" name="ticket-format" value="portrait"> Portrait <span>4:5</span></label>
            </fieldset>
            <label class="ccx-export-privacy" id="ccx-export-privacy" hidden>
              <input id="ccx-include-reflection" type="checkbox"> Incluir mi reflexión personal
            </label>
            <p id="ccx-export-status" class="ccx-hint" role="status" aria-live="polite" tabindex="-1"></p>
            <button id="ccx-export-retry" type="button" hidden>Reintentar imagen</button>
            <img id="ccx-export-image" class="ccx-export-image" alt="" hidden>
          </div>
          <details id="ccx-readable-ticket" class="ccx-readable-ticket" open>
            <summary>Leer contenido del boleto</summary>
            <article class="ccx-ticket" aria-labelledby="ccx-ticket-title">
            <div class="ccx-ticket-header"><strong>${campaignName}</strong><span>${html(payload.campaign.volume)} <span id="ccx-ticket-edition"></span></span></div>
            <div class="ccx-ticket-body">
              <p class="ccx-result" id="ccx-result"></p>
              <h3 id="ccx-ticket-title"></h3>
              <p id="ccx-ticket-year" hidden></p>
              <blockquote id="ccx-ticket-reflection" hidden></blockquote>
            </div>
            <footer class="ccx-ticket-signature">
              <p>${html(campaign.tagline)}</p>
              <div class="ccx-ticket-marks">${ticketMark(brand.partnerWordmark, brand.partner)} <span aria-hidden="true">×</span> ${ticketMark(brand.closecutWordmark, brand.closecut)}</div>
            </footer>
            </article>
          </details>
          <div class="ccx-actions ccx-export-actions" id="ccx-export-actions" hidden>
            <a id="ccx-download" class="ccx-download" download>Descargar mi boleto</a>
            <button id="ccx-share" type="button" hidden>Compartir boleto</button>
            <a id="ccx-open" target="_blank" rel="noopener">Abrir imagen PNG</a>
          </div>
          <p id="ccx-share-fallback" class="ccx-hint" hidden>Descarga o abre la imagen para compartirla después desde tu dispositivo.</p>
          <div class="ccx-actions"><button type="button" data-action="back">Editar mi boleto</button></div>
          <div class="ccx-discover">
            <section aria-labelledby="ccx-discover-app">
              <h3 id="ccx-discover-app">CloseCut</h3>
              <p>Un lugar para las películas que han formado parte de tu vida.</p>
              <p id="ccx-platform" hidden>CloseCut está disponible en la App Store para iOS. Puedes usar esta experiencia web sin instalar la app.</p>
              <a id="ccx-app-link" href="${html(appStore || routes.home)}" data-home="${html(routes.home)}" data-metric-event="app_store_clicked">Descubre CloseCut${appStore ? " en App Store" : ""}</a>
            </section>
            <section aria-labelledby="ccx-discover-partner">
              <h3 id="ccx-discover-partner">${html(brand.partner)}</h3>
              <p>Esta experiencia nació alrededor de una taza de café.</p>
              <a href="${destination}" data-metric-event="partner_profile_clicked">Conoce Samperio’s</a>
              ${preliminary ? `<div data-preview-only>
                <p><strong>${html(preliminary.name)}</strong></p>
                ${preliminaryLocationCopy(preliminary)}
                ${locationDirections(location, preliminary)}
              </div>` : location?.status === "verified" ? locationDirections(location, location.details) : ""}
            </section>
          </div>
        </section>
        <div class="ccx-draft" id="ccx-draft" hidden>
          <details id="ccx-draft-menu">
            <summary>Opciones de mi borrador</summary>
            <p>Estas acciones borran la película y la reflexión de esta experiencia.</p>
            <div class="ccx-actions">
              <button type="button" data-action="restart">Reiniciar</button>
              <button type="button" data-action="delete">Eliminar borrador</button>
            </div>
          </details>
        </div>
      </div>
    </main>
    <footer class="ccx-shell ccx-footer">
      <a href="${html(routes.collection)}">Volver a la colección</a>
      <a href="${destination}" data-metric-event="partner_profile_clicked">Perfil de Samperio’s</a>
    </footer>
    <script type="application/json" id="ccx-config">${json}</script>`.replace(/^[ \t]+$/gm, "");
}
