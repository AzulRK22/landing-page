import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { validateConfig } from "../closecut/campaigns/contracts.mjs";
import { renderPartnerProfile } from "../closecut/campaigns/partner-profile.mjs";
import { renderCampaignLanding } from "../closecut/campaigns/campaign-landing.mjs";
import { buildPreview, syncPreview } from "./generate-closecut-campaigns.mjs";

const source = JSON.parse(fs.readFileSync(new URL("../closecut/campaigns/coffee-and-credits.json", import.meta.url)));

test("pilot contract covers six editions, two provisional locations and twelve distinct QR destinations", () => {
  assert.equal(source.campaign.status, "draft");
  assert.deepEqual(source.editions.map(({ id }) => id), ["001", "002", "003", "004", "005", "006"]);
  assert.deepEqual(source.locations.map(({ id, status }) => [id, status]),
    [["centro", "provisional"], ["campestre", "provisional"]]);
  const files = buildPreview([source]);
  assert.deepEqual(files, buildPreview([source]));
  const manifest = JSON.parse(files.get("routes.json"));
  assert.equal(manifest.publishable, false);
  assert.equal(manifest.routes.length, 15);
  assert.equal(new Set(manifest.routes.map(({ route }) => route)).size, 15);
  const qr = manifest.routes.filter(({ kind }) => kind === "qr");
  assert.equal(qr.length, 12);
  for (const { route, url, previewPath, entryPoint } of qr) {
    assert.equal(route, `/closecut/coffee-and-credits/${entryPoint.locationId}/${entryPoint.editionId}/`);
    assert.equal(url, "https://www.azulrk.com" + route);
    assert.equal(previewPath, "/_campaign-preview/generated" + route);
    const html = files.get(`${route.slice(1)}index.html`);
    assert.ok(html.includes(source.editions.find(({ id }) => id === entryPoint.editionId).question));
    assert.match(html, /content="noindex, nofollow"/);
  }
});

test("future campaigns are not forced to repeat the pilot counts and can share a partner profile", () => {
  const alternative = structuredClone(source);
  alternative.campaign.id = alternative.campaign.slug = "otra-campana";
  alternative.editions = alternative.editions.slice(0, 1);
  alternative.locations = alternative.locations.slice(0, 1);
  const files = buildPreview([source, alternative]);
  assert.equal(files.size, 20);
  assert.match(files.get("closecut/es/collaborations/samperios/index.html"), /otra-campana/);
});

