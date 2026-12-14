import { isSearchResponse, movieSearch, normalizeQuery, readBoundedJson } from "./movie-contract.mjs";

const disabled = Object.freeze({ mode: "disabled", endpoint: null, authorized: false });

// This build deliberately has no live endpoint or authorization. A future
// reviewed activation also needs a specific connect-src origin in generated HTML.
export function searchConfig(location, live = disabled) {
  const mode = new URLSearchParams(location.search).getAll("catalogo");
  if (mode.length === 1 && mode[0] === "mock" && location.protocol === "http:"
    && ["localhost", "127.0.0.1"].includes(location.hostname)
    && location.pathname.startsWith("/_campaign-preview/generated/")) return { mode: "mock" };
  if (live.mode === "live" && live.authorized === true && URL.canParse(live.endpoint)) {
    const url = new URL(live.endpoint);
    if (url.protocol === "https:" && url.pathname === movieSearch.path
      && !url.search && !url.hash && !url.username && !url.password) return { mode: "live", endpoint: url.href };
  }
  return disabled;
}

export function liveSearch(endpoint, fetcher = fetch) {
  return async (query, signal) => {
    const response = await fetcher(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, locale: movieSearch.locale }),
      signal, credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw new Error("Search unavailable");
    const payload = await readBoundedJson(response, movieSearch.responseBytes);
    if (!isSearchResponse(payload)) throw new Error("Invalid search response");
    return payload;
  };
}

export function searchController({ provider, notify, debounceMs = 300, timeoutMs = 4500 }) {
  let timer;
  let generation = 0;
  let active;

  function cancel() {
    generation++;
    clearTimeout(timer);
    active?.abort();
    active = undefined;
  }

  async function run(query, version) {
    const request = new AbortController();
    active = request;
    notify({ state: "loading" });
    let timeout;
    const expiry = new Promise((_, reject) => {
      timeout = setTimeout(() => {
        reject(new Error("Search timeout"));
        request.abort();
      }, timeoutMs);
    });
    try {
      const payload = await Promise.race([provider(query, request.signal), expiry]);
      if (version !== generation) return;
      if (!isSearchResponse(payload)) throw new Error();
      notify({ state: payload.results.length ? "results" : "empty", results: payload.results });
    } catch {
      if (version === generation) notify({ state: "error" });
    } finally {
      clearTimeout(timeout);
      if (active === request) active = undefined;
    }
  }

  return {
    cancel,
    search(value, { immediate = false } = {}) {
      cancel();
      const query = normalizeQuery(value);
      if (!query) {
        notify({ state: value ? "invalid" : "idle" });
        return;
      }
      const version = generation;
      if (immediate) void run(query, version);
      else {
        notify({ state: "pending" });
        timer = setTimeout(() => void run(query, version), debounceMs);
      }
    },
  };
}

const statusCopy = {
  idle: "", pending: "", invalid: "Escribe entre 2 y 80 caracteres para buscar.",
  loading: "Buscando películas…",
  empty: "No encontramos coincidencias. Prueba otro término o escribe el título manualmente.",
  error: "La búsqueda no está disponible ahora. Reintenta o escribe el título manualmente.",
};

export function mountMovieSearch(byId, onSelect) {
  const config = searchConfig(location);
  if (config.mode === "disabled") return null;
  const panel = byId("ccx-search-panel");
  const field = byId("ccx-search-term");
  const results = byId("ccx-search-results");
  const status = byId("ccx-search-status");
  const retry = byId("ccx-search-retry");
  const controller = searchController({
    provider: config.mode === "mock"
      ? async query => (await import("./movie-mock.mjs")).mockResults(query)
      : liveSearch(config.endpoint),
    notify({ state, results: rows = [] }) {
      const wasRetry = document.activeElement === retry;
      results.replaceChildren();
      if (wasRetry && state !== "error") field.focus();
      retry.hidden = state !== "error";
      results.setAttribute("aria-busy", String(state === "loading"));
      status.textContent = state === "results" ? `${rows.length} resultado(s). Elige una película o usa la captura manual.` : statusCopy[state];
      for (const result of rows) {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = [
          result.title,
          result.year ?? "Año sin confirmar",
          result.originalTitle,
        ].filter(Boolean).join(" · ");
        button.addEventListener("click", () => {
          onSelect(result, config.mode);
          clear();
          status.textContent = "Película seleccionada. Revisa el título y el año antes de continuar.";
        });
        item.append(button);
        results.append(item);
      }
    },
  });

  function clear() {
    controller.cancel();
    field.value = "";
    results.replaceChildren();
    status.textContent = "";
    retry.hidden = true;
    results.setAttribute("aria-busy", "false");
  }

  byId("ccx-search-mock").hidden = config.mode !== "mock";
  panel.hidden = false;
  field.addEventListener("input", event => {
    if (!event.isComposing) controller.search(field.value);
  });
  field.addEventListener("compositionend", () => controller.search(field.value));
  byId("ccx-search-form").addEventListener("submit", event => {
    event.preventDefault();
    controller.search(field.value, { immediate: true });
  });
  retry.addEventListener("click", () => controller.search(field.value, { immediate: true }));
  return { clear };
}
