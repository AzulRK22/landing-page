import { path, validEventContext } from "./contract.mjs";

const disabled = Object.freeze({ mode: "disabled" });
const oncePerDocument = new Set(["campaign_view", "qr_landing_view"]);
const oncePerDraft = new Set(["experience_started", "movie_selected", "ticket_created"]);

// No live configuration is supplied by this build. Approval and consent must
// come from reviewed code; a URL can only select the local simulation.
export function metricsConfig(location, live = disabled) {
  const modes = new URLSearchParams(location.search).getAll("metricas");
  if (modes.length === 1 && ["mock", "mock-error"].includes(modes[0]) && location.protocol === "http:"
    && ["localhost", "127.0.0.1"].includes(location.hostname)
    && location.pathname.startsWith("/_campaign-preview/generated/")) return { mode: modes[0] };
  if (live.mode === "live" && live.approved === true && typeof live.maySend === "function" && URL.canParse(live.endpoint)) {
    const url = new URL(live.endpoint);
    if (url.protocol === "https:" && url.pathname === path && !url.search && !url.username && !url.password && !url.hash) {
      return { mode: "live", endpoint: url.href, maySend: live.maySend };
    }
  }
  return disabled;
}

export function createMetrics(context, config = disabled, transport) {
  const documentEvents = new Set();
  const draftEvents = new Set();

  return {
    emit(eventType, destination = null) {
      if (config.mode === "disabled") return;
      const payload = {
        campaign_id: context.campaignId,
        edition_id: context.editionId ?? null,
        location_id: context.locationId ?? null,
        entry_channel: context.channel,
        event_type: eventType,
        destination_location_id: destination,
      };
      if (!validEventContext(payload)) return;
      const seen = oncePerDocument.has(eventType) ? documentEvents : oncePerDraft.has(eventType) ? draftEvents : null;
      if (seen?.has(eventType)) return;
      try {
        if (config.mode === "live" && !config.maySend?.()) return;
        seen?.add(eventType);
        void Promise.resolve(transport(payload)).catch(() => {});
      } catch { /* Measurement must not break the campaign. */ }
    },
    resetDraft() { draftEvents.clear(); },
  };
}

export function liveTransport(endpoint, fetcher = fetch) {
  return payload => fetcher(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    keepalive: true, redirect: "error", credentials: "omit", referrerPolicy: "no-referrer",
    cache: "no-store",
  });
}

function mockTransport(document, fail) {
  const panel = document.createElement("details");
  panel.className = "cc-metrics-mock";
  const title = document.createElement("summary");
  title.textContent = fail ? "Métricas simuladas · fallo de prueba" : "Métricas simuladas · solo este documento";
  const list = document.createElement("ul");
  panel.append(title, list);
  document.body.append(panel);
  const counts = new Map();
  return payload => {
    if (fail) return Promise.reject(new Error("Simulated failure"));
    const name = payload.event_type;
    const entry = counts.get(name) ?? { row: document.createElement("li"), count: 0 };
    if (!entry.count) list.append(entry.row);
    entry.row.textContent = `${name}: ${++entry.count}`;
    counts.set(name, entry);
  };
}

export function mountMetrics(context, view) {
  const config = metricsConfig(location);
  if (config.mode === "disabled") return createMetrics(context);
  const transport = config.mode === "live" ? liveTransport(config.endpoint) : mockTransport(document, config.mode === "mock-error");
  const metrics = createMetrics(context, config, transport);
  function onLink(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    const link = event.target.closest?.("a[data-metric-event]");
    if (!link?.hasAttribute("href")) return;
    const kind = link.dataset.metricEvent;
    if (kind === "app_store_clicked" && new URL(link.href).origin !== "https://apps.apple.com") return;
    metrics.emit(kind, link.dataset.metricDestination ?? null);
  }
  document.addEventListener("click", onLink);
  document.addEventListener("auxclick", onLink);
  if (view) metrics.emit(view);
  return metrics;
}
