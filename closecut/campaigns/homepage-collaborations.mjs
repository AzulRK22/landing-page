import { escapeHtml as html } from "./partner-profile.mjs";

export const homepagePreviewPath = "/homepage/es/";

function ticketSpecimens(editions, palette) {
  return `<div class="cc-home-tickets" aria-hidden="true">
        ${editions.slice(0, 3).map(edition =>
    `<span style="--cc-home-ticket: ${palette[edition.color]}"><small>${html(edition.id)}</small><strong>${html(edition.name)}</strong></span>`).join("\n        ")}
      </div>`;
}

function marks(campaign, partner, preview) {
  const brand = campaign.brand;
  const wordmarks = campaign.ticket?.wordmarks;
  const mark = (image, name) => image && (preview || !image.src.startsWith("/_campaign-preview/"))
    ? `<img src="${html(image.src)}" alt="${html(image.alt)}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async">`
    : `<span>${html(name)}</span>`;
  return `<div class="cc-home-marks">${mark(wordmarks?.partner, partner.name)} <span aria-hidden="true">×</span> ${mark(wordmarks?.closecut, `${brand.wordmark} ${brand.descriptor}`)}</div>`;
}

export function homepageCollaborations(configs, { locale, preview = false, showArchived = false } = {}) {
  // This launch has no translated editorial copy or active foreign-language CTA.
  if (locale !== "es-MX") return "";
  const eligible = configs.filter(({ campaign }) => campaign.locale === locale
    && (campaign.status === "live" || (preview && campaign.status === "draft")
      || (showArchived && campaign.status === "archived")));
  if (!eligible.length) return "";
  const prefix = preview ? "/_campaign-preview/generated" : "";
  const articles = eligible.map(({ campaign, partner, editions }) => {
    const base = `${prefix}/closecut/${campaign.localePath}`;
    const archive = campaign.status === "archived";
    return `<article class="cc-home-feature">
      <div class="cc-home-feature-copy">
        ${preview && campaign.status === "draft" ? '<p class="cc-home-state">Vista previa editorial · No publicar</p>' : ""}
        ${archive ? '<p class="cc-home-state">Colaboración de archivo</p>' : ""}
        <h3>${html(campaign.name)}</h3>
        <p class="cc-home-tagline">${html(campaign.tagline)}</p>
        ${marks(campaign, partner, preview)}
        <div class="cc-home-links">
          <a class="cc-home-primary" href="${html(`${base}/${campaign.slug}/`)}" hreflang="es-MX">${archive ? "Ver archivo de" : "Explora"} ${html(campaign.name)} <span aria-hidden="true">↗</span></a>
          <a href="${html(`${base}/collaborations/${partner.slug}/`)}" hreflang="es-MX">Conoce ${html(partner.shortName ?? partner.name)} <span aria-hidden="true">↗</span></a>
        </div>
      </div>
      ${ticketSpecimens(editions, campaign.palette)}
    </article>`;
  });

  return `<section class="marketing-container cc-home-collaborations" aria-labelledby="cc-home-title">
    <div class="cc-home-heading">
      <p class="eyebrow">Más allá de la pantalla</p>
      <h2 id="cc-home-title">Historias que nos conectan.</h2>
      <p>Colaboraciones que llevan el cine a nuestra vida cotidiana.</p>
    </div>
    ${articles.join("\n    ")}
  </section>`.replace(/^[ \t]+$/gm, "");
}

export function renderHomepagePreview(source, configs, { preview = true } = {}) {
  const section = homepageCollaborations(configs, { locale: "es-MX", preview });
  if (!section) return null;
  const insertion = /(<\/section>)(\s*<section\b[^>]*\bid="privacy"[^>]*>)/g;
  const guides = /<section\b[^>]*\bid="guides"[^>]*>(?:(?!<\/section>)[\s\S])*<\/section>\s*<section\b[^>]*\bid="privacy"[^>]*>/g;
  if ([...source.matchAll(guides)].length !== 1 || [...source.matchAll(insertion)].length !== 1
    || !/<meta name="robots" content="[^"]+"\s*\/?>/.test(source) || !source.includes("</head>")) {
    throw new Error("ES-MX homepage preview: expected Guías followed by Privacidad and existing robots metadata");
  }
  const homepage = preview ? source.replace(/(<meta name="robots" content=")[^"]+"/, '$1noindex, nofollow"') : source;
  const assetRoot = preview ? "/_campaign-preview" : "/closecut/assets/coffee-and-credits";
  return homepage
    .replace("</head>", `  <link rel="stylesheet" href="${assetRoot}/homepage-collaborations.css">\n</head>`)
    .replace(insertion, (_, previous, next) => `${previous}\n\n    ${section}${next}`);
}
