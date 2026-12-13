/** @typedef {{src: string, alt: string, width: number, height: number}} EditorialPhoto */
/** @typedef {{approved: boolean, introduction?: string, history?: string, foundingYear?: number, specialty?: string, photo?: EditorialPhoto, wordmark?: EditorialPhoto}} PartnerEditorial */
/** @typedef {{id: string, slug: string, name: string, shortName?: string, officialLinks: Record<string, string>, editorial?: PartnerEditorial}} Partner */
/** @typedef {{title: string, description: string, image?: {src: string, alt: string, width: 1200, height: 630}}} CampaignSocial */
/** @typedef {{eyebrow: string, opening: string, story: string[], steps: string[], closing: string, appStoreUrl: string, social?: CampaignSocial}} CampaignLanding */
/** @typedef {{volume: string, wordmarks: {partner?: EditorialPhoto, closecut?: EditorialPhoto}}} CampaignTicket */
/** @typedef {{id: string, slug: string, name: string, tagline: string, partnerId: string, status: 'draft'|'live'|'archived', locale: string, localePath: string, brand: Record<string, string|number>, palette: Record<string, string>, landing?: CampaignLanding, ticket?: CampaignTicket}} Campaign */
/** @typedef {{welcome: string, reflectionPrompt: string, reflectionPlaceholder: string, result: string}} EditionExperience */
/** @typedef {{id: string, name: string, question: string, intent: 'remember'|'watchlist'|'together', color: string, experience: EditionExperience}} Edition */
/** @typedef {{name: string, address?: string, hours?: string, directionsUrl?: string}} LocationDetails */
/** @typedef {{id: string, partnerId: string, status: 'provisional'|'verified', details?: LocationDetails, preliminary?: LocationDetails & {googlePlaceId: string}}} Location */
/** @typedef {{campaignId: string, editionId: string, locationId: string, channel: 'qr'}} EntryPoint */
/** @typedef {{partner: Partner, campaign: Campaign, editions: Edition[], locations: Location[]}} CampaignConfig */

const segment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function requireText(value, label) {
  requireValue(typeof value === "string" && value.trim(), `Invalid ${label}`);
}

function requireSegment(value, label) {
  requireValue(typeof value === "string" && segment.test(value), `Invalid ${label}`);
}

function requireObject(value, label) {
  requireValue(value && typeof value === "object" && !Array.isArray(value), `Invalid ${label}`);
}

function validateRecords(records, label) {
  requireValue(Array.isArray(records), `Invalid ${label} list`);
  const ids = new Set();
  for (const record of records) {
    requireObject(record, label);
    requireSegment(record.id, `${label} ID`);
    requireValue(!ids.has(record.id), `Duplicate ${label} ID: ${record.id}`);
    ids.add(record.id);
  }
}

function requireHttps(destination, label) {
  const url = typeof destination === "string" && URL.canParse(destination) ? new URL(destination) : null;
  requireValue(url?.protocol === "https:" && destination.startsWith("https://")
    && !url.username && !url.password, `Invalid ${label}`);
}

function validatePartnerEditorial(editorial) {
  requireObject(editorial, "partner editorial");
  requireValue(typeof editorial.approved === "boolean", "Invalid editorial approval");
  for (const key of ["introduction", "history", "specialty"]) {
    if (editorial[key] !== undefined) requireText(editorial[key], key);
  }
  if (editorial.foundingYear !== undefined) {
    requireValue(Number.isInteger(editorial.foundingYear) && editorial.foundingYear >= 1000
      && editorial.foundingYear <= 9999, "Invalid founding year");
  }
  for (const key of ["photo", "wordmark"]) {
    const asset = editorial[key];
    if (asset === undefined) continue;
    requireObject(asset, key);
    requireValue(typeof asset.src === "string"
      && /^\/closecut\/assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:avif|webp|png|jpe?g)$/i.test(asset.src),
    `Invalid editorial asset path: ${key}`);
    requireText(asset.alt, `${key} alt`);
    requireValue([asset.width, asset.height].every(value => Number.isSafeInteger(value) && value > 0), `Invalid ${key} dimensions`);
  }
}

