export const formats = Object.freeze({
  story: Object.freeze({ width: 1080, height: 1920, margin: 180, bodyTop: 409, bodyEnd: 1458, titleMin: 64, titleMax: 110, noteMin: 36, noteMax: 44 }),
  portrait: Object.freeze({ width: 1080, height: 1350, margin: 80, bodyTop: 280, bodyEnd: 1005, titleMin: 56, titleMax: 96, noteMin: 30, noteMax: 40 }),
});

const side = 80;
const inner = 112;
const contentWidth = 1080 - inner * 2;
const families = { display: '"CC Ticket Syne", system-ui, sans-serif', body: '"CC Ticket DM Sans", system-ui, sans-serif' };
const weights = { display: 700, body: 500 };

function getFormat(format) {
  if (!Object.hasOwn(formats, format)) throw new Error("El formato elegido no está disponible.");
  return formats[format];
}

export function exportTicket(snapshot, format, includeReflection = false) {
  if (snapshot?.schemaVersion !== 1 || !snapshot.movie?.title) throw new Error("Vuelve a crear tu boleto antes de exportar.");
  const dimensions = getFormat(format);
  const slug = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ? value : null;
  const campaign = slug(snapshot.campaign.id) ?? "coffee-and-credits";
  const edition = slug(snapshot.edition.id) ?? "edicion";
  return {
    format, dimensions, filename: `${campaign}-${edition}-${format}.png`,
    ticket: {
      campaign: snapshot.campaign, edition: snapshot.edition, palette: snapshot.palette,
      movie: snapshot.movie, result: snapshot.result, brand: snapshot.brand,
      reflection: includeReflection === true ? snapshot.reflection : null,
    },
  };
}

const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("es-MX", { granularity: "grapheme" }) : null;

export function wrapTicketText(text, measure, width) {
  const lines = [];
  for (const paragraph of text.split(/\r\n|\r|\n/)) {
    let line = "";
    let whitespace = "";
    for (const token of paragraph.match(/[^\S\r\n]+|\S+/gu) ?? []) {
      if (!token.trim()) {
        if (line) whitespace += token;
        continue;
      }
      if (measure(line + whitespace + token) <= width) {
        line += whitespace + token;
      } else {
        if (line) lines.push(line);
        line = "";
        if (measure(token) <= width) line = token;
        else {
          const graphemes = segmenter ? [...segmenter.segment(token)].map(item => item.segment) : [...token];
          for (const character of graphemes) {
            if (measure(character) > width) throw new Error("Un carácter no cabe en el boleto. Edita el texto e inténtalo otra vez.");
            if (measure(line + character) > width) {
              lines.push(line);
              line = "";
            }
            line += character;
          }
        }
      }
      whitespace = "";
    }
    lines.push(line);
  }
  return lines;
}

function font(family, size) {
  return `${weights[family]} ${size}px ${families[family]}`;
}

function measureBlock(ctx, text, family, size, maxWidth = contentWidth) {
  ctx.font = font(family, size);
  const baseline = Math.ceil(size * .9);
  const lineHeight = Math.ceil(size * 1.16);
  const metrics = value => ctx.measureText(value);
  const boundedWidth = value => {
    const m = metrics(value);
    return Math.max(m.width, m.actualBoundingBoxRight) + Math.max(0, m.actualBoundingBoxLeft);
  };
  const lines = wrapTicketText(text, boundedWidth, maxWidth).map(value => {
    const m = metrics(value);
    return { value, left: Math.max(0, m.actualBoundingBoxLeft), ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent };
  });
  const top = Math.max(baseline, ...lines.map(line => line.ascent + 2));
  const last = Math.max(Math.ceil(size * .22), ...lines.map(line => line.descent + 2));
  const stride = Math.max(lineHeight, top + last + 3);
  return { family, size, lines, top, stride, height: top + stride * (lines.length - 1) + last };
}

export function layoutBody(ctx, ticket, dimensions) {
  const { bodyTop, bodyEnd, titleMin, titleMax, noteMin, noteMax } = dimensions;
  const year = ticket.movie.year ? measureBlock(ctx, String(ticket.movie.year), "body", 33) : null;
  const result = measureBlock(ctx, ticket.result, "body", 32);
  for (let step = 10; step >= 0; step--) {
    const scale = step / 10;
    const titleSize = Math.round(titleMin + (titleMax - titleMin) * scale);
    const noteSize = Math.round(noteMin + (noteMax - noteMin) * scale);
    const title = measureBlock(ctx, ticket.movie.title, "display", titleSize);
    const note = ticket.reflection ? measureBlock(ctx, ticket.reflection, "body", noteSize) : null;
    const blocks = [{ block: title, gap: 0 }];
    if (year) blocks.push({ block: year, gap: Math.round(8 + 6 * scale) });
    blocks.push({ block: result, gap: Math.round(18 + 10 * scale) });
    if (note) blocks.push({ block: note, gap: Math.round(22 + 16 * scale) });
    const height = blocks.reduce((sum, row) => sum + row.gap + row.block.height, 0);
    if (height <= bodyEnd - bodyTop) return { blocks, top: bodyTop + Math.floor((bodyEnd - bodyTop - height) * .36) };
  }
  throw new Error("El texto no cabe en este formato sin perder legibilidad. Edita el boleto, quita la reflexión o prueba Stories.");
}

function drawBlock(ctx, block, x, y) {
  ctx.font = font(block.family, block.size);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  block.lines.forEach((line, index) => ctx.fillText(line.value, x + line.left, y + block.top + index * block.stride));
}

