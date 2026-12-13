const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function preliminaryLocation(location, preview) {
  return preview && location.status === "provisional" ? location.preliminary : undefined;
}

export function locationDirections(location, details) {
  return details?.directionsUrl
    ? `<a href="${escapeHtml(details.directionsUrl)}" data-metric-event="partner_directions_clicked" data-metric-destination="${escapeHtml(location.id)}">Cómo llegar a ${escapeHtml(details.name)}</a>`
    : "";
}

export function preliminaryLocationCopy(details) {
  return `<p>Datos preliminares · pendientes de aprobación del propietario.</p>
          <p>${escapeHtml(details.address)}</p>
          <p>Horario reportado: ${escapeHtml(details.hours)}</p>`;
}

function pending(message) {
  return `<p class="partner-pending" data-preview-only>${escapeHtml(message)}</p>`;
}

function section(id, title, content) {
  return content ? `<section class="partner-section" id="${id}" aria-labelledby="${id}-title">
      <h2 id="${id}-title">${title}</h2>
      ${content}
    </section>` : "";
}

function assetImage(asset, className) {
  return `<img class="${className}"${className === "partner-campaign-mark" ? ' loading="lazy"' : ""} src="${escapeHtml(asset.src)}" alt="${escapeHtml(asset.alt)}" width="${asset.width}" height="${asset.height}">`;
}

