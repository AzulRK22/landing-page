import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { formats, exportTicket, layoutBody, verifyPng, wrapTicketText } from "../_campaign-preview/experience/ticket-renderer.mjs";
import { latestImage } from "../_campaign-preview/experience/ticket-export.mjs";

const config = JSON.parse(fs.readFileSync(new URL("../closecut/campaigns/coffee-and-credits.json", import.meta.url)));
const snapshot = {
  schemaVersion: 1,
  campaign: { id: config.campaign.id, name: config.campaign.name, volume: config.campaign.ticket.volume, tagline: config.campaign.tagline },
  edition: { id: "001", name: "NOSTALGIA", intent: "remember" },
  palette: { espresso: "#382820", cream: "#F4EBDD", edition: "#EDE0CD" },
  movie: { title: 'Álbum <script>alert("x")</script> y café', year: null },
  reflection: "Contenido privado sintético",
  result: config.editions[0].experience.result,
  brand: { partner: "Samperio’s", closecut: "CloseCut" },
  locationId: "not-for-export",
};

test("formats are distinct, immutable compositions with exact resolutions", () => {
  assert.deepEqual(Object.values(formats).map(({ width, height }) => [width, height]), [[1080, 1920], [1080, 1350]]);
  assert.ok(Object.isFrozen(formats.story) && Object.isFrozen(formats.portrait));
  assert.notEqual(formats.story.bodyTop, formats.portrait.bodyTop);
  assert.throws(() => exportTicket(snapshot, "toString"), /formato/);
});

test("export is deterministic, omits private fields by default, and requires explicit reflection", () => {
  const story = exportTicket(snapshot, "story");
  assert.deepEqual(story, exportTicket(snapshot, "story"));
  assert.equal(story.filename, "coffee-and-credits-001-story.png");
  assert.equal(story.ticket.reflection, null);
  assert.equal(story.ticket.movie.year, null);
  assert.equal(story.ticket.movie.title, snapshot.movie.title);
  assert.doesNotMatch(JSON.stringify(story), /Contenido privado|not-for-export/);
  assert.equal(exportTicket(snapshot, "portrait", "true").ticket.reflection, null);
  assert.equal(exportTicket(snapshot, "portrait", true).ticket.reflection, snapshot.reflection);
  assert.equal(exportTicket({ ...snapshot, reflection: null }, "story", true).ticket.reflection, null);
  const hostile = { ...snapshot, campaign: { id: "../nombre privado" }, edition: { id: '001/..' } };
  assert.equal(exportTicket(hostile, "story").filename, "coffee-and-credits-edicion-story.png");
  assert.equal(snapshot.reflection, "Contenido privado sintético");
});

test("edition-specific copy and palette are not changed by export", () => {
  for (const edition of config.editions) {
    const source = { ...snapshot, edition: { id: edition.id, name: edition.name, intent: edition.intent },
      result: edition.experience.result, palette: { ...snapshot.palette, edition: config.campaign.palette[edition.color] } };
    for (const format of Object.keys(formats)) {
      const { ticket } = exportTicket(source, format);
      assert.equal(ticket.result, edition.experience.result);
      assert.equal(ticket.edition.intent, edition.intent);
      assert.equal(ticket.palette.edition, config.campaign.palette[edition.color]);
    }
  }
});

test("wrap preserves graphemes, accented text, multiline paragraphs and long words", () => {
  const segments = new Intl.Segmenter("es-MX", { granularity: "grapheme" });
  const measure = value => [...segments.segment(value)].length;
  assert.deepEqual(wrapTicketText("Cafe\u0301\n\n🎞️👩🏽‍💻🎬", measure, 2), ["Ca", "fe\u0301", "", "🎞️👩🏽‍💻", "🎬"]);
  assert.deepEqual(wrapTicketText("Uno dos\r\nÚltimo café", measure, 7), ["Uno dos", "Último", "café"]);
  assert.deepEqual(wrapTicketText("a".repeat(120), measure, 20), Array(6).fill("a".repeat(20)));
  assert.throws(() => wrapTicketText("X", () => 100, 30), /no cabe/);
});

test("layouts fit long inputs or report an actionable failure rather than silently cropping", () => {
  const ctx = { font: "", measureText(text) {
    const size = Number(this.font.match(/ (\d+)px/)[1]);
    const width = [...text].length * size * .44;
    return { width, actualBoundingBoxRight: width, actualBoundingBoxLeft: 0, actualBoundingBoxAscent: size * .8, actualBoundingBoxDescent: size * .18 };
  } };
  const longTicket = { ...snapshot, movie: { title: "Á".repeat(120), year: null }, reflection: "á".repeat(280) };
  for (const format of Object.values(formats)) {
    const body = layoutBody(ctx, longTicket, format);
    const height = body.blocks.reduce((sum, row) => sum + row.gap + row.block.height, 0);
    assert.ok(body.top >= format.bodyTop && body.top + height <= format.bodyEnd);
  }
  assert.throws(() => layoutBody(ctx, { ...snapshot, reflection: "primera\n".repeat(60) }, formats.portrait), /no cabe/);
});

test("PNG gate rejects empty, incorrect MIME and incorrect dimensions", async () => {
  const bytes = new Uint8Array(32);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x89504e47); view.setUint32(4, 0x0d0a1a0a); view.setUint32(12, 0x49484452);
  view.setUint32(16, 1080); view.setUint32(20, 1920);
  const candidate = new Blob([bytes], { type: "image/png" });
  assert.equal(await verifyPng(candidate, formats.story), candidate);
  await assert.rejects(verifyPng(candidate, formats.portrait), /dimensiones/);
  await assert.rejects(verifyPng(new Blob([]), formats.story), /PNG válido/);
  await assert.rejects(verifyPng(new Blob([bytes], { type: "image/jpeg" }), formats.story), /PNG válido/);
});

test("latest-image lifecycle serializes renders, skips stale jobs and revokes on reset", async () => {
  const events = [];
  const jobs = [];
  const resource = latestImage({
    render: spec => new Promise((resolve, reject) => { jobs.push({ spec, resolve, reject }); }),
    createUrl: blob => "blob:" + blob,
    revokeUrl: url => events.push(["revoke", url]),
    onReady: ({ spec, url }) => events.push(["ready", spec, url]),
    onError: error => events.push(["error", error.message]),
  });
  resource.prepare("story");
  resource.prepare("portrait");
  resource.prepare("shareable-story");
  assert.equal(jobs.length, 1);
  jobs[0].resolve("stale");
  await Promise.resolve();
  assert.equal(jobs[1].spec, "shareable-story");
  assert.deepEqual(events, []);
  jobs[1].resolve("current");
  await Promise.resolve();
  resource.prepare("private");
  assert.deepEqual(events, [["ready", "shareable-story", "blob:current"], ["revoke", "blob:current"]]);
  resource.clear();
  jobs[2].reject(new Error("ignored"));
  await Promise.resolve();
  resource.prepare("retry");
  jobs[3].reject(new Error("recoverable"));
  await Promise.resolve();
  assert.deepEqual(events.at(-1), ["error", "recoverable"]);
});
