import assert from "node:assert/strict";
import fs from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { createSearchWorker, dailyLimit, projectResults, SearchQuota } from "../_campaign-services/movie-search/worker.mjs";
import { liveSearch, searchConfig, searchController } from "../_campaign-preview/experience/movie-search.mjs";
import { chooseMovie, createState, finish, start } from "../_campaign-preview/experience/state.mjs";
import { exportTicket } from "../_campaign-preview/experience/ticket-renderer.mjs";
import { buildPreview } from "./generate-closecut-campaigns.mjs";

const origin = "http://127.0.0.1:8765";
const endpoint = "http://127.0.0.1:8787/v1/movies/search";
const config = JSON.parse(fs.readFileSync(new URL("../closecut/campaigns/coffee-and-credits.json", import.meta.url)));
const mock = { SEARCH_MODE: "mock", SEARCH_ALLOWED_ORIGINS: origin };
const payload = { query: "café", locale: "es-MX" };
const deterministicFetch = () => { assert.fail("Unexpected upstream call"); };
const worker = createSearchWorker({ fetchUpstream: deterministicFetch });

function request({ body = payload, method = "POST", source = origin, contentType = "application/json", url = endpoint, extra = {} } = {}) {
  const headers = { Origin: source, "Content-Type": contentType, ...extra };
  return new Request(url, { method, headers, ...(method === "POST" && { body: typeof body === "string" ? body : JSON.stringify(body) }) });
}
const result = row => Response.json({ results: [row] });
const sample = { id: 12, title: "Título de prueba", original_title: "Test Title", release_date: "2000-02-29", adult: false,
  overview: "not exported", poster_path: "/not-in-contract.png", vote_average: 4 };
const syntheticAuthorization = Buffer.from("local-test-sentinel").toString("base64url");
function liveEnv(extra = {}) {
  return { SEARCH_MODE: "live", SEARCH_ALLOWED_ORIGINS: origin, TMDB_AUTHORIZED: "true",
    TMDB_READ_TOKEN: syntheticAuthorization, SEARCH_RATE_LIMIT: { limit: async () => ({ success: true }) },
    SEARCH_QUOTA: { getByName: () => ({ fetch: async () => new Response(null, { status: 204 }) }) }, ...extra };
}
const liveRequest = () => request({ extra: { "CF-Connecting-IP": "192.0.2.1", Cookie: "exclude=on", Referer: "https://example.test/ignore" } });

test("mock Worker validates method, exact origin, endpoint, content type and OPTIONS", async () => {
  for (const [req, status] of [
    [request({ method: "GET" }), 405],
    [request({ source: origin + ".evil.test" }), 403],
    [request({ contentType: "text/plain" }), 415],
    [request({ url: endpoint + "?url=example.test" }), 404],
    [request({ url: "https://example.test/v1/movies/search" }), 503],
    [request({ method: "OPTIONS", extra: { "Access-Control-Request-Method": "DELETE" } }), 400],
  ]) assert.equal((await worker.fetch(req, mock)).status, status);
  const allowed = await worker.fetch(request({ method: "OPTIONS", extra: { "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "content-type" } }), mock);
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(allowed.headers.get("Access-Control-Allow-Credentials"), null);
  assert.equal(allowed.headers.get("Access-Control-Allow-Methods"), "POST");
});

test("mock caps request bytes including streams and validates strict schema, locale, query and JSON", async () => {
  for (const body of ["{", { ...payload, locale: "en-US" }, { ...payload, movieTitle: "sensitive" },
    { ...payload, query: "a" }, { ...payload, query: "😀".repeat(81) },
    { ...payload, query: "café\0" }, { ...payload, query: false }, [], { query: "al" }]) {
    assert.equal((await worker.fetch(request({ body }), mock)).status, 400);
  }
  assert.equal((await worker.fetch(request({ body: "x".repeat(1025) }), mock)).status, 413);
  const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(1025)); c.close(); } });
  const streamed = new Request(endpoint, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
    body: stream, duplex: "half" });
  assert.equal((await worker.fetch(streamed, mock)).status, 413);
  const response = await worker.fetch(request({ body: { ...payload, query: "  cafe\u0301 " } }), mock);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal((await response.json()).results.length, 2);
  assert.deepEqual(await (await worker.fetch(request({ body: { ...payload, query: "sin coincidencias" } }), mock)).json(), { results: [] });
  assert.equal((await worker.fetch(request({ body: { ...payload, query: "error" } }), mock)).status, 502);
});

