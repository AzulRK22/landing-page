const canvas = document.querySelector("#ticket");
const status = document.querySelector("#status");
const create = document.querySelector("#create");
const download = document.querySelector("#download");
const openImage = document.querySelector("#open");
const headline = "Álbum de imágenes, café y películas";
const body = "¿Qué película volverías a ver por primera vez? Una mañana cálida, con café y una canción que todavía recuerdo. ".repeat(4)
  + "Unapalabraextremadamentelargaparaverificarelajustedeunagrafíasinespacios.";
let imageUrl;

function releaseImage() {
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = undefined;
  for (const link of [download, openImage]) {
    link.removeAttribute("href");
    link.hidden = true;
  }
}

function wrapText(ctx, text, width) {
  const lines = [];
  const segmenter = new Intl.Segmenter("es-MX", { granularity: "grapheme" });
  let line = "";
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= width) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const { segment } of segmenter.segment(word)) {
      if (ctx.measureText(line + segment).width > width) {
        lines.push(line);
        line = "";
      }
      line += segment;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function generate() {
  create.disabled = true;
  releaseImage();
  delete status.dataset.result;
  status.textContent = "Cargando tipografías…";
  try {
    const display = '700 84px Syne';
    const functional = '500 52px "DM Sans"';
    const fonts = await Promise.all([
      document.fonts.load(display, headline),
      document.fonts.load(functional, body),
    ]);
    if (fonts.some((faces) => !faces.length || faces.some((face) => face.status !== "loaded"))) {
      throw new Error("No se cargaron las fuentes reales Syne y DM Sans.");
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D no disponible.");
    ctx.fillStyle = "#F4EBDD";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#382820";
    let y = 200;
    for (const [font, content, lineHeight] of [[display, headline, 100], [functional, body, 74]]) {
      ctx.font = font;
      for (const line of wrapText(ctx, content, 880)) {
        if (y > 1820 || ctx.measureText(line).width > 880) throw new Error("El texto desborda.");
        ctx.fillText(line, 100, y);
        y += lineHeight;
      }
      y += 60;
    }

    const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png?.size || png.type !== "image/png") throw new Error("No se produjo un Blob PNG.");
    const header = new DataView(await png.slice(0, 24).arrayBuffer());
    if (header.getUint32(0) !== 0x89504e47 || header.getUint32(16) !== 1080 || header.getUint32(20) !== 1920) {
      throw new Error("Firma o dimensiones PNG incorrectas.");
    }
    imageUrl = URL.createObjectURL(png);
    for (const link of [download, openImage]) {
      link.href = imageUrl;
      link.hidden = false;
    }
    status.dataset.result = "pass";
    status.textContent = `Syne y DM Sans cargadas; PNG 1080 × 1920, ${png.size} bytes.`;
  } catch (error) {
    status.dataset.result = "fail";
    status.textContent = error.message;
  } finally {
    create.disabled = false;
  }
}

create.addEventListener("click", generate);
addEventListener("pagehide", releaseImage);
addEventListener("pageshow", (event) => {
  if (event.persisted) generate();
});
generate();