/** @param {CampaignConfig} config */
export function validateConfig(config) {
  requireObject(config, "configuration");
  const { partner, campaign, editions, locations } = config;
  for (const [label, record] of [["partner", partner], ["campaign", campaign]]) {
    requireObject(record, label);
    requireSegment(record.id, `${label} ID`);
    requireSegment(record.slug, `${label} slug`);
    requireText(record.name, `${label} name`);
  }

  requireValue(campaign.partnerId === partner.id, "Unknown campaign partner");
  if (partner.shortName !== undefined) requireText(partner.shortName, "partner short name");
  requireValue(["draft", "live", "archived"].includes(campaign.status), "Invalid campaign status");
  requireSegment(campaign.localePath, "locale path");
  requireValue(typeof campaign.locale === "string" && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(campaign.locale), "Invalid locale");
  requireText(campaign.tagline, "campaign tagline");
  if (campaign.ticket !== undefined) {
    const ticket = campaign.ticket;
    requireObject(ticket, "campaign ticket");
    requireText(ticket.volume, "ticket volume");
    requireObject(ticket.wordmarks, "ticket wordmarks");
    for (const key of ["partner", "closecut"]) {
      const mark = ticket.wordmarks[key];
      if (mark === undefined) continue;
      requireObject(mark, "ticket wordmark");
      requireValue(typeof mark.src === "string"
        && /^\/(?:_campaign-preview|closecut\/assets\/coffee-and-credits)\/assets\/brand\/[a-z0-9_-]+\.png$/.test(mark.src), "Invalid ticket wordmark path");
      requireText(mark.alt, "ticket wordmark alt");
      requireValue([mark.width, mark.height].every(value => Number.isSafeInteger(value) && value > 0), "Invalid ticket wordmark dimensions");
    }
  }
  if (campaign.landing !== undefined) {
    const landing = campaign.landing;
    requireObject(landing, "campaign landing");
    for (const key of ["eyebrow", "opening", "closing"]) requireText(landing[key], `landing ${key}`);
    for (const key of ["story", "steps"]) {
      requireValue(Array.isArray(landing[key]) && landing[key].length, `Invalid landing ${key}`);
      for (const item of landing[key]) requireText(item, `landing ${key} item`);
    }
    requireHttps(landing.appStoreUrl, "App Store destination");
    requireValue(new URL(landing.appStoreUrl).origin === "https://apps.apple.com", "Invalid App Store host");
    if (landing.social !== undefined) {
      const social = landing.social;
      requireObject(social, "campaign social metadata");
      requireText(social.title, "social title");
      requireText(social.description, "social description");
      if (social.image !== undefined) {
        requireObject(social.image, "social image");
        requireValue(typeof social.image.src === "string"
          && /^\/closecut\/assets\/social\/[a-z0-9_-]+\.(?:png|jpe?g|webp)$/i.test(social.image.src), "Invalid social image path");
        requireText(social.image.alt, "social image alt");
        requireValue(social.image.width === 1200 && social.image.height === 630, "Invalid social image size");
      }
    }
  }
  requireObject(campaign.brand, "campaign brand");
  for (const key of ["wordmark", "descriptor", "wordmarkFont", "descriptorFont"]) {
    requireText(campaign.brand[key], key);
  }
  for (const key of ["wordmarkWeight", "descriptorWeight"]) {
    requireValue(Number.isInteger(campaign.brand[key]) && campaign.brand[key] >= 100 && campaign.brand[key] <= 900, `Invalid ${key}`);
  }
  requireObject(campaign.palette, "campaign palette");
  for (const color of Object.values(campaign.palette)) {
    requireValue(typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color), "Invalid palette color");
  }

  if (partner.profileStory !== undefined) {
    requireObject(partner.profileStory, "partner profile story");
    for (const key of ["eyebrow", "headline", "lede", "people", "coffee", "community"]) {
      requireText(partner.profileStory[key], `partner profile ${key}`);
    }
  }
  requireObject(partner.officialLinks, "partner links");
  for (const [label, destination] of Object.entries(partner.officialLinks)) {
    requireHttps(destination, `partner destination: ${label}`);
  }
  if (partner.editorial !== undefined) validatePartnerEditorial(partner.editorial);

  validateRecords(editions, "edition");
  requireValue(editions.length > 0, "At least one edition is required");
  for (const edition of editions) {
    requireText(edition.name, "edition name");
    requireText(edition.question, "edition question");
    requireValue(["remember", "watchlist", "together"].includes(edition.intent), "Invalid edition intent");
    requireValue(typeof edition.color === "string" && Object.hasOwn(campaign.palette, edition.color), "Unknown edition color");
    requireObject(edition.experience, "edition experience");
    for (const key of ["welcome", "reflectionPrompt", "reflectionPlaceholder", "result"]) {
      requireText(edition.experience[key], `edition ${edition.id} ${key}`);
    }
  }
  validateRecords(locations, "location");
  for (const location of locations) {
    requireValue(location.partnerId === partner.id, "Unknown location partner");
    requireValue(["provisional", "verified"].includes(location.status), "Invalid location status");
    requireValue(campaign.status === "draft" || location.status === "verified", "A non-draft campaign cannot use provisional locations");
    if (location.status === "verified") requireObject(location.details, "verified location details");
    if (location.preliminary !== undefined) {
      requireValue(campaign.status === "draft" && location.status === "provisional", "Preliminary location is draft only");
      const preliminary = location.preliminary;
      requireObject(preliminary, "preliminary location");
      for (const key of ["name", "address", "hours"]) requireText(preliminary[key], `preliminary location ${key}`);
      requireValue(typeof preliminary.googlePlaceId === "string" && /^ChIJ[A-Za-z0-9_-]+$/.test(preliminary.googlePlaceId), "Invalid Google Place ID");
      requireValue(typeof preliminary.directionsUrl === "string" && /^https:\/\/maps\.app\.goo\.gl\/[A-Za-z0-9]+$/.test(preliminary.directionsUrl), "Invalid preliminary Maps link");
    }
    if (location.details !== undefined) {
      requireObject(location.details, "location details");
      requireText(location.details.name, "location name");
      for (const key of ["address", "hours"]) {
        if (location.details[key] !== undefined) requireText(location.details[key], `location ${key}`);
      }
      if (location.details.directionsUrl !== undefined) requireHttps(location.details.directionsUrl, "directions destination");
    }
  }
}
