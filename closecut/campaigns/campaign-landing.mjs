import { escapeHtml as html, locationDirections, preliminaryLocation, preliminaryLocationCopy } from "./partner-profile.mjs";

export function renderCampaignLanding(config, routes, { preview = false } = {}) {
  const { campaign, partner, editions, locations } = config;
  const { landing, palette, brand } = campaign;
  const editorial = partner.editorial?.approved ? partner.editorial : {};
  const selectedLocations = locations.filter(location => location.status === "verified" || preview);
  const name = html(campaign.name);
  const partnerName = html(partner.name);
  const profile = html(routes.profile);
  const instagram = partner.officialLinks.instagram;
  const wordmark = editorial.wordmark ?? (routes.production ? campaign.ticket?.wordmarks.partner : undefined);
  const brandLine = `${html(brand.wordmark)} ${html(brand.descriptor)}`;
  const specimens = editions.slice(0, 3).map(edition =>
    `<div class="cc-specimen" style="--ticket:${palette[edition.color]}">
          <span>${html(edition.id)} / ${name}</span>
          <strong>${html(edition.name)}</strong>
          <span>${html(edition.question)}</span>
        </div>`).join("\n        ");
  const collection = editions.map(edition => {
    const id = html(edition.id);
    const title = html(edition.name);
    const link = preview || routes.production
      ? `<a href="${html(routes.experience)}?edicion=${id}">Explora ${title} <span aria-hidden="true">↗</span></a>` : "";
    return `<li class="cc-ticket" style="--ticket:${palette[edition.color]}">
          <span class="cc-ticket-stub" aria-label="Edición ${id}">${id}</span>
          <div class="cc-ticket-copy">
            <h3>${title}</h3>
            <p>${html(edition.question)}</p>
            ${link}
          </div>
        </li>`;
  }).join("\n        ");

  return `<a class="cc-skip" href="#campaign-main">Saltar al contenido</a>
    <header class="cc-campaign-header">
      <div class="cc-shell cc-header-row">
        <a class="cc-brand" href="${html(routes.home)}"><strong>${html(brand.wordmark)}</strong> <span>${html(brand.descriptor)}</span></a>
        <nav aria-label="Secciones de la campaña"><a href="#coleccion">Colección</a><a href="#colaboracion">Colaboración</a></nav>
      </div>
    </header>
    <main id="campaign-main" tabindex="-1">
      <section class="cc-shell cc-hero" aria-labelledby="campaign-title">
        <div class="cc-hero-copy">
          <nav class="cc-breadcrumb" aria-label="Ruta de navegación"><a href="${html(routes.home)}">CloseCut</a><span aria-hidden="true">/</span><span aria-current="page">${name}</span></nav>
          <p class="cc-kicker">${html(landing.eyebrow)}</p>
          <h1 id="campaign-title">${name}</h1>
          <p class="cc-tagline">${html(campaign.tagline)}</p>
          <p class="cc-opening">${html(landing.opening)}</p>
          <a class="cc-button" href="#coleccion">Elige tu boleto <span aria-hidden="true">↓</span></a>
          <div class="cc-co-brand">
            ${wordmark ? `<img src="${html(wordmark.src)}" alt="${html(wordmark.alt)}" width="${wordmark.width}" height="${wordmark.height}">` : `<span>${partnerName}</span>`}
            <span aria-hidden="true">×</span> <span>${brandLine}</span>
          </div>
          ${preview ? '<p class="cc-note" data-preview-only>Vista previa editorial · Identidad tipográfica provisional</p>' : ""}
        </div>
        <figure class="cc-hero-figure">
          <div class="cc-specimens" aria-hidden="true">
            ${specimens}
          </div>
          ${preview ? '<figcaption class="cc-note" data-preview-only>Estudios tipográficos de los boletos. No son arte de impresión.</figcaption>' : ""}
        </figure>
      </section>

      <section class="cc-story" aria-labelledby="story-title">
        <div class="cc-shell cc-split">
          <h2 id="story-title">Dos rituales, un recuerdo</h2>
          <div>${landing.story.map(paragraph => `<p>${html(paragraph)}</p>`).join("\n          ")}</div>
        </div>
      </section>

      <section class="cc-shell cc-steps" aria-labelledby="steps-title">
        <h2 id="steps-title">Cómo funciona</h2>
        <ol>${landing.steps.map(step => `<li>${html(step)}</li>`).join("\n          ")}</ol>
        ${preview ? '<p class="cc-note" data-preview-only>Prueba el recorrido sin cuenta y sin instalar CloseCut.</p>' : ""}
      </section>

      <section class="cc-shell cc-collection" id="coleccion" aria-labelledby="collection-title">
        <div class="cc-section-heading">
          <h2 id="collection-title">La colección</h2>
          ${preview ? '<p class="cc-note" data-preview-only>Elige una pregunta, crea tu boleto y descarga una imagen para conservarlo.</p>' : ""}
        </div>
        <ol class="cc-ticket-list">
          ${collection}
        </ol>
      </section>

      <section class="cc-partnership" id="colaboracion" aria-labelledby="partnership-title">
        <div class="cc-shell">
          <h2 id="partnership-title">La colaboración</h2>
          <div class="cc-pair">
            <article>
              <h3>${partnerName}</h3>
              <p>${html(editorial.introduction || "Conoce al colaborador que comparte con CloseCut esta colección de preguntas y recuerdos.")}</p>
              ${editorial.specialty ? `<p>${html(editorial.specialty)}</p>` : ""}
              <a href="${profile}" data-metric-event="partner_profile_clicked">Conoce Samperio’s <span aria-hidden="true">↗</span></a>
              ${instagram ? `<a href="${html(instagram)}" data-metric-event="partner_instagram_clicked">Samperio’s en Instagram <span aria-hidden="true">↗</span></a>` : ""}
            </article>
            <article>
              <h3>${brandLine}</h3>
              <p>Un diario personal y privado por defecto para las películas y series que se quedan contigo. Porque lo que recuerdas importa más que una calificación.</p>
              <a href="${html(landing.appStoreUrl)}" data-metric-event="app_store_clicked">Descubre CloseCut en App Store <span aria-hidden="true">↗</span></a>
            </article>
          </div>
        </div>
      </section>

      <section class="cc-shell cc-visit cc-split" aria-labelledby="visit-title">
        <h2 id="visit-title">Visita Samperio’s</h2>
        <div>
          ${selectedLocations.length ? `<ul>${selectedLocations.map(location => {
            if (location.status === "verified") return `<li><strong>${html(location.details.name)}</strong> ${locationDirections(location, location.details)}</li>`;
            const preliminary = preliminaryLocation(location, preview);
            return preliminary
              ? `<li data-preview-only><strong>${html(preliminary.name)}</strong>
                ${preliminaryLocationCopy(preliminary)}
                ${locationDirections(location, preliminary)}</li>`
              : `<li data-preview-only>${html(location.id)} <span>· Referencia provisional; nombre, dirección, horarios y mapa por confirmar.</span></li>`;
          }).join("\n          ")}</ul>` : ""}
          <a href="${profile}" data-metric-event="partner_profile_clicked">Consulta el perfil y sus sucursales <span aria-hidden="true">↗</span></a>
        </div>
      </section>

      <section class="cc-closing" aria-labelledby="closing-title">
        <div class="cc-shell">
          <h2 id="closing-title">${html(landing.closing)}</h2>
          <div class="cc-actions"><a class="cc-button" href="#coleccion">Explora la colección</a><a href="${profile}" data-metric-event="partner_profile_clicked">Conoce Samperio’s <span aria-hidden="true">↗</span></a></div>
        </div>
      </section>
    </main>
    <footer class="cc-shell cc-campaign-footer">
      <a href="${html(routes.home)}">${brandLine}</a>
      <nav aria-label="Acerca de CloseCut"><a href="/closecut/privacy/es/">Privacidad</a><a href="/closecut/es/support/">Soporte</a></nav>
    </footer>`.replace(/^[ \t]+$/gm, "");
}
