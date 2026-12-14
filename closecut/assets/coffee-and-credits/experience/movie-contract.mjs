export const movieSearch = Object.freeze({
  path: "/v1/movies/search", locale: "es-MX", queryMin: 2, queryMax: 80, titleMax: 120,
  requestBytes: 1024, responseBytes: 8192, resultLimit: 8, firstYear: 1888, lastYear: 2100,
});

const controls = /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u;

export function normalizeQuery(value) {
  if (typeof value !== "string" || controls.test(value)) return null;
  const query = value.trim().normalize("NFC");
  const length = [...query].length;
  return length >= movieSearch.queryMin && length <= movieSearch.queryMax ? query : null;
}

export const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
export const isMovieId = value => Number.isSafeInteger(value) && value > 0;
export const isTicketYear = value => Number.isInteger(value) && value >= movieSearch.firstYear && value <= movieSearch.lastYear;

export function isCatalogTitle(value) {
  return typeof value === "string" && value.trim().length > 0 && [...value].length <= movieSearch.titleMax
    && !controls.test(value);
}

export function isSearchResponse(value) {
  return isRecord(value) && Object.keys(value).length === 1 && Array.isArray(value.results)
    && value.results.length <= movieSearch.resultLimit && value.results.every(row =>
      isRecord(row) && Object.keys(row).every(key => ["id", "title", "originalTitle", "year"].includes(key))
      && isMovieId(row.id) && isCatalogTitle(row.title) && (row.year === null || isTicketYear(row.year))
      && (!Object.hasOwn(row, "originalTitle") || isCatalogTitle(row.originalTitle)));
}

export { readBoundedJson, PayloadTooLarge } from "../bounded-json.mjs";
