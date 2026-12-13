import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { validateConfig } from "../closecut/campaigns/contracts.mjs";
import { escapeHtml, renderPartnerProfile } from "../closecut/campaigns/partner-profile.mjs";
import { renderCampaignLanding } from "../closecut/campaigns/campaign-landing.mjs";
import { renderExperience } from "../closecut/campaigns/experience-template.mjs";
import { homepagePreviewPath, renderHomepagePreview } from "../closecut/campaigns/homepage-collaborations.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
const previewPrefix = "/_campaign-preview/generated";
const defaultPreviewRoot = path.join(repo, previewPrefix);
const officialOrigin = "https://www.azulrk.com";

function renderPage(locale, title, description, canonical, body, layout, metadata, socialImage, preview) {
  const style = {
    partner: { body: "partner-page", file: "partner-profile.css" },
    landing: { body: "cc-campaign", file: "campaign-landing.css" },
    experience: { body: "cc-experience", file: "experience/experience.css" },
  }[layout];
  const assetRoot = preview ? "/_campaign-preview" : "/closecut/assets/coffee-and-credits";
  const metricCampaign = !preview ? null : layout === "landing" ? metadata.campaignId
    : layout === "partner" && metadata.campaignIds?.length === 1 ? metadata.campaignIds[0] : null;
  return `<!doctype html>
<html lang="${escapeHtml(locale)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="${preview || layout === "experience" ? "noindex, nofollow" : "index, follow"}">
  ${layout === "experience" ? `<meta http-equiv="Content-Security-Policy" content="connect-src 'none'; form-action 'none'; script-src 'self'; base-uri 'none'; object-src 'none'">
  <script type="module" src="${assetRoot}/experience/experience.mjs"></script>
  ` : ""}${metricCampaign ? `<meta http-equiv="Content-Security-Policy" content="connect-src 'none'; script-src 'self'; base-uri 'none'; object-src 'none'">
  <script type="module" src="/_campaign-preview/metrics/page.mjs"></script>
  ` : ""}<title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">${layout === "partner" ? '\n  <link rel="icon" href="/images/CloseCut/final%20icon%20closecut.webp" type="image/webp">' : ""}${["landing", "partner"].includes(layout) ? `
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:locale" content="${escapeHtml(locale.replace("-", "_"))}">
  <meta name="twitter:card" content="${socialImage ? "summary_large_image" : "summary"}">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">${socialImage ? `
  <meta property="og:image" content="${officialOrigin + escapeHtml(socialImage.src)}">
  <meta property="og:image:alt" content="${escapeHtml(socialImage.alt)}">
  <meta property="og:image:width" content="${socialImage.width}">
  <meta property="og:image:height" content="${socialImage.height}">
  <meta name="twitter:image" content="${officialOrigin + escapeHtml(socialImage.src)}">
  <meta name="twitter:image:alt" content="${escapeHtml(socialImage.alt)}">` : ""}` : ""}${style ? `
  <link rel="stylesheet" href="/assets/css/base.css">
  <link rel="stylesheet" href="${assetRoot}/${style.file}">` : ""}
</head>
<body${style ? ` class="${style.body}"` : ""}${metricCampaign ? ` data-metric-campaign="${escapeHtml(metricCampaign)}" data-metric-channel="${layout === "landing" ? "editorial" : "partner"}"` : ""}>
  ${style ? body : `<main>
    <p>Vista previa de trabajo · No publicar</p>
    ${body}
  </main>`}