test("escapes HTML and preserves Spanish text", () => {
  const config = structuredClone(source);
  config.campaign.name = `Álbum & "café" <script>alert('x')</script>`;
  config.campaign.tagline = '¿Película? "Sí" & más';
  const html = buildPreview([config]).get("closecut/es/coffee-and-credits/index.html");
  assert.match(html, /Álbum &amp; &quot;café&quot; &lt;script&gt;alert\(&#39;x&#39;\)&lt;\/script&gt;/);
  assert.match(html, /¿Película\? &quot;Sí&quot; &amp; más/);
  assert.doesNotMatch(html, /<script>/);
});

test("rejects malformed contracts, duplicates, traversal and invalid destinations", () => {
  const cases = [
    [(x) => x.editions.push(x.editions[0]), /Duplicate edition ID/],
    [(x) => x.locations.push(x.locations[0]), /Duplicate location ID/],
    [(x) => x.editions[0].id = 1, /Invalid edition ID/],
    [(x) => x.editions[0].color = "unknown", /Unknown edition color/],
    [(x) => x.locations[0].id = "../escape", /Invalid location ID/],
    [(x) => x.campaign.slug = "%2e%2e", /Invalid campaign slug/],
    [(x) => x.campaign.localePath = "es/../en", /Invalid locale path/],
    [(x) => x.campaign.partnerId = "wrong", /Unknown campaign partner/],
    [(x) => x.locations[0].partnerId = "wrong", /Unknown location partner/],
    [(x) => x.campaign.status = "live", /provisional locations/],
    [(x) => x.partner.officialLinks.instagram = "javascript:alert(1)", /Invalid partner destination/],
    [(x) => x.partner.officialLinks.instagram = "https://name:password@example.com/", /Invalid partner destination/],
  ];
  for (const [mutate, error] of cases) {
    const config = structuredClone(source);
    mutate(config);
    assert.throws(() => validateConfig(config), error);
  }
  assert.throws(() => buildPreview([source, source]), /Duplicate campaign ID/);
  const colliding = structuredClone(source);
  colliding.campaign.id = "otra";
  assert.throws(() => buildPreview([source, colliding]), /Duplicate route/);
});

test("checks versioned output and detects drift, orphan files and symlinks", (t) => {
  const outputRoot = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "closecut-preview-"));
  t.after(() => fs.rmSync(outputRoot, { recursive: true }));
  const files = buildPreview([source]);
  assert.throws(() => syncPreview(files, { outputRoot, check: true }), /missing or changed/);
  syncPreview(files, { outputRoot });
  syncPreview(files, { outputRoot, check: true });
  const manifest = path.join(outputRoot, "routes.json");
  fs.writeFileSync(manifest, "{}");
  assert.throws(() => syncPreview(files, { outputRoot, check: true }), /missing or changed/);
  const orphan = path.join(outputRoot, "old.html");
  fs.writeFileSync(orphan, "old");
  assert.throws(() => syncPreview(files, { outputRoot }), /Unexpected preview outputs/);
  fs.unlinkSync(orphan);
  fs.symlinkSync(manifest, orphan);
  assert.throws(() => syncPreview(files, { outputRoot }), /Symlink is not allowed/);
  assert.throws(() => syncPreview(new Map([["../escape", "x"]]), { outputRoot }), /Invalid output path/);
});

test("draft output cannot target public paths and Pages explicitly excludes preview and config", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const files = buildPreview([source]);
  assert.throws(() => syncPreview(files, { outputRoot: path.join(root, "closecut") }), /dedicated preview/);
  const manifest = JSON.parse(files.get("routes.json"));
  const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
  for (const { route, url } of manifest.routes) {
    assert.ok(!fs.existsSync(path.join(root, route, "index.html")), route);
    assert.ok(!sitemap.includes(url));
  }
  const pagesConfig = fs.readFileSync(path.join(root, "_config.yml"), "utf8");
  assert.match(pagesConfig, /^  - _campaign-preview$/m);
  assert.match(pagesConfig, /^  - closecut\/campaigns$/m);
});