/** Editorial body only. Public routes and a publish pipeline are intentionally out of scope. */
export function renderPartnerProfile({ partner, brand, locations, campaigns, home, wordmark, closecutMark, editions, palette }, { preview = false } = {}) {
  const name = escapeHtml(partner.name);
  const editorial = partner.editorial?.approved ? partner.editorial : { wordmark };
  const photo = editorial.photo
    ? `<figure class="partner-photo">${assetImage(editorial.photo, "partner-photo-image")}</figure>`
    : preview ? `<figure class="partner-photo partner-photo-placeholder" data-preview-only>
        <figcaption>Fotografía editorial pendiente de aprobación</figcaption>
      </figure>` : "";
  const collaboration = campaigns[0];
  const introduction = editorial.introduction
    ? `<p class="partner-lede">${escapeHtml(editorial.introduction)}</p>`
    : preview && collaboration
      ? `<p class="partner-lede">Conoce a nuestro colaborador en ${escapeHtml(collaboration.name)}.</p>
        <p>${escapeHtml(collaboration.tagline)}</p>` : "";
  const history = [
    editorial.history && `<p>${escapeHtml(editorial.history)}</p>`,
    editorial.foundingYear && `<p>Año de fundación: ${editorial.foundingYear}.</p>`,
  ].filter(Boolean).join("\n");
  const locationsList = locations.filter(location => location.status === "verified" || preview).map(location => {
    const preliminary = preliminaryLocation(location, preview);
    if (preliminary) {
      return `<li class="partner-location" data-preview-only>
          <h3>${escapeHtml(preliminary.name)}</h3>
          ${preliminaryLocationCopy(preliminary)}
          ${locationDirections(location, preliminary)}
        </li>`;
    }
    if (location.status !== "verified") {
      return `<li class="partner-location" data-preview-only>
          <h3>Sucursal por confirmar <span>(${escapeHtml(location.id)})</span></h3>
          ${pending("Nombre comercial, dirección, horarios e indicaciones pendientes de verificación.")}
        </li>`;
    }
    const { name, address, hours } = location.details;
    return `<li class="partner-location">
          <h3>${escapeHtml(name)}</h3>
          ${address ? `<p>${escapeHtml(address)}</p>` : ""}
          ${hours ? `<p>${escapeHtml(hours)}</p>` : ""}
          ${locationDirections(location, location.details)}
        </li>`;
  });
  const instagram = partner.officialLinks.instagram;
  const visibleCampaigns = campaigns.filter(campaign => preview || campaign.status !== "draft");
  const campaignCards = visibleCampaigns.map(campaign => `<li><a href="${escapeHtml(preview ? campaign.previewHref : campaign.href)}">${escapeHtml(campaign.name)}</a>
        <p>${escapeHtml(campaign.tagline)}</p></li>`);
  const hasLocations = locationsList.length > 0;
  if (partner.profileStory) {
    return renderProfileStory({ story: partner.profileStory, home, wordmark, closecutMark, editions, palette,
      feature: visibleCampaigns[0], otherCampaigns: campaignCards.slice(1), instagram, locationsList, preview });
  }

  return `<a class="partner-skip" href="#partner-main">Saltar al contenido</a>
    <header class="partner-header">
      <div class="partner-shell partner-header-inner">
        <a class="partner-brand" href="${escapeHtml(home)}"><strong>${escapeHtml(brand.wordmark)}</strong> <span>${escapeHtml(brand.descriptor)}</span></a>
        <nav aria-label="En esta página">
          ${hasLocations ? '<a href="#sucursales">Sucursales</a>' : ""}
          ${campaignCards.length ? '<a href="#colaboraciones">Colaboraciones</a>' : ""}
        </nav>
      </div>
    </header>
    <main id="partner-main" tabindex="-1">
      <div class="partner-shell">
        <nav class="partner-breadcrumb" aria-label="Ruta de navegación">
          <ol><li><a href="${escapeHtml(home)}">${escapeHtml(brand.wordmark)}</a></li><li aria-current="page">${name}</li></ol>
        </nav>
        ${preview ? pending("Vista previa editorial · No publicar") : ""}
        <section class="partner-hero" aria-labelledby="partner-title">
          <div>
            ${editorial.wordmark ? assetImage(editorial.wordmark, "partner-wordmark") : ""}
            <h1 id="partner-title">${name}</h1>
            ${introduction}
            ${instagram ? `<a class="partner-cta" href="${escapeHtml(instagram)}">Ver ${name} en Instagram</a>` : ""}
          </div>
          ${photo}
        </section>
        <div class="partner-story">
          ${section("historia", "Su historia", history || (preview ? pending("Relato y año de fundación pendientes de aprobación.") : ""))}
          ${section("cafe", "Café de especialidad", editorial.specialty
            ? `<p>${escapeHtml(editorial.specialty)}</p>`
            : preview ? pending("Propuesta de café de especialidad pendiente de aprobación.") : "")}
        </div>
        ${section("sucursales", "Sucursales", hasLocations
          ? `<ul class="partner-locations">${locationsList.join("\n")}</ul>` : "")}
        ${section("colaboraciones", "En colaboración con CloseCut", campaignCards.length
          ? `<ul class="partner-campaigns">${campaignCards.join("\n")}</ul>` : "")}
      </div>
    </main>
    <footer class="partner-footer">
      <div class="partner-shell">
        <p>Un café es un buen lugar para empezar una conversación. ¿De qué película hablarías hoy?</p>
        ${instagram ? `<a href="${escapeHtml(instagram)}" data-metric-event="partner_instagram_clicked">Sigue a ${name} en Instagram</a>` : ""}
      </div>
    </footer>`.replace(/^[ \t]+$/gm, "");
}

