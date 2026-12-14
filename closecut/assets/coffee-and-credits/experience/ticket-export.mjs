import { exportTicket, renderTicket } from "./ticket-renderer.mjs";

// Keep only the most recent request. At most one Canvas is alive at a time.
export function latestImage({ render, createUrl, revokeUrl, onReady, onError }) {
  let version = 0;
  let next;
  let running = false;
  let url;

  function clear() {
    version++;
    next = undefined;
    if (url) revokeUrl(url);
    url = undefined;
  }

  async function drain() {
    running = true;
    try {
      while (next) {
        const job = next;
        next = undefined;
        try {
          const blob = await render(job.spec);
          if (job.version !== version) continue;
          url = createUrl(blob);
          onReady({ spec: job.spec, blob, url });
        } catch (error) {
          if (job.version === version) onError(error);
        }
      }
    } finally {
      running = false;
    }
  }

  return {
    clear,
    prepare(spec) {
      clear();
      next = { spec, version };
      if (!running) void drain();
    },
  };
}

export function mountTicketExport(byId, showHtmlTicket, emitMetric = () => {}) {
  const controls = byId("ccx-export");
  const actionRow = byId("ccx-export-actions");
  const checkbox = byId("ccx-include-reflection");
  const status = byId("ccx-export-status");
  const retry = byId("ccx-export-retry");
  const image = byId("ccx-export-image");
  const download = byId("ccx-download");
  const share = byId("ccx-share");
  const open = byId("ccx-open");
  const fallback = byId("ccx-share-fallback");
  const readable = byId("ccx-readable-ticket");
  let snapshot;
  let file;
  const canShare = payload => {
    try { return typeof navigator.share === "function" && navigator.canShare?.(payload) === true; }
    catch { return false; }
  };

  function hideImage() {
    file = undefined;
    image.removeAttribute("src");
    image.hidden = true;
    actionRow.hidden = true;
    fallback.hidden = true;
    download.removeAttribute("href");
    open.removeAttribute("href");
    share.hidden = true;
    share.disabled = false;
    retry.hidden = true;
  }

  function errorNotice(error) {
    hideImage();
    readable.open = true;
    status.textContent = error.message || "No se pudo preparar la imagen. Puedes reintentar o editar el boleto.";
    retry.hidden = false;
  }

  const resource = latestImage({
    render: renderTicket,
    createUrl: blob => URL.createObjectURL(blob),
    revokeUrl: url => URL.revokeObjectURL(url),
    onReady: ({ spec, blob, url }) => {
      image.width = spec.dimensions.width;
      image.height = spec.dimensions.height;
      image.src = url;
      // The adjacent HTML preview contains the same text for assistive technology.
      image.hidden = false;
      readable.open = false;
      download.href = url;
      download.download = spec.filename;
      open.href = url;
      actionRow.hidden = false;
      if (typeof File === "function") {
        const candidate = new File([blob], spec.filename, { type: "image/png" });
        if (canShare({ files: [candidate] })) file = candidate;
      }
      share.hidden = !file;
      fallback.hidden = Boolean(file);
      emitMetric("ticket_created");
      const format = spec.format === "story" ? "Stories" : "Portrait";
      status.textContent = `Imagen ${format} lista: ${spec.ticket.reflection ? "con reflexión personal" : "sin reflexión"}.`;
    },
    onError: errorNotice,
  });

  function prepare() {
    if (!snapshot) return;
    hideImage();
    resource.clear();
    const format = controls.querySelector('input[name="ticket-format"]:checked')?.value;
    try {
      const spec = exportTicket(snapshot, format, checkbox.checked);
      showHtmlTicket(spec.ticket);
      status.textContent = "Preparando tu imagen…";
      resource.prepare(spec);
    } catch (error) {
      errorNotice(error);
    }
  }

  controls.addEventListener("change", prepare);
  retry.addEventListener("click", () => {
    // The retry button is hidden while busy; move focus to the live status.
    status.focus();
    prepare();
  });
  download.addEventListener("click", event => {
    if (!download.hasAttribute("href")) {
      event.preventDefault();
      status.textContent = "La imagen aún no está lista. Reintenta la preparación.";
      return;
    }
    status.textContent = "Descarga iniciada. Si no aparece el archivo, elige Abrir imagen PNG.";
    emitMetric("ticket_downloaded");
  });
  share.addEventListener("click", async () => {
    if (!file || share.disabled) return;
    const sent = file;
    const payload = { files: [sent] };
    emitMetric("ticket_share_clicked");
    if (!canShare(payload)) {
      fallback.hidden = false;
      status.textContent = "Este navegador no puede compartir el archivo directamente.";
      return;
    }
    share.disabled = true;
    try {
      // Invoke within the gesture, with the prepared file, before any unrelated await.
      await navigator.share(payload);
      if (file === sent) status.textContent = "El menú del dispositivo recibió tu boleto.";
    } catch (error) {
      if (file === sent) {
        status.textContent = error.name === "AbortError" ? "Se cerró el menú. Tu boleto sigue listo."
          : "No se pudo compartir directamente. Puedes descargar o abrir la imagen.";
        if (error.name !== "AbortError") fallback.hidden = false;
      }
    } finally {
      if (file === sent) share.disabled = false;
    }
  });

  return {
    show(next) {
      hideImage();
      resource.clear();
      status.textContent = "";
      snapshot = next;
      controls.hidden = !next;
      checkbox.checked = false;
      readable.open = true;
      byId("ccx-export-privacy").hidden = !next?.reflection;
      controls.querySelector('input[value="story"]').checked = true;
      if (next) prepare();
      else showHtmlTicket(null);
    },
  };
}