test("live fails closed without mode, authorization, token, controls or trusted IP", async () => {
  for (const environment of [{}, { TMDB_AUTHORIZED: "false" }, { SEARCH_MODE: "disabled" },
    { TMDB_READ_TOKEN: "" }, { SEARCH_RATE_LIMIT: null }, { SEARCH_QUOTA: null }]) {
    const env = Object.keys(environment).length ? liveEnv(environment) : { SEARCH_ALLOWED_ORIGINS: origin };
    assert.equal((await worker.fetch(liveRequest(), env)).status, 503);
  }
  assert.equal((await worker.fetch(request(), liveEnv())).status, 503);
  const overLimit = await worker.fetch(liveRequest(), liveEnv({ SEARCH_RATE_LIMIT: { limit: async () => ({ success: false }) } }));
  assert.equal(overLimit.status, 429);
  const outOfQuota = await worker.fetch(liveRequest(), liveEnv({ SEARCH_QUOTA: { getByName: () => ({
    fetch: async () => new Response(null, { status: 429, headers: { "Retry-After": "720" } }),
  }) } }));
  assert.equal(outOfQuota.status, 429);
  assert.equal(outOfQuota.headers.get("Retry-After"), "720");
});

test("live forwards only the explicit term and fixed TMDB options, then projects validated minimal results", async () => {
  const testWorker = createSearchWorker({ fetchUpstream: async (url, options) => {
    assert.equal(url.origin + url.pathname, "https://api.themoviedb.org/3/search/movie");
    assert.deepEqual(Object.fromEntries(url.searchParams), { query: "café", language: "es-MX", include_adult: "false", page: "1" });
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.deepEqual(options.headers, { Authorization: `Bearer ${syntheticAuthorization}`, Accept: "application/json" });
    return result(sample);
  } });
  const response = await testWorker.fetch(liveRequest(), liveEnv());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { results: [{ id: 12, title: sample.title, originalTitle: sample.original_title, year: 2000 }] });
  const projected = projectResults({ results: [
    { ...sample, adult: true }, ...Array.from({length: 17}, (_, id) => ({ ...sample, id: id + 1, release_date: "" })),
  ] });
  assert.equal(projected.results.length, 8);
  assert.equal(projected.results[0].year, null);
});

test("maps upstream auth, 429, 5xx, invalid rows, redirect and timeout without leaking details", async () => {
  for (const [response, expected] of [
    [new Response(null, { status: 401 }), 503],
    [new Response(null, { status: 403 }), 503],
    [new Response(null, { status: 429, headers: { "Retry-After": "bogus" } }), 429],
    [new Response("private failure", { status: 503 }), 502],
    [Response.redirect("https://example.test/"), 502],
    [result({ ...sample, id: "12" }), 502],
    [result({ ...sample, adult: undefined }), 502],
    [result({ ...sample, release_date: "2001-02-29" }), 502],
    [Response.json({ results: "not an array" }), 502],
  ]) {
    const tester = createSearchWorker({ fetchUpstream: async () => response });
    const res = await tester.fetch(liveRequest(), liveEnv());
    assert.equal(res.status, expected);
    if (expected === 429) assert.equal(res.headers.get("Retry-After"), "60");
    assert.doesNotMatch(await res.text(), /private failure|café|example.test/);
  }
  const timeout = createSearchWorker({ upstreamTimeoutMs: 10,
    fetchUpstream: (_, { signal }) => delay(100, null, { signal }) });
  assert.equal((await timeout.fetch(liveRequest(), liveEnv())).status, 504);
});

test("quota coordinator reserves one global daily counter and rejects when exhausted", async () => {
  let writes = 0;
  let counter = { day: new Date().toISOString().slice(0, 10), count: dailyLimit - 1 };
  const storage = { transaction: callback => callback({ get: async () => counter,
    put: async (key, value) => { assert.equal(key, "current"); writes++; counter = value; } }) };
  const coordinator = new SearchQuota({ storage });
  const call = () => coordinator.fetch(new Request("https://quota.invalid/reserve", { method: "POST" }));
  assert.equal((await call()).status, 204);
  assert.equal((await call()).status, 429);
  assert.equal(writes, 1);
  assert.deepEqual(Object.keys(counter), ["day", "count"]);
  counter = { day: "2000-01-01", count: dailyLimit };
  assert.equal((await call()).status, 204);
  assert.equal(counter.count, 1);
});

test("feature flags default closed; local mock cannot be selected on the public host or path", () => {
  const local = "http://localhost:8765/_campaign-preview/generated/closecut/";
  assert.equal(searchConfig(new URL(local)).mode, "disabled");
  assert.equal(searchConfig(new URL(local + "?catalogo=mock")).mode, "mock");
  assert.equal(searchConfig(new URL(local + "?catalogo=mock&catalogo=mock")).mode, "disabled");
  assert.equal(searchConfig(new URL(local + "?catalogo=live")).mode, "disabled");
  assert.equal(searchConfig(new URL("https://www.azulrk.com/_campaign-preview/generated/?catalogo=mock")).mode, "disabled");
  assert.equal(searchConfig(new URL("http://localhost:8765/closecut/?catalogo=mock")).mode, "disabled");
  const live = { mode: "live", authorized: true, endpoint: "https://api.example.test/v1/movies/search" };
  assert.equal(searchConfig(new URL("https://www.azulrk.com"), { ...live, authorized: false }).mode, "disabled");
  assert.equal(searchConfig(new URL("https://www.azulrk.com"), live).mode, "live");
});

