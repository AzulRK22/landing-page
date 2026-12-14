import { isMovieId, movieSearch } from "./movie-contract.mjs";

export const limits = Object.freeze({ title: movieSearch.titleMax, reflection: 280, firstYear: movieSearch.firstYear, lastYear: movieSearch.lastYear });

export const countCharacters = value => [...value].length;

export function resolveEntry(config, { search = "", hash = "" } = {}) {
  if (config.entry.campaignId !== config.campaign.id) return null;
  if (config.entry.channel === "qr") {
    const edition = config.editions.find(item => item.id === config.entry.editionId);
    return edition && config.entry.locationId ? { edition, entry: config.entry } : null;
  }
  if (config.entry.channel !== "editorial") return null;
  const values = new URLSearchParams(search).getAll("edicion");
  const legacy = /^#edicion-([a-z0-9-]+)$/.exec(hash)?.[1];
  if (values.length > 1 || (legacy && values.length && legacy !== values[0])) return null;
  const edition = config.editions.find(item => item.id === (values[0] ?? legacy));
  if (!edition) return null;
  return { edition, entry: { campaignId: config.entry.campaignId, editionId: edition.id, locationId: null, channel: "editorial" } };
}

export function createState(entry) {
  return {
    schemaVersion: 1,
    campaignId: entry.campaignId,
    editionId: entry.editionId,
    locationId: entry.locationId,
    entryChannel: entry.channel,
    currentStep: "invitation",
    movie: null,
    reflection: "",
    ticketSnapshot: null,
  };
}

export function validateMovie(rawTitle, rawYear) {
  const title = rawTitle.trim();
  const year = rawYear.trim();
  const errors = {};
  if (!title) errors.title = "Escribe el título de la película.";
  else if (countCharacters(rawTitle) > limits.title) errors.title = `Usa hasta ${limits.title} caracteres en el título.`;
  if (year && (!/^[0-9]{4}$/.test(year) || Number(year) < limits.firstYear || Number(year) > limits.lastYear)) {
    errors.year = `Escribe un año de cuatro dígitos entre ${limits.firstYear} y ${limits.lastYear}, o deja el campo vacío.`;
  }
  return { errors, movie: { title, year: year ? Number(year) : null } };
}

export function start(state) {
  return state.currentStep === "invitation" ? { ...state, currentStep: "movie" } : state;
}

export function chooseMovie(state, rawTitle, rawYear, selection = null) {
  if (state.currentStep !== "movie") return { state, errors: {} };
  const { movie, errors } = validateMovie(rawTitle, rawYear);
  if (Object.keys(errors).length) return { state, errors };
  const fromCatalog = selection?.mode === "live" && isMovieId(selection.result?.id)
    && selection.result.title === movie.title && selection.result.year === movie.year;
  const choice = { ...movie, source: fromCatalog ? "tmdb" : "manual",
    ...(fromCatalog ? { catalogId: selection.result.id } : {}) };
  return { state: { ...state, movie: choice, currentStep: "reflection", ticketSnapshot: null }, errors };
}

export function writeReflection(state, value) {
  return state.currentStep === "reflection" ? { ...state, reflection: value } : state;
}

export function finish(state, { campaign, edition, brand }, { skipReflection = false } = {}) {
  if (state.currentStep !== "reflection" || !state.movie || edition.id !== state.editionId || campaign.id !== state.campaignId) {
    return { state, error: "Vuelve al paso anterior para revisar tu película." };
  }
  const reflection = skipReflection ? "" : state.reflection;
  if (countCharacters(reflection) > limits.reflection) {
    return { state, error: `Usa hasta ${limits.reflection} caracteres o continúa sin reflexión.` };
  }
  return {
    state: { ...state, reflection, currentStep: "ticket", ticketSnapshot: {
      schemaVersion: 1,
      campaign: { id: campaign.id, name: campaign.name, tagline: campaign.tagline, volume: campaign.volume },
      edition: { id: edition.id, name: edition.name, intent: edition.intent },
      palette: { espresso: campaign.palette.espresso, cream: campaign.palette.cream, edition: edition.color },
      movie: { title: state.movie.title, year: state.movie.year },
      reflection: reflection.trim() || null,
      result: edition.experience.result,
      brand: { ...brand },
    } },
    error: "",
  };
}

const previousStep = { movie: "invitation", reflection: "movie", ticket: "reflection" };

export function goBack(state) {
  const currentStep = previousStep[state.currentStep];
  return currentStep ? { ...state, currentStep, ticketSnapshot: null } : state;
}
