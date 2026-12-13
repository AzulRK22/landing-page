import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { acceptedEvent, dailyWriteLimit, incrementArgs, incrementSQL, retentionCutoff } from "../_campaign-services/metrics/data.mjs";
import { exportCsv, importDistribution, initialize, purgeExpired } from "../_campaign-services/metrics/admin.mjs";
import { metricsWorker } from "../_campaign-services/metrics/worker.mjs";
import { createMetrics, liveTransport, metricsConfig } from "../_campaign-preview/metrics/client.mjs";
import { validEventContext } from "../_campaign-preview/metrics/contract.mjs";
import { buildPreview } from "./generate-closecut-campaigns.mjs";

const root = "http://127.0.0.1:8765";
const endpoint = "http://127.0.0.1:8787/v1/events";
const campaignId = "coffee-and-credits";
const qr = {
  campaign_id: campaignId, edition_id: "001", location_id: "centro", entry_channel: "qr",
  event_type: "qr_landing_view", destination_location_id: null,
};
const editorial = { ...qr, edition_id: null, location_id: null, entry_channel: "editorial", event_type: "campaign_view" };
const worker = metricsWorker({ clock: () => new Date("2026-12-13T01:25:00Z") });
const day = "2026-12-13";

function localDatabase(t) {
  const db = new DatabaseSync(":memory:");
  initialize(db);
  t.after(() => db.close());
  return db;
}

function d1(db) {
  return { prepare: sql => ({ bind: (...args) => ({ run: async () => ({
    success: true, meta: db.prepare(sql).run(...args),
  }) }) }) };
}

function request({ body = qr, method = "POST", origin = root, type = "application/json", url = endpoint, headers = {} } = {}) {
  return new Request(url, { method, headers: { Origin: origin, "Content-Type": type, ...headers },
    ...(method === "POST" && { body: typeof body === "string" ? body : JSON.stringify(body) }) });
}
const mock = db => ({ METRICS_MODE: "mock", METRICS_ALLOWED_ORIGINS: root, METRICS_DB: d1(db) });
const liveOrigin = "https://www.azulrk.com";
const liveRequest = () => request({ url: "https://metrics.example.test/v1/events", origin: liveOrigin,
  headers: { "CF-Connecting-IP": "192.0.2.1" } });

test("taxonomy rejects unknown fields, bad IDs and invalid contextual combinations", () => {
  assert.ok(acceptedEvent(qr));
  assert.ok(acceptedEvent(editorial));
  assert.ok(acceptedEvent({ ...editorial, entry_channel: "partner", event_type: "partner_instagram_clicked" }));
  assert.ok(acceptedEvent({ ...editorial, entry_channel: "homepage", event_type: "partner_profile_clicked" }));
  assert.ok(acceptedEvent({ ...editorial, edition_id: "006", event_type: "ticket_share_clicked" }));
  for (const value of [
    { ...qr, event_type: "installation" }, { ...qr, campaign_id: "otro" }, { ...qr, edition_id: "1" },
    { ...qr, location_id: "desconocida" }, { ...qr, edition_id: null }, { ...qr, location_id: null },
    { ...qr, title: "sintético" }, { ...qr, day: "2026-12-12" }, { ...qr, destination_location_id: "centro" },
    { ...qr, event_type: "campaign_view" }, { ...editorial, event_type: "ticket_created" },
    { ...editorial, location_id: "centro" }, { ...editorial, edition_id: "" },
    { ...editorial, event_type: "partner_directions_clicked", destination_location_id: "centro" },
  ]) assert.equal(acceptedEvent(value), false, JSON.stringify(value));
  // Distinguish the shape from approval; neither pilot destination is approved yet.
  assert.ok(validEventContext({ ...qr, event_type: "partner_directions_clicked", destination_location_id: "campestre" }));
  assert.ok(!acceptedEvent({ ...qr, event_type: "partner_directions_clicked", destination_location_id: "campestre" }));
});

test("HTTP validates CORS, preflight, path, method, JSON shape and bytes before writing", async t => {
  const db = localDatabase(t);
  const env = mock(db);
  for (const [input, status] of [
    [request({ method: "GET" }), 405],
    [request({ url: endpoint + "/report" }), 404],
    [request({ url: endpoint + "?admin=1" }), 404],
    [request({ url: "https://mock.test/v1/events" }), 503],
    [request({ origin: root + ".example.test" }), 403],
    [request({ type: "text/plain" }), 415],
    [request({ body: "✦".repeat(200) }), 413],
    [request({ body: "{" }), 400],
    [request({ body: { ...qr, reflection: "not accepted" } }), 400],
    [request({ method: "OPTIONS", headers: { "Access-Control-Request-Method": "DELETE" } }), 400],
  ]) assert.equal((await worker.fetch(input, env)).status, status);
  const allowed = await worker.fetch(request({ method: "OPTIONS", headers: {
    "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type",
  } }), env);
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), root);
  assert.equal(allowed.headers.get("Access-Control-Allow-Credentials"), null);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM daily_metrics").get().n, 0);
});