function renderProfileStory({ story, home, wordmark, closecutMark, editions, palette, feature, otherCampaigns, instagram, locationsList, preview }) {
  const html = escapeHtml;
  const photoRoot = preview ? "/_campaign-preview" : "/closecut/assets/coffee-and-credits";
  const photo = width => `${photoRoot}/assets/samperios/equipo-${width}.webp`;
  const featureHref = feature && html(preview ? feature.previewHref : feature.href);
  const social = instagram ? `<a href="${html(instagram)}" data-metric-event="partner_instagram_clicked">Descubre Samperio’s en Instagram</a>` : "";
  return `<a class="partner-skip" href="#partner-main">Saltar al contenido</a>
    <header class="partner-header">
      <div class="partner-shell partner-header-inner">
        <a class="partner-brand" href="${html(home)}"><strong>CloseCut</strong> <span>Movie Journal</span></a>
        <nav aria-label="En esta página"><a href="#personas">Samperio’s</a><a href="#sucursales">Sucursales</a></nav>
      </div>
    </header>
    <main id="partner-main" class="partner-shell partner-feature" tabindex="-1">
      ${preview ? pending("Vista previa editorial · No publicar") : ""}
      <section class="partner-hero" aria-labelledby="partner-title">
        <div>
          ${wordmark ? assetImage(wordmark, "partner-wordmark") : ""}
          <p class="partner-eyebrow">${html(story.eyebrow)}</p>
          <h1 id="partner-title">${html(story.headline)}</h1>
          <p class="partner-lede">${html(story.lede)}</p>
          <div class="partner-actions"><a class="partner-cta" href="#sucursales">Conoce sus barras</a>${social}</div>
        </div>
        <figure class="partner-photo">
          <img class="partner-photo-image" src="${photo(768)}"
            srcset="${photo(360)} 360w, ${photo(540)} 540w, ${photo(768)} 768w"
            sizes="(min-width: 76rem) 27rem, (min-width: 48rem) 39vw, calc(100vw - 2.5rem)"
            width="768" height="1152" fetchpriority="high"
            alt="Tres integrantes de Samperio’s conversan en la entrada de la cafetería.">
        </figure>
      </section>
      ${section("personas", "Las personas detrás de cada taza.", `<p>${html(story.people)}</p>`)}
      <div class="partner-story">
        ${section("cafe", "Del origen a la taza.", `<p>${html(story.coffee)}</p>`)}
        ${section("comunidad", "Más que café, experiencias.", `<p>${html(story.community)}</p>`)}
      </div>
      ${featureHref ? `<section id="colaboraciones" class="partner-section partner-feature-card" aria-labelledby="colaboraciones-title">
        <div>
          <p class="partner-eyebrow">${html(feature.name)}</p>
          <h2 id="colaboraciones-title">Dos maneras de conservar historias.</h2>
          <p>En Samperio’s, una taza de café puede ser el inicio de una conversación. En CloseCut, una película puede convertirse en un recuerdo.</p>
          <p>Coffee &amp; Credits conecta ambos mundos con seis preguntas cinematográficas y una colección de boletos para recordar, reflexionar y compartir.</p>
          <div class="partner-actions">
            <a class="partner-cta" href="${featureHref}">Explora Coffee &amp; Credits</a>
            <a href="${featureHref}experiencia/">Crea tu boleto digital</a>
          </div>
        </div>
        <div>
          <div class="partner-specimens" aria-hidden="true">${editions.map(edition =>
            `<span style="--paper:${palette[edition.color]}"><small>${html(edition.id)}</small> ${html(edition.name)}</span>`).join("")}</div>
          <div class="partner-feature-marks">
            ${wordmark ? assetImage(wordmark, "partner-campaign-mark") : ""}
            ${closecutMark ? assetImage(closecutMark, "partner-campaign-mark") : ""}
          </div>
        </div>
      </section>` : ""}
      ${section("mas-colaboraciones", "Más colaboraciones", otherCampaigns.length ? `<ul class="partner-campaigns">${otherCampaigns.join("")}</ul>` : "")}
      ${section("sucursales", "Visita Samperio’s", `<ul class="partner-locations">${locationsList.join("\n")}</ul>`)}
    </main>
    <footer class="partner-footer"><nav class="partner-shell partner-actions" aria-label="Sigue explorando">
      ${social}
      ${featureHref ? `<a href="${featureHref}">Coffee &amp; Credits</a>` : ""}
      <a href="${html(home)}">Volver a CloseCut</a>
    </nav></footer>`.replace(/^[ \t]+$/gm, "");
}
