import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { buildPreview } from "./generate-closecut-campaigns.mjs";
import { checkPagesArtifact } from "./check-pages-artifact.mjs";
import { homepageCollaborations, renderHomepagePreview } from "../closecut/campaigns/homepage-collaborations.mjs";
import { metricsConfig } from "../_campaign-preview/metrics/client.mjs";
import { searchConfig } from "../_campaign-preview/experience/movie-search.mjs";

const read = file => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
const config = JSON.parse(read("closecut/campaigns/coffee-and-credits.json"));
const original = read("closecut/es/index.html");
const preview = buildPreview([config]);
const generatedHomepage = preview.get("homepage/es/index.html");
const opts = { locale: "es-MX" };

test("single isolated ES-MX homepage derives from actual homepage and keeps the existing hero and navigation", () => {
  assert.equal(preview.size, 17);
  const manifest = JSON.parse(preview.get("routes.json"));
  assert.equal(manifest.routes.length, 15);
  assert.equal(manifest.homepagePreview.previewPath, "/_campaign-preview/generated/homepage/es/");
  assert.equal(manifest.homepagePreview.source, "/closecut/es/");
  assert.equal(manifest.publishable, false);
  assert.deepEqual(preview, buildPreview([config]));
  const position = generatedHomepage.indexOf("cc-home-collaborations\"");
  assert.ok(position > generatedHomepage.indexOf('id="guides"') && position < generatedHomepage.indexOf('id="privacy"'));
  const section = homepageCollaborations([config], { ...opts, preview: true });
  assert.equal(generatedHomepage.replace(`\n\n    ${section}`, "")
    .replace('  <link rel="stylesheet" href="/_campaign-preview/homepage-collaborations.css">\n', "")
    .replace('name="robots" content="noindex, nofollow"', 'name="robots" content="index,follow"'), original);
  assert.match(generatedHomepage, /rel="canonical" href="https:\/\/www.azulrk.com\/closecut\/es\/"/);
  assert.match(generatedHomepage, /href="\/_campaign-preview\/generated\/closecut\/es\/coffee-and-credits\/" hreflang="es-MX"/);
  assert.match(generatedHomepage, /href="\/_campaign-preview\/generated\/closecut\/es\/collaborations\/samperios\/" hreflang="es-MX"/);
  assert.match(generatedHomepage, /assets\/brand\/samperios\.png/);
  for (const file of ["closecut/index.html", "closecut/es/index.html", "closecut/pt-br/index.html", "sitemap.xml"]) {
    assert.doesNotMatch(read(file), /homepage-collaborations|Coffee &amp; Credits|_campaign-preview/);
  }
  assert.throws(() => renderHomepagePreview(original.replace('id="guides"', 'id="missing"'), [config]), /expected Guías/);
});

test("draft is invisible in public output; live is eligible; archive is opt-in; no unapproved localization", () => {
  const variant = status => ({ ...config, campaign: { ...config.campaign, status } });
  assert.equal(homepageCollaborations([config], opts), "");
  assert.match(homepageCollaborations([config], { ...opts, preview: true }), /Vista previa editorial/);
  const live = homepageCollaborations([variant("live")], opts);
  assert.match(live, /href="\/closecut\/es\/coffee-and-credits\//);
  assert.doesNotMatch(live, /Vista previa|_campaign-preview|Colaboración de archivo/);
  assert.equal(homepageCollaborations([variant("archived")], opts), "");
  assert.match(homepageCollaborations([variant("archived")], { ...opts, showArchived: true }), /Ver archivo de Coffee &amp; Credits/);
  for (const locale of ["en-US", "pt-BR"]) {
    assert.equal(homepageCollaborations([variant("live")], { locale }), "");
  }
});

test("social metadata has proposed copy and es-MX canonical, but no fabricated image URL", () => {
  const landing = preview.get("closecut/es/coffee-and-credits/index.html");
  assert.match(landing, /<title>Coffee &amp; Credits — Samperio’s × CloseCut<\/title>/);
  assert.match(landing, /name="description" content="Un café. Una película. Un recuerdo. Seis preguntas/);
  assert.match(landing, /name="robots" content="noindex, nofollow"/);
  assert.match(landing, /property="og:locale" content="es_MX"/);
  assert.match(landing, /property="og:url" content="https:\/\/www.azulrk.com\/closecut\/es\/coffee-and-credits\/"/);
  assert.match(landing, /name="twitter:card" content="summary"/);
  assert.doesNotMatch(landing, /og:image|twitter:image/);
  const incomplete = structuredClone(config);
  incomplete.campaign.landing.social.image = { src: "/closecut/assets/social/this-does-not-exist.png", alt: "Arte", width: 1200, height: 630 };
  assert.throws(() => buildPreview([incomplete]), /social image is missing/);
  incomplete.campaign.landing.social.image.width = 600;
  assert.throws(() => buildPreview([incomplete]), /social image size/);
});

test("release flag matrix stays independent and cannot be enabled by URL", () => {
  const publicURL = new URL("https://www.azulrk.com/closecut/es/?catalogo=live&metricas=live");
  const searchLive = { mode: "live", authorized: true, endpoint: "https://catalog.example.test/v1/movies/search" };
  const metricsLive = { mode: "live", approved: true, endpoint: "https://metrics.example.test/v1/events", maySend: () => true };
  for (const [search, metrics] of [[false, false], [true, false], [false, true], [true, true]]) {
    assert.equal(searchConfig(publicURL, search ? searchLive : undefined).mode, search ? "live" : "disabled");
    assert.equal(metricsConfig(publicURL, metrics ? metricsLive : undefined).mode, metrics ? "live" : "disabled");
  }
  assert.equal(searchConfig(publicURL, { ...searchLive, authorized: false }).mode, "disabled");
  assert.equal(metricsConfig(publicURL, { ...metricsLive, approved: false }).mode, "disabled");
  for (const { previewPath } of JSON.parse(preview.get("routes.json")).routes) {
    const file = previewPath.replace("/_campaign-preview/generated/", "") + "index.html";
    assert.doesNotMatch(preview.get(file), /TMDB_READ_TOKEN|METRICS_DB|https:\/\/.*\/v1\/(movies|events)/);
  }
});

test("artifact gate rejects infrastructure, secrets, draft, and modified public copies", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "cc-artifact-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const write = (file, content) => {
    const full = path.join(directory, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  };
  for (const file of ["closecut/index.html", "closecut/es/index.html", "closecut/pt-br/index.html", "sitemap.xml"]) {
    write(file, read(file));
  }
  assert.doesNotThrow(() => checkPagesArtifact(directory));
  write("closecut/es/index.html", original + "\n<!-- modified -->");
  write("_campaign-preview/generated/index.html", "draft");
  write("_campaign-services/metrics/migrations/001.sql", "schema");
  write("scripts/coffee-and-credits-metrics.test.mjs", "fixtures");
  write("docs/coffee-and-credits-m6c.md", "internal");
  write("temporary/.env.staging", "private");
  write("public/config.js", "TMDB_READ_TOKEN = example");
  write("closecut/es/coffee-and-credits/index.html", "unapproved");
  assert.throws(() => checkPagesArtifact(directory), error => {
    for (const evidence of [/_campaign-preview/, /_campaign-services/, /coffee-and-credits-metrics/, /docs\/coffee-and-credits/,
      /\.env.staging/, /Private marker in: public\/config.js/, /Excluded path: closecut\/es\/coffee-and-credits/, /Changed public file: closecut\/es\/index.html/]) {
      assert.match(error.message, evidence);
    }
    return true;
  });
});