test("D1 SQL increments existing rows atomically and groups absent dimensions on a server UTC day", async t => {
  const db = localDatabase(t);
  const responses = await Promise.all(Array.from({ length: 8 }, () => worker.fetch(request({ body: editorial }), mock(db))));
  assert.ok(responses.every(response => response.status === 204));
  assert.equal((await worker.fetch(request(), mock(db))).status, 204);
  const rows = db.prepare("SELECT * FROM daily_metrics ORDER BY event_type").all();
  assert.equal(rows.length, 2);
  assert.equal(rows[0].count, 8);
  assert.equal(rows[0].day, day);
  for (const key of ["edition_id", "location_id", "destination_location_id"]) assert.equal(rows[0][key], "");
  assert.equal(rows[1].location_id, "centro");
  // The same key once a different day isn't a duplicate row for the earlier day.
  db.prepare(incrementSQL).run(...incrementArgs("2026-12-14", editorial));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM daily_metrics").get().n, 3);
});

test("live requires approval and bindings, blocks regional limits and enforces a global daily write ceiling", async t => {
  const db = localDatabase(t);
  let allowed = false;
  const env = { METRICS_MODE: "live", METRICS_APPROVED: "true", METRICS_ALLOWED_ORIGINS: liveOrigin,
    METRICS_DB: d1(db), METRICS_RATE_LIMIT: { limit: async ({ key }) => {
      assert.equal(key, "192.0.2.1");
      return { success: allowed };
    } } };
  for (const overrides of [{ METRICS_APPROVED: "false" }, { METRICS_RATE_LIMIT: null },
    { METRICS_DB: null }, { METRICS_MODE: "disabled" }]) {
    assert.equal((await worker.fetch(liveRequest(), { ...env, ...overrides })).status, 503);
  }
  assert.equal((await worker.fetch(liveRequest(), env)).status, 429);
  allowed = true;
  assert.equal((await worker.fetch(liveRequest(), env)).status, 204);
  db.prepare("UPDATE daily_metrics SET count = ?").run(dailyWriteLimit - 1);
  const responses = await Promise.all([worker.fetch(liveRequest(), env), worker.fetch(liveRequest(), env)]);
  assert.deepEqual(responses.map(response => response.status).sort(), [204, 429]);
  assert.equal(db.prepare("SELECT count FROM daily_metrics").get().count, dailyWriteLimit);
  assert.equal(responses.find(response => response.status === 429).headers.get("Retry-After"), "81300");
  assert.equal((await worker.fetch(liveRequest(), { ...env, METRICS_DB: { prepare() { throw Error("private"); } } })).status, 503);
});

