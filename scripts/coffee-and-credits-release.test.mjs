import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { releaseFiles } from "./coffee-and-credits-release.mjs";

test("release keeps draft source immutable, public links bidirectional, and QR destinations stable", () => {
  const source = JSON.parse(fs.readFileSync(new URL("../closecut/campaigns/coffee-and-credits.json", import.meta.url)));
  const sitemap = fs.readFileSync(new URL("../sitemap.xml", import.meta.url), "utf8");
  const release = releaseFiles(source, sitemap);
  const { files, destinations } = release;
  assert.deepEqual(release, releaseFiles(source, sitemap));
  assert.equal(source.campaign.status, "draft");
  const landing = "/closecut/es/coffee-and-credits/";
  const partner = "/closecut/es/collaborations/samperios/";
  const experience = landing + "experiencia/";
  const page = route => files.get(route.slice(1) + "index.html");
  for (const [from, to] of [["/closecut/es/", landing], [landing, partner], [partner, landing],
    [partner, "/closecut/es/"], [experience, landing], [experience, partner]]) {
    assert.ok(page(from).includes(`href="${to}"`), `${from} → ${to}`);
  }
  for (const edition of source.editions) assert.ok(page(landing).includes(`${experience}?edicion=${edition.id}`));
  const expected = ["campestre", "centro"].flatMap(location => source.editions.map(({ id }) =>
    `https://www.azulrk.com/closecut/coffee-and-credits/${location}/${id}/`));
  assert.deepEqual(destinations.map(({ url }) => url), expected);
  for (const { url, locationId } of destinations) {
    const body = page(new URL(url).pathname);
    assert.match(body, /noindex, nofollow/);
    assert.match(body, /connect-src 'none'/);
    assert.ok(body.includes(source.locations.find(({ id }) => id === locationId).preliminary.directionsUrl));
    assert.ok(body.includes(`href="${partner}"`));
    assert.ok(!files.get("sitemap.xml").includes(url));
  }
  assert.match(page(experience), /noindex, nofollow/);
  assert.equal((files.get("sitemap.xml").match(/<loc>/g) ?? []).length, 24);
  for (const body of files.values()) {
    assert.doesNotMatch(body, /_campaign-preview|data-preview-only|No publicar|Horario reportado|TMDB_READ_TOKEN/);
  }
});

test("partner profile has a responsive hero, editorial links and only approved visit details", () => {
  const source = JSON.parse(fs.readFileSync(new URL("../closecut/campaigns/coffee-and-credits.json", import.meta.url)));
  const sitemap = fs.readFileSync(new URL("../sitemap.xml", import.meta.url), "utf8");
  const { files } = releaseFiles(source, sitemap);
  const html = files.get("closecut/es/collaborations/samperios/index.html");
  for (const width of [360, 540, 768]) {
    assert.ok(html.includes(`equipo-${width}.webp ${width}w`));
    const image = fs.readFileSync(new URL(`../_campaign-preview/assets/samperios/equipo-${width}.webp`, import.meta.url));
    assert.equal(image.toString("ascii", 8, 12), "WEBP");
  }
  assert.match(html, /fetchpriority="high"\s+alt="Tres integrantes/);
  assert.equal((html.match(/class="partner-photo-image"/g) ?? []).length, 1);
  assert.match(html, /Pasaporte del Café Hidalgo/);
  assert.match(html, /href="\/closecut\/es\/coffee-and-credits\/experiencia\/">Crea tu boleto digital/);
  for (const { preliminary } of source.locations) {
    assert.ok(html.includes(preliminary.releaseAddress));
    assert.ok(html.includes(preliminary.directionsUrl));
    assert.ok(!html.includes(preliminary.hours));
  }
  assert.match(html, /https:\/\/www\.instagram\.com\/samperioscs\//);
  assert.doesNotMatch(html, /placeholder|data-preview-only|Año de fundación|Emiratos/i);
});