test("profile preview keeps verified links and metadata while identifying missing optional fields", () => {
  const generic = structuredClone(source);
  delete generic.partner.profileStory;
  const files = buildPreview([generic]);
  const profile = files.get("closecut/es/collaborations/samperios/index.html");
  assert.match(profile, /<h1[^>]*>Samperio’s Coffee Shops<\/h1>/);
  assert.match(profile, /<main id="partner-main"/);
  assert.match(profile, /<meta name="description" content="Conoce a Samperio’s/);
  assert.match(profile, /rel="canonical" href="https:\/\/www\.azulrk\.com\/closecut\/es\/collaborations\/samperios\/"/);
  assert.match(profile, /name="robots" content="noindex, nofollow"/);
  assert.match(profile, /href="https:\/\/www\.instagram\.com\/samperioscs\/"/);
  assert.match(profile, /data-preview-only/);
  assert.match(profile, /href="\/_campaign-preview\/generated\/closecut\/es\/coffee-and-credits\/"/);
  assert.doesNotMatch(profile, /partner-photo-image/);
  assert.match(profile, /Cómo llegar a Samperio’s Coffee Shop · Madero/);
  const noOptionalFields = structuredClone(generic);
  delete noOptionalFields.partner.editorial;
  assert.equal(buildPreview([noOptionalFields]).get("closecut/es/collaborations/samperios/index.html"), profile);
});

test("unapproved commercial and editorial data is not shown even in preview", () => {
  const config = structuredClone(source);
  config.partner.editorial.history = "Historia sin aprobación";
  config.locations[0].details = { name: "Nombre secreto", address: "Dirección sin verificar",
    hours: "Horario no aprobado", directionsUrl: "https://example.org/no-approved-pin" };
  const profile = buildPreview([config]).get("closecut/es/collaborations/samperios/index.html");
  assert.doesNotMatch(profile, /Historia sin aprobación|Nombre secreto|Dirección sin verificar|Horario no aprobado|no-approved-pin/);
});

test("approved editorial fields and verified location render as escaped text and controlled links", () => {
  const config = structuredClone(source);
  delete config.partner.profileStory;
  config.partner.editorial = { approved: true, history: "<script>alert('historia')</script>",
    foundingYear: 2000, specialty: 'Café & "películas"',
    photo: { src: "/closecut/assets/example.webp", alt: 'Foto "aprobada"', width: 1200, height: 800 } };
  delete config.locations[0].preliminary;
  config.locations[0].status = "verified";
  config.locations[0].details = { name: "Local & cine", directionsUrl: "https://example.org/map?a=1&b=2" };
  const profile = buildPreview([config]).get("closecut/es/collaborations/samperios/index.html");
  assert.match(profile, /Año de fundación: 2000/);
  assert.match(profile, /&lt;script&gt;alert\(&#39;historia&#39;\)&lt;\/script&gt;/);
  assert.match(profile, /Café &amp; &quot;películas&quot;/);
  assert.match(profile, /alt="Foto &quot;aprobada&quot;" width="1200" height="800"/);
  assert.match(profile, /href="https:\/\/example\.org\/map\?a=1&amp;b=2"[^>]*>Cómo llegar a Local &amp; cine/);
  assert.doesNotMatch(profile, /<script>/);
  config.locations[0].details.directionsUrl = "javascript:alert(1)";
  assert.throws(() => buildPreview([config]), /Invalid directions destination/);
  config.partner.editorial.photo.src = "/closecut/assets/../unapproved.webp";
  assert.throws(() => buildPreview([config]), /Invalid editorial asset path/);
});

test("non-preview editorial body cannot include placeholders, provisional details or draft CTAs", () => {
  const html = renderPartnerProfile({
    partner: { ...source.partner, profileStory: undefined }, brand: source.campaign.brand, locations: source.locations, home: "/closecut/es/",
    campaigns: [{ ...source.campaign, href: "/closecut/es/coffee-and-credits/", previewHref: "/_campaign-preview/draft/" }],
  });
  assert.match(html, /Samperio’s Coffee Shops/);
  assert.doesNotMatch(html, /data-preview-only|pendiente|por confirmar|centro|campestre|_campaign-preview|Coffee &amp; Credits/);
  assert.doesNotMatch(html, /href="#(?:sucursales|colaboraciones)"/);
});

test("editorial landing renders each configured edition and links through real local preview routes", () => {
  const files = buildPreview([source]);
  const landing = files.get("closecut/es/coffee-and-credits/index.html");
  const experience = files.get("closecut/es/coffee-and-credits/experiencia/index.html");
  assert.match(landing, /class="cc-campaign"/);
  assert.match(landing, /<h1 id="campaign-title">Coffee &amp; Credits<\/h1>/);
  assert.match(landing, /name="robots" content="noindex, nofollow"/);
  assert.match(landing, /property="og:url" content="https:\/\/www\.azulrk\.com\/closecut\/es\/coffee-and-credits\/"/);
  assert.match(landing, /href="\/_campaign-preview\/generated\/closecut\/es\/collaborations\/samperios\/"/);
  assert.match(landing, /href="#coleccion"/);
  assert.equal((landing.match(/class="cc-ticket"/g) ?? []).length, 6);
  for (const { id, name, color, question } of source.editions) {
    const link = `href="/_campaign-preview/generated/closecut/es/coffee-and-credits/experiencia/?edicion=${id}"`;
    assert.ok(landing.includes(link));
    assert.ok(experience.includes(`id="edicion-${id}"`));
    assert.ok(landing.includes(`style="--ticket:${source.campaign.palette[color]}"`));
    assert.ok(landing.includes(`<h3>${name}</h3>`));
    assert.ok(landing.includes(question));
    for (const location of source.locations) {
      assert.ok(files.has(`closecut/coffee-and-credits/${location.id}/${id}/index.html`));
    }
  }
  assert.doesNotMatch(landing.replace('<script type="module" src="/_campaign-preview/metrics/page.mjs"></script>', ""), /<script\b|<canvas\b|<button\b|href="[^"]*\/(centro|campestre)\//);
  assert.deepEqual(files, buildPreview([source]));
});

test("landing omits unapproved details and removes preview-only copy and links outside preview", () => {
  const config = structuredClone(source);
  config.partner.editorial.introduction = "Relato no autorizado";
  config.partner.editorial.specialty = "Propuesta no autorizada";
  config.locations[0].details = { name: "Sucursal sin confirmar", address: "Dirección no autorizada" };
  delete config.locations[0].preliminary;
  delete config.locations[1].preliminary;
  config.locations[1].status = "verified";
  config.locations[1].details = { name: "Sucursal aprobada", address: "Consultar en el perfil" };
  const routes = { home: "/closecut/es/", profile: "/closecut/es/collaborations/samperios/",
    experience: "/_campaign-preview/experiencia/" };
  const preview = renderCampaignLanding(config, routes, { preview: true });
  const candidate = renderCampaignLanding(config, routes);
  assert.match(preview, /Referencia provisional/);
  assert.match(candidate, /Sucursal aprobada/);
  for (const body of [preview, candidate]) {
    assert.doesNotMatch(body, /Relato no autorizado|Propuesta no autorizada|Sucursal sin confirmar|Dirección no autorizada|Consultar en el perfil/);
  }
  assert.doesNotMatch(candidate, /data-preview-only|provisional|_campaign-preview|centro|campestre|todavía no/);
});

test("landing escapes configured copy and rejects unsafe store destinations", () => {
  const config = structuredClone(source);
  config.campaign.landing.opening = '<script>alert("hola")</script> & café';
  assert.match(buildPreview([config]).get("closecut/es/coffee-and-credits/index.html"),
    /&lt;script&gt;alert\(&quot;hola&quot;\)&lt;\/script&gt; &amp; café/);
  config.campaign.landing.appStoreUrl = "https://apps.apple.com.example.com/";
  assert.throws(() => buildPreview([config]), /Invalid App Store host/);
});

test("preliminary Maps links are restricted to draft previews", () => {
  const config = structuredClone(source);
  const routes = { home: "/closecut/es/", profile: "/closecut/es/collaborations/samperios/" };
  const files = buildPreview([config]);
  const landing = files.get("closecut/es/coffee-and-credits/index.html");
  const profile = files.get("closecut/es/collaborations/samperios/index.html");
  const nonPreview = renderCampaignLanding(config, routes);
  for (const { preliminary } of config.locations) {
    for (const page of [landing, profile]) {
      assert.ok(page.includes(preliminary.name));
      assert.ok(page.includes(preliminary.directionsUrl));
      assert.ok(page.includes("Horario reportado"));
    }
    assert.ok(!nonPreview.includes(preliminary.name));
    assert.ok(!nonPreview.includes(preliminary.directionsUrl));
  }
  config.locations[0].preliminary.directionsUrl = "https://example.org/unreviewed";
  assert.throws(() => buildPreview([config]), /Invalid preliminary Maps link/);
});
