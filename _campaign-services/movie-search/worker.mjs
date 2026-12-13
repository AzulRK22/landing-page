import { isRecord, isMovieId, isCatalogTitle, isTicketYear, movieSearch, normalizeQuery,
  readBoundedJson, PayloadTooLarge } from "../../_campaign-preview/experience/movie-contract.mjs";
import { mockResults } from "../../_campaign-preview/experience/movie-mock.mjs";

const jsonType = /^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/i;
const tmdbURL = "https://api.themoviedb.org/3/search/movie";
const upstreamBytes = 128 * 1024;
export const dailyLimit = 2000;

function parseInput(value) {
  if (!isRecord(value) || Object.keys(value).length !== 2 || value.locale !== movieSearch.locale) return null;
  return normalizeQuery(value.query);
}

function parseYear(releaseDate) {
  if (releaseDate === "" || releaseDate === undefined || releaseDate === null) return null;
  if (typeof releaseDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) throw new Error();
  const date = new Date(releaseDate);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== releaseDate) throw new Error();
  const year = date.getUTCFullYear();
  return isTicketYear(year) ? year : null;
}

export function projectResults(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.results) || payload.results.length > 20) throw new Error();
  const results = [];
  for (const row of payload.results) {
    if (!isRecord(row) || typeof row.adult !== "boolean" || !isMovieId(row.id) || !isCatalogTitle(row.title)
      || (row.original_title !== undefined && row.original_title !== "" && !isCatalogTitle(row.original_title))) throw new Error();
    const year = parseYear(row.release_date);
    if (row.adult || results.some(movie => movie.id === row.id) || results.length === movieSearch.resultLimit) continue;
    const title = row.title.trim();
    const originalTitle = row.original_title?.trim();
    results.push({ id: row.id, title, ...(originalTitle && originalTitle !== title ? { originalTitle } : {}), year });
  }
  return { results };
}

function limitedRetry(value) {
  return typeof value === "string" && /^[1-9]\d{0,4}$/.test(value) && Number(value) <= 86400 ? value : "60";
}

function quotaResponse(status) {
  return new Response(null, { status, headers: status === 429 ? { "Retry-After": "60" } : {} });
}

// One named SQLite-backed Durable Object; no query, IP, history or per-user key.
export class SearchQuota {
  constructor(ctx) { this.storage = ctx.storage; }

  async fetch(request) {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/reserve") return quotaResponse(404);
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const allowed = await this.storage.transaction(async tx => {
      const counter = await tx.get("current");
      const count = counter?.day === day ? counter.count : 0;
      if (count >= dailyLimit) return false;
      await tx.put("current", { day, count: count + 1 });
      return true;
    });
    if (allowed) return quotaResponse(204);
    const tomorrow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    return new Response(null, { status: 429, headers: { "Retry-After": String(Math.ceil((tomorrow - now.getTime()) / 1000)) } });
  }
}

export function createSearchWorker({ fetchUpstream = (...args) => fetch(...args), upstreamTimeoutMs = 2000 } = {}) {
  return {
    async fetch(request, env) {
      const origin = request.headers.get("Origin");
      const origins = (env.SEARCH_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean);
      const headers = new Headers({
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Vary": "Origin",
      });
      const send = (status, body, extra = {}) => new Response(status === 204 ? null : JSON.stringify(body), {
        status, headers: { ...Object.fromEntries(headers), ...extra },
      });
      const error = (status, code, extra) => send(status, { error: code }, extra);
      const url = new URL(request.url);
      if (url.pathname !== movieSearch.path || url.search) return error(404, "not_found");
      if (!origin || !origins.includes(origin)) return error(403, "origin_not_allowed");
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Expose-Headers", "Retry-After");

      if (request.method === "OPTIONS") {
        headers.set("Vary", "Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
        if (request.headers.get("Access-Control-Request-Method") !== "POST"
          || (request.headers.get("Access-Control-Request-Headers") ?? "").trim().toLowerCase() !== "content-type") {
          return error(400, "preflight_invalid");
        }
        return send(204, null, {
          "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "600",
        });
      }
      if (request.method !== "POST") return error(405, "method_not_allowed", { "Allow": "POST, OPTIONS" });
      if (!jsonType.test(request.headers.get("Content-Type") ?? "")) return error(415, "unsupported_media_type");

      const mock = env.SEARCH_MODE === "mock" && /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin)
        && ["127.0.0.1", "localhost"].includes(url.hostname);
      const token = env.TMDB_READ_TOKEN;
      if (!mock && (env.SEARCH_MODE !== "live" || env.TMDB_AUTHORIZED !== "true"
        || typeof token !== "string" || !/^[A-Za-z0-9._-]+$/.test(token)
        || typeof env.SEARCH_RATE_LIMIT?.limit !== "function" || typeof env.SEARCH_QUOTA?.getByName !== "function")) {
        return error(503, "search_unavailable");
      }

      let query;
      try { query = parseInput(await readBoundedJson(request, movieSearch.requestBytes)); }
      catch (failure) {
        return failure instanceof PayloadTooLarge ? error(413, "payload_too_large") : error(400, "invalid_request");
      }
      if (!query) return error(400, "invalid_request");

      if (mock) {
        try { return send(200, mockResults(query)); }
        catch { return error(502, "upstream_failure"); }
      }

      try {
        const key = request.headers.get("CF-Connecting-IP");
        if (!key) return error(503, "search_unavailable");
        if (!(await env.SEARCH_RATE_LIMIT.limit({ key })).success) return error(429, "rate_limited", { "Retry-After": "60" });
        const quota = await env.SEARCH_QUOTA.getByName("movie-search-global").fetch("https://quota.invalid/reserve", { method: "POST" });
        if (quota.status === 429) return error(429, "quota_exhausted", { "Retry-After": limitedRetry(quota.headers.get("Retry-After")) });
        if (quota.status !== 204) return error(503, "search_unavailable");
      } catch {
        return error(503, "search_unavailable");
      }

      const target = new URL(tmdbURL);
      target.search = new URLSearchParams({ query, language: movieSearch.locale, include_adult: "false", page: "1" });
      const signal = AbortSignal.timeout(upstreamTimeoutMs);
      try {
        const upstream = await fetchUpstream(target, {
          method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          redirect: "error", cache: "no-store", signal,
        });
        if ([401, 403].includes(upstream.status)) return error(503, "search_unavailable");
        if (upstream.status === 429) return error(429, "upstream_limited", { "Retry-After": limitedRetry(upstream.headers.get("Retry-After")) });
        if (!upstream.ok || !jsonType.test(upstream.headers.get("Content-Type") ?? "")) return error(502, "upstream_failure");
        return send(200, projectResults(await readBoundedJson(upstream, upstreamBytes)));
      } catch {
        return signal.aborted ? error(504, "upstream_timeout") : error(502, "upstream_failure");
      }
    },
  };
}

export default createSearchWorker();