function drawMark(ctx, image, label, x, midY, width) {
  if (!image) {
    const text = measureBlock(ctx, label, "body", 24, width);
    drawBlock(ctx, text, x, midY - text.height / 2);
    return;
  }
  const ratio = Math.min(width / image.naturalWidth, 84 / image.naturalHeight, 1);
  const h = image.naturalHeight * ratio;
  ctx.drawImage(image, x, midY - h / 2, image.naturalWidth * ratio, h);
}

function perforation(ctx, y) {
  ctx.setLineDash([9, 9]);
  ctx.beginPath();
  ctx.moveTo(inner, y);
  ctx.lineTo(1080 - inner, y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function renderComposition(ctx, ticket, dimensions, images) {
  const { width, height, margin, bodyTop, bodyEnd } = dimensions;
  const ink = ticket.palette.espresso;
  ctx.fillStyle = ticket.palette.cream;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = ticket.palette.edition;
  ctx.fillRect(side, margin, width - side * 2, height - margin * 2);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(side, margin, width - side * 2, height - margin * 2);
  ctx.strokeRect(side + 9, margin + 9, width - (side + 9) * 2, height - (margin + 9) * 2);
  ctx.fillStyle = ink;

  drawBlock(ctx, measureBlock(ctx, ticket.campaign.name, "display", 46), inner, margin + 34);
  const label = [ticket.campaign.volume, ticket.edition.id + " · " + ticket.edition.name].filter(Boolean).join("  /  ");
  drawBlock(ctx, measureBlock(ctx, label, "body", 28), inner, margin + 110);
  perforation(ctx, bodyTop - 35);
  let { blocks, top } = layoutBody(ctx, ticket, dimensions);
  for (const { block, gap } of blocks) {
    top += gap;
    drawBlock(ctx, block, inner, top);
    top += block.height;
  }
  perforation(ctx, bodyEnd + 15);
  drawBlock(ctx, measureBlock(ctx, ticket.campaign.tagline || "", "body", 30), inner, bodyEnd + 33);
  const midY = height - margin - 68;
  drawMark(ctx, images.partner, ticket.brand.partner, inner, midY, 280);
  ctx.font = font("body", 26);
  ctx.fillText("×", 480, midY + 8);
  drawMark(ctx, images.closecut, ticket.brand.closecut, 547, midY, 280);
}

let fontPromise;
function loadFonts() {
  if (!fontPromise) {
    fontPromise = Promise.resolve().then(async () => {
      const sources = [
        ["CC Ticket Syne", "syne-700-latin.woff2", weights.display],
        ["CC Ticket DM Sans", "dm-sans-500-latin.woff2", weights.body],
      ];
      const loaded = await Promise.all(sources.map(([family, file, weight]) => {
        const url = new URL(`./fonts/${file}`, import.meta.url);
        return new FontFace(family, `url("${url.href}") format("woff2")`, { weight: String(weight) }).load();
      }));
      for (const face of loaded) document.fonts.add(face);
    }).catch(() => {
      fontPromise = undefined;
      throw new Error("No se pudieron cargar las fuentes del boleto. Reintenta la imagen.");
    });
  }
  return fontPromise;
}

const marks = new Map();
function loadMark(asset) {
  if (!asset) return null;
  if (!marks.has(asset.src)) {
    const promise = new Promise((resolve, reject) => {
      if (!/^\/(?:_campaign-preview\/assets\/brand|closecut\/assets)\/[a-z0-9_/-]+\.(?:png|webp|avif|jpe?g)$/i.test(asset.src)
        || asset.src.includes("//")) {
        reject(new Error("El wordmark no tiene una ruta local válida."));
        return;
      }
      const image = new Image();
      image.onload = () => {
        if (image.naturalWidth === asset.width && image.naturalHeight === asset.height) resolve(image);
        else reject(new Error("Las dimensiones del wordmark no coinciden con su configuración."));
      };
      image.onerror = () => reject(new Error("No se pudo cargar un wordmark. Reintenta la imagen."));
      image.src = asset.src;
    }).catch(error => { marks.delete(asset.src); throw error; });
    marks.set(asset.src, promise);
  }
  return marks.get(asset.src);
}

export async function verifyPng(blob, { width, height }) {
  if (!blob || blob.type !== "image/png" || blob.size <= 24) throw new Error("No se pudo preparar un PNG válido. Reintenta la imagen.");
  const header = new DataView(await blob.slice(0, 24).arrayBuffer());
  if (header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a
      || header.getUint32(12) !== 0x49484452 || header.getUint32(16) !== width || header.getUint32(20) !== height) {
    throw new Error("El PNG no tiene las dimensiones esperadas. Reintenta la imagen.");
  }
  return blob;
}

export async function renderTicket(spec) {
  const [, partner, closecut] = await Promise.all([
    loadFonts(), loadMark(spec.ticket.brand.partnerWordmark), loadMark(spec.ticket.brand.closecutWordmark),
  ]);
  const canvas = document.createElement("canvas");
  try {
    canvas.width = spec.dimensions.width;
    canvas.height = spec.dimensions.height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("No se pudo crear la imagen en este navegador.");
    renderComposition(ctx, spec.ticket, spec.dimensions, { partner, closecut });
    let blob;
    try {
      blob = await new Promise((resolve, reject) => {
        try { canvas.toBlob(resolve, "image/png"); }
        catch { reject(new Error("No se pudo preparar el archivo. Reintenta la imagen.")); }
      });
    } catch (error) {
      throw new Error("No se pudo preparar el archivo. Reintenta la imagen.", { cause: error });
    }
    return await verifyPng(blob, spec.dimensions);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
