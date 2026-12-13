import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { buildPreview } from "./generate-closecut-campaigns.mjs";
import { chooseMovie, countCharacters, createState, finish, goBack, limits, resolveEntry, start,
  validateMovie, writeReflection } from "../_campaign-preview/experience/state.mjs";

const config = JSON.parse(fs.readFileSync(new URL("../closecut/campaigns/coffee-and-credits.json", import.meta.url)));
const generated = buildPreview([config]);
const manifest = JSON.parse(generated.get("routes.json"));
const editorialPath = "closecut/es/coffee-and-credits/experiencia/index.html";

function embedded(html) {
  return JSON.parse(html.match(/id="ccx-config">([^<]+)<\/script>/)[1]);
}

const editorialConfig = embedded(generated.get(editorialPath));

test("all twelve physical pages bind their exact edition and location without URL overrides", () => {
  const physical = manifest.routes.filter(route => route.kind === "qr");
  assert.equal(physical.length, 12);
  for (const route of physical) {
    const page = generated.get(route.route.slice(1) + "index.html");
    const data = embedded(page);
    assert.deepEqual(data.entry, route.entryPoint);
    assert.equal(data.editions.length, 1);
    const { edition, entry } = resolveEntry(data, { search: "?edicion=invalid&locationId=fake", hash: "#edicion-001" });
    assert.equal(edition.id, entry.editionId);
    assert.ok(page.includes('id="ccx-question" data-focus tabindex="-1">' + edition.question));
    assert.match(page, /activa JavaScript/);
    const branch = config.locations.find(location => location.id === entry.locationId);
    const otherBranch = config.locations.find(location => location.id !== entry.locationId);
    assert.ok(page.includes(branch.preliminary.directionsUrl));
    assert.ok(page.includes(branch.preliminary.name));
    assert.ok(page.includes("pendientes de aprobación del propietario"));
    assert.ok(!page.includes(otherBranch.preliminary.directionsUrl));
  }
});

test("all six editorial variants resolve with no location; malformed, missing and duplicate IDs never default", () => {
  for (const edition of config.editions) {
    const result = resolveEntry(editorialConfig, { search: "?edicion=" + edition.id + "&locationId=centro" });
    assert.equal(result.entry.editionId, edition.id);
    assert.equal(result.entry.campaignId, config.campaign.id);
    assert.equal(result.entry.locationId, null);
    assert.equal(result.entry.channel, "editorial");
    assert.equal(resolveEntry(editorialConfig, { hash: "#edicion-" + edition.id }).edition.id, edition.id);
  }
  for (const search of ["", "?edicion=", "?edicion=999", "?edicion=001&edicion=002", "?edicion=001&edicion=001", "?edicion=%3Cscript%3E"]) {
    assert.equal(resolveEntry(editorialConfig, { search }), null);
  }
  assert.equal(resolveEntry(editorialConfig, { search: "?edicion=001", hash: "#edicion-002" }), null);
  assert.equal(resolveEntry({ ...editorialConfig, entry: { ...editorialConfig.entry, campaignId: "wrong" } }), null);
});

test("movie limits, optional year and four-digit boundaries", () => {
  assert.ok(validateMovie("   ", "").errors.title);
  assert.ok(validateMovie("😀".repeat(limits.title + 1), "").errors.title);
  assert.equal(countCharacters("😀".repeat(limits.title)), limits.title);
  assert.deepEqual(validateMovie("  Amélie  ", " ").movie, { title: "Amélie", year: null });
  for (const year of ["1888", "2100", "2001"]) assert.deepEqual(validateMovie("Película", year).errors, {});
  for (const year of ["1887", "2101", "002", "2e03", "20.1", "-203", "２０２６"]) assert.ok(validateMovie("Película", year).errors.year);
});

