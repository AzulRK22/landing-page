const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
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
  return `<img class="${className}" src="${escapeHtml(asset.src)}" alt="${escapeHtml(asset.alt)}" width="${asset.width}" height="${asset.height}">`;
}

/** Editorial body only. Public routes and a publish pipeline are intentionally out of scope. */
export function renderPartnerProfile({ partner, brand, locations, campaigns, home }, { preview = false } = {}) {
  const name = escapeHtml(partner.name);
  const editorial = partner.editorial?.approved ? partner.editorial : {};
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
    if (location.status !== "verified") {
      return `<li class="partner-location" data-preview-only>
          <h3>Sucursal por confirmar <span>(${escapeHtml(location.id)})</span></h3>
          ${pending("Nombre comercial, dirección, horarios e indicaciones pendientes de verificación.")}
        </li>`;
    }
    const { name, address, hours, directionsUrl } = location.details;
    return `<li class="partner-location">
          <h3>${escapeHtml(name)}</h3>
          ${address ? `<p>${escapeHtml(address)}</p>` : ""}
          ${hours ? `<p>${escapeHtml(hours)}</p>` : ""}
          ${directionsUrl ? `<a href="${escapeHtml(directionsUrl)}" data-metric-event="partner_directions_clicked" data-metric-destination="${escapeHtml(location.id)}">Cómo llegar a ${escapeHtml(name)}</a>` : ""}
        </li>`;
  });
  const instagram = partner.officialLinks.instagram;
  const visibleCampaigns = campaigns.filter(campaign => preview || campaign.status !== "draft");
  const campaignCards = visibleCampaigns.map(campaign => `<li><a href="${escapeHtml(preview ? campaign.previewHref : campaign.href)}">${escapeHtml(campaign.name)}</a>
        <p>${escapeHtml(campaign.tagline)}</p></li>`);
  const hasLocations = locationsList.length > 0;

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