test("retention computes an inclusive 90-day window and purges only web counters after dry run", t => {
  const db = localDatabase(t);
  assert.equal(retentionCutoff("2026-12-13"), "2026-09-15");
  for (const date of ["2026-09-14", "2026-09-15", day]) db.prepare(incrementSQL).run(...incrementArgs(date, qr));
  const report = purgeExpired(db, day);
  assert.deepEqual(report, { cutoff: "2026-09-15", rows: 1 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM daily_metrics").get().n, 3);
  assert.equal(purgeExpired(db, day, { dryRun: false }).rows, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM daily_metrics").get().n, 2);
  assert.throws(() => retentionCutoff("2026-02-29"), /Invalid retention/);
});

test("operator distribution import is validated and idempotent; reports are scoped and not public", async t => {
  const db = localDatabase(t);
  const head = "day,campaign_id,location_id,edition_id,printed,available,distributed\n";
  const row = "2026-12-12,coffee-and-credits,centro,001,100,20,80";
  const other = "2026-12-12,coffee-and-credits,campestre,002,40,25,12";
  const date = { today: day };
  assert.equal(importDistribution(db, head + row + "\n" + other + "\n", date), 2);
  importDistribution(db, head + row, date);
  assert.equal(db.prepare("SELECT SUM(distributed) AS n FROM physical_distribution").get().n, 92);
  for (const bad of [row + "\n" + row, row.replace(",001,", ",999,"), row.replace(",20,80", ",90,80"),
    row.replace("2026-12-12", "2026-12-14"), row.replace("centro", "=FORMULA"), row.replace(",80", ",-1")]) {
    assert.throws(() => importDistribution(db, head + bad, date), /Invalid distribution row/);
  }
  const range = { from: "2026-12-01", to: day, location: "centro" };
  assert.equal(exportCsv(db, "distribution", range), head + row + "\n");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM daily_metrics").get().n, 0);
  db.prepare(incrementSQL).run(...incrementArgs(day, qr));
  assert.match(exportCsv(db, "metrics", range), /2026-12-13,coffee-and-credits,centro,001,qr,qr_landing_view,,1/);
  assert.throws(() => exportCsv(db, "sqlite_schema", range), /Invalid report/);
  assert.equal((await worker.fetch(request({ url: endpoint + "/report" }), mock(db))).status, 404);
});

test("client emits only allowlisted scalars and has document / draft dedup without blocking on failures", async () => {
  const context = { campaignId, editionId: "001", locationId: "centro", channel: "qr",
    ticketSnapshot: { reflection: "private" }, query: "private" };
  const rows = [];
  const send = payload => { rows.push(payload); return Promise.reject(new Error("simulated failure")); };
  createMetrics(context, undefined, send).emit("qr_landing_view");
  assert.equal(rows.length, 0);
  const metrics = createMetrics(context, { mode: "mock" }, send);
  for (let i = 0; i < 2; i++) {
    metrics.emit("qr_landing_view");
    metrics.emit("experience_started");
    metrics.emit("movie_selected");
    metrics.emit("ticket_created");
    metrics.emit("ticket_downloaded");
  }
  metrics.emit("not_an_event");
  metrics.emit("ticket_share_clicked", { private: true });
  metrics.resetDraft();
  metrics.emit("experience_started");
  metrics.emit("qr_landing_view");
  await Promise.resolve();
  assert.deepEqual(rows.map(row => row.event_type), [
    "qr_landing_view", "experience_started", "movie_selected", "ticket_created", "ticket_downloaded",
    "ticket_downloaded", "experience_started",
  ]);
  assert.deepEqual(rows[0], qr);
  assert.doesNotMatch(JSON.stringify(rows), /private|snapshot|query/i);
});

test("mock is local, live requires reviewed config and permission; transport omits credentials and referrer", async () => {
  const url = new URL("http://127.0.0.1:8765/_campaign-preview/generated/closecut/?metricas=mock");
  assert.equal(metricsConfig(url).mode, "mock");
  for (const path of ["https://www.azulrk.com/_campaign-preview/generated/closecut/?metricas=mock",
    "http://localhost:8765/closecut/?metricas=mock", "http://localhost:8765/_campaign-preview/generated/?metricas=live",
    "http://localhost:8765/_campaign-preview/generated/?metricas=mock&metricas=mock"]) {
    assert.equal(metricsConfig(new URL(path)).mode, "disabled");
  }
  const context = { campaignId, editionId: "001", locationId: "centro", channel: "qr" };
  let consent = false;
  const live = metricsConfig(url, { mode: "live", endpoint: "https://metrics.example.test/v1/events",
    approved: true, maySend: () => consent });
  let sent = 0;
  const metrics = createMetrics(context, live, liveTransport(live.endpoint, (_, options) => {
    sent++;
    assert.deepEqual(JSON.parse(options.body), qr);
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(options.keepalive, true);
  }));
  metrics.emit("qr_landing_view");
  consent = true;
  metrics.emit("qr_landing_view");
  metrics.emit("qr_landing_view");
  assert.equal(sent, 1);
});

test("public build boundaries exclude SQL, bindings and operator assets; previews keep connect-src none", () => {
  const read = relative => fs.readFileSync(new URL("../" + relative, import.meta.url), "utf8");
  const pages = read("_config.yml");
  assert.match(pages, /^  - _campaign-services$/m);
  assert.match(pages, /^  - _campaign-preview$/m);
  assert.match(read(".gitignore"), /^_campaign-services\/metrics\/\.local\/$/m);
  assert.match(read("_campaign-services/metrics/wrangler.example.toml"), /^METRICS_MODE = "disabled"$/m);
  const config = JSON.parse(read("closecut/campaigns/coffee-and-credits.json"));
  const files = buildPreview([config]);
  for (const html of files.values()) assert.doesNotMatch(html, /METRICS_DB|\.local\/|_campaign-services|api\.themoviedb/);
  const landing = files.get("closecut/es/coffee-and-credits/index.html");
  assert.match(landing, /connect-src 'none'/);
  assert.match(landing, /data-metric-channel="editorial"/);
  const profile = files.get("closecut/es/collaborations/samperios/index.html");
  assert.match(profile, /data-metric-channel="partner"/);
  assert.doesNotMatch(read("closecut/index.html"), /_campaign-preview\/metrics/);
});