</body>
</html>
`;
}

export function buildPreview(configs, { preview = true } = {}) {
  const prefix = preview ? previewPrefix : "";
  const homeFor = campaign => preview && campaign.locale === "es-MX" ? previewPrefix + homepagePreviewPath : `/closecut/${campaign.localePath}/`;
  const files = new Map();
  const entries = [];

  function addRoute(locale, kind, route, title, description, body, metadata, layout, socialImage) {
    const file = `${route.slice(1)}index.html`;
    if (files.has(file)) throw new Error(`Duplicate route: ${route}`);
    const url = officialOrigin + route;
    files.set(file, renderPage(locale, title, description, url, body, layout, metadata, socialImage, preview));
    entries.push({ kind, route, url, ...(preview && { previewPath: previewPrefix + route }), ...metadata });
  }

  const campaignIds = new Set();
  const profiles = new Map();
  for (const config of configs) {
    validateConfig(config);
    const { partner, campaign, editions, locations } = config;
    if (campaignIds.has(campaign.id)) throw new Error(`Duplicate campaign ID: ${campaign.id}`);
    campaignIds.add(campaign.id);

    const editorial = `/closecut/${campaign.localePath}/${campaign.slug}/`;
    const profile = `/closecut/${campaign.localePath}/collaborations/${partner.slug}/`;
    const heading = `<h1>${escapeHtml(campaign.name)}</h1>`;
    const metadata = { campaignId: campaign.id, status: campaign.status };
    const experience = `${editorial}experiencia/`;
    const landingBody = campaign.landing ? renderCampaignLanding(config, {
      home: homeFor(campaign),
      profile: prefix + profile,
      production: !preview,
      experience: prefix + experience,
    }, { preview }) : `${heading}
    <p>${escapeHtml(campaign.tagline)}</p>
    <p><a href="${prefix + profile}">${escapeHtml(partner.name)}</a></p>
    <p><a href="${prefix + experience}">Ver la colección</a></p>`;
    const social = campaign.landing?.social;
    if (social?.image && !fs.statSync(path.join(repo, social.image.src), { throwIfNoEntry: false })?.isFile()) {
      throw new Error("Configured campaign social image is missing");
    }
    addRoute(campaign.locale, "landing", editorial, social?.title ?? campaign.name, social?.description ?? campaign.tagline,
      landingBody, metadata, campaign.landing ? "landing" : undefined, social?.image);
    const existing = profiles.get(profile);
    if (existing && !isDeepStrictEqual(existing.partner, partner)) {
      throw new Error(`Conflicting partner profile: ${profile}`);
    }
    const sharedProfile = existing ?? { partner, locale: campaign.locale, brand: campaign.brand,
      home: homeFor(campaign), locations: new Map(), campaigns: [], wordmark: campaign.ticket?.wordmarks.partner, closecutMark: campaign.ticket?.wordmarks.closecut, editions, palette: campaign.palette };
    sharedProfile.campaigns.push({ id: campaign.id, name: campaign.name, tagline: campaign.tagline,
      status: campaign.status, href: editorial, previewHref: prefix + editorial });
    for (const location of locations) {
      const previous = sharedProfile.locations.get(location.id);
      if (previous && !isDeepStrictEqual(previous, location)) {
        throw new Error(`Conflicting partner location: ${location.id}`);
      }
      sharedProfile.locations.set(location.id, location);
    }
    profiles.set(profile, sharedProfile);
    const experienceRoutes = {
      home: homeFor(campaign),
      profile: prefix + profile,
      landing: prefix + editorial,
      collection: prefix + editorial + (campaign.landing ? "#coleccion" : ""),
    };
    addRoute(campaign.locale, "experience", experience, campaign.name, campaign.tagline,
      renderExperience(config, experienceRoutes, null, { preview }), metadata, "experience");

    for (const location of locations) {
      for (const edition of editions) {
        /** @type {import("../closecut/campaigns/contracts.mjs").EntryPoint} */
        const point = { campaignId: campaign.id, editionId: edition.id, locationId: location.id, channel: "qr" };
        addRoute(campaign.locale, "qr", `/closecut/${campaign.slug}/${location.id}/${edition.id}/`, edition.name, campaign.tagline,
          renderExperience(config, experienceRoutes, point, { preview }), { ...metadata, entryPoint: point }, "experience");
      }
    }
  }
  for (const [route, profile] of profiles) {
    const { partner, locale, campaigns, locations } = profile;
    addRoute(locale, "partner", route, `${partner.name} — Colaboraciones CloseCut`,
      partner.profileStory?.lede ?? `Conoce a ${partner.name} y su colaboración con CloseCut Movie Journal.`,
      renderPartnerProfile({ ...profile, locations: [...locations.values()] }, { preview }),
      { partnerId: partner.id, campaignIds: campaigns.map(campaign => campaign.id) }, "partner", partner.profileStory && !preview ? {
        src: "/closecut/assets/coffee-and-credits/assets/samperios/equipo-768.webp",
        alt: "Tres integrantes de Samperio’s conversan en la entrada de la cafetería.", width: 768, height: 1152,
      } : undefined);
  }

  entries.sort((left, right) => left.route < right.route ? -1 : 1);
  const homepage = renderHomepagePreview(fs.readFileSync(path.join(repo, "closecut/es/index.html"), "utf8"), configs, { preview });
  const homepagePreview = homepage ? {
    locale: "es-MX", source: "/closecut/es/", previewPath: previewPrefix + homepagePreviewPath,
  } : undefined;
  if (homepage) files.set(preview ? homepagePreviewPath.slice(1) + "index.html" : "closecut/es/index.html", homepage);
  files.set("routes.json", JSON.stringify({ version: 1, publishable: !preview, origin: officialOrigin,
    routes: entries, ...(preview && homepagePreview && { homepagePreview }) }, null, 2) + "\n");
  return files;
}

function inspectTarget(target) {
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) throw new Error(`Symlink is not allowed: ${target}`);
  return stat;
}

function readExisting(directory) {
  if (!inspectTarget(directory)) return [];
  return fs.readdirSync(directory).flatMap((name) => {
    const target = path.join(directory, name);
    const stat = inspectTarget(target);
    if (stat.isDirectory()) return readExisting(target);
    if (!stat.isFile()) throw new Error(`Invalid preview output: ${target}`);
    return [target];
  });
}

export function syncPreview(files, { outputRoot = defaultPreviewRoot, check = false } = {}) {
  outputRoot = path.resolve(outputRoot);
  const repoRelative = path.relative(repo, outputRoot);
  if (outputRoot !== defaultPreviewRoot && !repoRelative.startsWith(`..${path.sep}`) && !path.isAbsolute(repoRelative)) {
    throw new Error("Preview output must stay within the dedicated preview tree or use an external test directory");
  }
  for (let directory = outputRoot; directory !== path.dirname(directory); directory = path.dirname(directory)) {
    inspectTarget(directory);
  }

  const expected = new Map();
  for (const [file, content] of files) {
    const absolute = path.resolve(outputRoot, file);
    const relative = path.relative(outputRoot, absolute);
    if (relative !== file || relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error(`Invalid output path: ${file}`);
    }
    expected.set(absolute, content);
  }

  const stale = readExisting(outputRoot).filter((file) => !expected.has(file));
  if (stale.length) throw new Error(`Unexpected preview outputs; review and remove before regenerating:\n${stale.join("\n")}`);
  const changed = [...expected].filter(([file, content]) =>
    !inspectTarget(file) || fs.readFileSync(file, "utf8") !== content);
  if (check && changed.length) throw new Error(`Preview outputs missing or changed:\n${changed.map(([file]) => file).join("\n")}`);

  for (const [file, content] of changed) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    const check = args.length === 1 && args[0] === "--check";
    if (args.length && !check) throw new Error("Usage: node scripts/generate-closecut-campaigns.mjs [--check]");
    const data = new URL("../closecut/campaigns/", import.meta.url);
    const configs = fs.readdirSync(data).filter((file) => file.endsWith(".json")).sort()
      .map((file) => JSON.parse(fs.readFileSync(new URL(file, data), "utf8")));
    if (!configs.length) throw new Error("No campaign configurations found");
    const files = buildPreview(configs);
    syncPreview(files, { check });
    console.log(`${check ? "Verified" : "Generated"} ${files.size - 1} preview pages and their route manifest. No public outputs.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