test("live client request contains only the term and locale and refuses invalid wire responses", async () => {
  const search = liveSearch("https://api.example.test/v1/movies/search", async (_, { body, credentials, referrerPolicy }) => {
    assert.deepEqual(JSON.parse(body), payload);
    assert.equal(credentials, "omit");
    assert.equal(referrerPolicy, "no-referrer");
    return Response.json({ results: [{ id: 12, title: "Film", year: 2000 }] });
  });
  assert.equal((await search("café")).results[0].id, 12);
  await assert.rejects(liveSearch("unused", async () => Response.json({ results: [{ id: 12, title: "Film", year: 2000, poster: "x" }] }))("café"));
});

test("typing debounces, aborts stale requests, ignores late responses, and offers timeout/empty recovery", async () => {
  const states = [];
  const jobs = [];
  const flow = searchController({
    notify: ({ state }) => states.push(state), timeoutMs: 25, debounceMs: 12,
    provider: (query, signal) => new Promise(resolve => jobs.push({ query, signal, resolve })),
  });
  flow.search("café");
  flow.search("café largo");
  assert.deepEqual(jobs, []);
  await delay(15);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].query, "café largo");
  flow.search("lluvia", { immediate: true });
  assert.equal(jobs[0].signal.aborted, true);
  jobs[0].resolve({ results: [{ id: 1, title: "Obsoleto", year: null }] });
  jobs[1].resolve({ results: [] });
  await delay(0);
  assert.equal(states.at(-1), "empty");
  assert.ok(!states.includes("results"));
  flow.search("cafe", { immediate: true });
  await delay(32);
  assert.equal(jobs[2].signal.aborted, true);
  assert.equal(states.at(-1), "error");
  flow.search("cafe", { immediate: true });
  flow.cancel();
  jobs[3].resolve({ results: [] });
  await delay(0);
  assert.equal(states.at(-1), "loading");
});

test("selecting a catalog movie retains provenance only in memory and keeps M5 export compatible", () => {
  const edition = { ...config.editions[0], color: config.campaign.palette.nostalgia };
  const context = { campaign: config.campaign, edition, brand: { partner: "Partner", closecut: "CloseCut" } };
  const initial = start(createState({ campaignId: config.campaign.id, editionId: edition.id, locationId: null, channel: "editorial" }));
  const selection = { result: { id: 76543, title: "Película sintética", year: 2004 }, mode: "live" };
  const state = chooseMovie(initial, selection.result.title, "2004", selection).state;
  assert.deepEqual(state.movie, { title: "Película sintética", year: 2004, source: "tmdb", catalogId: 76543 });
  const ticket = finish(state, context).state.ticketSnapshot;
  assert.equal(ticket.schemaVersion, 1);
  assert.deepEqual(exportTicket(ticket, "story").ticket.movie, { title: "Película sintética", year: 2004 });
  for (const mode of ["live", "mock"]) {
    assert.equal(chooseMovie(initial, selection.result.title, "", { ...selection, mode }).state.movie.source, "manual");
  }
  assert.equal(chooseMovie(initial, selection.result.title, "2004", { ...selection, mode: "mock" }).state.movie.source, "manual");
});

test("Pages and Git exclude Worker and private inputs; generator includes no live endpoint or token", () => {
  const read = path => fs.readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const pages = read("_config.yml");
  const ignore = read(".gitignore");
  assert.match(pages, /^  - _campaign-services$/m);
  assert.match(pages, /^  - _campaign-preview$/m);
  for (const item of [".env*", ".dev.vars*", "wrangler.local.toml"]) {
    assert.ok(pages.includes("  - " + item));
    assert.ok(ignore.split("\n").includes(item));
  }
  const example = read("_campaign-services/movie-search/wrangler.example.toml");
  assert.match(example, /^SEARCH_MODE = "disabled"$/m);
  assert.match(example, /^TMDB_AUTHORIZED = "false"$/m);
  assert.doesNotMatch(example, /TMDB_READ_TOKEN|observability.*true/);
  for (const page of buildPreview([config]).values()) {
    assert.doesNotMatch(page, /TMDB_READ_TOKEN|api\.themoviedb\.org|_campaign-services/);
  }
});