test("edit and back preserve the note and rebuild the snapshot from the revised input", () => {
  const { edition, entry } = resolveEntry(editorialConfig, { search: "?edicion=001" });
  const options = { campaign: editorialConfig.campaign, edition, brand: editorialConfig.brand };
  const initial = createState(entry);
  assert.equal(chooseMovie(initial, "Título", "").state, initial);
  let state = start(initial);
  assert.equal(chooseMovie(state, "", "").state, state);
  state = chooseMovie(state, "<img src=x onerror=alert(1)>", "2001").state;
  state = writeReflection(state, "«Café» & té\n<script>alert(1)</script>");
  state = finish(state, options).state;
  assert.equal(state.ticketSnapshot.movie.title, "<img src=x onerror=alert(1)>");
  assert.equal(state.ticketSnapshot.reflection, "«Café» & té\n<script>alert(1)</script>");
  assert.equal(state.ticketSnapshot.palette.edition, config.campaign.palette.nostalgia);
  state = goBack(state);
  assert.equal(state.ticketSnapshot, null);
  state = chooseMovie(goBack(state), "Otra película", "").state;
  state = finish(state, options).state;
  assert.equal(state.ticketSnapshot.movie.title, "Otra película");
  assert.match(state.ticketSnapshot.reflection, /Café/);
  assert.deepEqual(createState(entry), initial);
  assert.doesNotMatch(JSON.stringify(initial), /Café|película|script/);
});

test("optional reflection can be skipped without truncating or retaining a private over-limit note", () => {
  for (const id of ["005", "006"]) {
    const { edition, entry } = resolveEntry(editorialConfig, { search: "?edicion=" + id });
    const options = { campaign: editorialConfig.campaign, edition, brand: editorialConfig.brand };
    let state = chooseMovie(start(createState(entry)), "Título", "").state;
    assert.equal(finish(state, options).state.ticketSnapshot.reflection, null);
    state = writeReflection(state, "á".repeat(limits.reflection));
    assert.equal(finish(state, options).state.ticketSnapshot.reflection.length, limits.reflection);
    state = writeReflection(state, state.reflection + "!");
    assert.ok(finish(state, options).error);
    assert.equal(finish(state, options).state, state);
    state = finish(state, options, { skipReflection: true }).state;
    assert.equal(state.reflection, "");
    assert.equal(state.ticketSnapshot.reflection, null);
    assert.equal(state.ticketSnapshot.result, id === "005" ? "Una historia por descubrir." : "Una historia para compartir.");
  }
});

test("template escapes framed JSON and exposes only approved directions", () => {
  const changed = structuredClone(config);
  changed.editions[0].experience.welcome = "</script><img src=x onerror=alert(1)>";
  delete changed.locations[0].preliminary;
  changed.locations[0] = { ...changed.locations[0], status: "verified",
    details: { name: "Local & café", directionsUrl: "https://example.org/map?a=1&b=2" } };
  const output = buildPreview([changed]);
  const physical = output.get("closecut/coffee-and-credits/centro/001/index.html");
  assert.equal(embedded(physical).editions[0].experience.welcome, changed.editions[0].experience.welcome);
  assert.doesNotMatch(physical, /<img src=x/);
  assert.match(physical, /href="https:\/\/example.org\/map\?a=1&amp;b=2"[^>]*>Cómo llegar a Local &amp; café/);
  assert.doesNotMatch(output.get(editorialPath), /example\.org\/map/);
  assert.match(physical, /connect-src 'none'; form-action 'none'/);
  assert.match(physical, /name="robots" content="noindex, nofollow"/);
  assert.match(physical, /\/closecut\/es\/collaborations\/samperios\//);
  assert.match(physical, /apps\.apple\.com\/mx\/app\/closecut-journal/);
  assert.doesNotMatch(physical, /themoviedb|googletagmanager|<canvas\b|\bdownload=/);
  const runtime = fs.readFileSync(new URL("../_campaign-preview/experience/experience.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(runtime, /innerHTML|fetch\s*\(|sendBeacon|(?:local|session)Storage|indexedDB|document\.cookie/);
  assert.match(runtime, /quote\.textContent = ticket/);
  assert.match(runtime, /pagehide.*clearDraft/);
});
