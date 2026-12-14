import { chooseMovie, countCharacters, createState, finish, goBack, limits, resolveEntry, start, writeReflection } from "./state.mjs";
import { mountTicketExport } from "./ticket-export.mjs";
import { mountMovieSearch } from "./movie-search.mjs";
import { mountMetrics } from "../metrics/client.mjs";

const byId = id => document.getElementById(id);

function init() {
  const config = JSON.parse(byId("ccx-config").textContent);
  const resolved = resolveEntry(config, location);
  const metrics = mountMetrics(resolved?.entry ?? config.entry,
    resolved?.entry.channel === "qr" ? "qr_landing_view" : null);
  const announcement = byId("ccx-announcement");
  byId("ccx-fallback").hidden = true;
  if (!resolved) {
    const requested = location.search || location.hash.startsWith("#edicion-");
    if (requested) {
      byId("chooser-title")?.focus();
      announcement.textContent = "No encontramos esa edición. Elige una de la colección.";
    }
    return;
  }

  const { edition, entry } = resolved;
  let state = createState(entry);
  const flow = byId("ccx-flow");
  const progress = byId("ccx-progress");
  const draft = byId("ccx-draft");
  const form = byId("ccx-movie-form");
  const reflectionForm = byId("ccx-reflection-form");
  const title = byId("ccx-title");
  const year = byId("ccx-year");
  const reflection = byId("ccx-reflection");
  const counter = byId("ccx-reflection-counter");
  const draftMenu = byId("ccx-draft-menu");
  const sections = [...flow.querySelectorAll("[data-step]")];
  const steps = {
    invitation: "Acto I · Recuerda · Paso 1 de 4",
    movie: "Acto I · Recuerda · Paso 2 de 4",
    reflection: "Acto II · Reflexiona · Paso 3 de 4",
    ticket: "Acto III · Conserva · Paso 4 de 4",
  };

  byId("ccx-edition").textContent = `${edition.id} · ${edition.name}`;
  byId("ccx-question").textContent = edition.question;
  byId("ccx-welcome").textContent = edition.experience.welcome;
  byId("ccx-reflection-prompt").textContent = edition.experience.reflectionPrompt;
  reflection.placeholder = edition.experience.reflectionPlaceholder;
  byId("ccx-chooser")?.setAttribute("hidden", "");
  flow.style.setProperty("--ccx-edition", edition.color);
  flow.hidden = false;
  flow.querySelector('[data-action="start"]').hidden = false;

  const appLink = byId("ccx-app-link");
  if (appLink.href.startsWith("https://apps.apple.com/") && /Android/i.test(navigator.userAgent)) {
    byId("ccx-platform").hidden = false;
    appLink.href = appLink.dataset.home;
    appLink.textContent = "Descubre CloseCut";
  }

  function showError(field, message = "") {
    const error = byId(`${field.id}-error`);
    error.textContent = message;
    error.hidden = !message;
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }

  function updateCounter() {
    const count = countCharacters(reflection.value);
    counter.textContent = `${count} de ${limits.reflection} caracteres`;
  }

  function showTicket(ticket) {
    byId("ccx-ticket-edition").textContent = ticket ? ` · ${ticket.edition.id} · ${ticket.edition.name}` : "";
    byId("ccx-result").textContent = ticket?.result ?? "";
    byId("ccx-ticket-title").textContent = ticket?.movie.title ?? "";
    const ticketYear = byId("ccx-ticket-year");
    ticketYear.textContent = ticket?.movie.year ?? "";
    ticketYear.hidden = !ticket?.movie.year;
    const quote = byId("ccx-ticket-reflection");
    quote.textContent = ticket?.reflection ?? "";
    quote.hidden = !ticket?.reflection;
  }

  const ticketExport = mountTicketExport(byId, showTicket, metrics.emit);
  let selectedMovie = null;
  const search = mountMovieSearch(byId, (result, mode) => {
    selectedMovie = { result, mode };
    title.value = result.title;
    year.value = result.year ?? "";
    showError(title);
    showError(year);
    form.querySelector('button[type="submit"]').focus();
  });

  function render({ focus = true, message = "" } = {}) {
    progress.textContent = steps[state.currentStep];
    progress.hidden = false;
    for (const section of sections) section.hidden = section.dataset.step !== state.currentStep;
    byId("ccx-selected-movie").textContent = state.movie?.title ?? "";
    ticketExport.show(state.ticketSnapshot);
    if (state.currentStep !== "movie") search?.clear();
    draft.hidden = state.currentStep === "invitation" && !title.value && !year.value && !reflection.value;
    draftMenu.open = false;
    if (focus) sections.find(section => !section.hidden).querySelector("[data-focus]").focus();
    announcement.textContent = message;
  }

  function clearDraft(message, focus = true) {
    state = createState(entry);
    selectedMovie = null;
    form.reset();
    reflectionForm.reset();
    for (const field of [title, year, reflection]) showError(field);
    updateCounter();
    render({ focus, message });
  }

  function submitReflection(skipReflection) {
    state = writeReflection(state, reflection.value);
    const next = finish(state, { campaign: config.campaign, edition, brand: config.brand }, { skipReflection });
    showError(reflection, next.error);
    if (next.error) {
      announcement.textContent = next.error;
      reflection.focus();
      return;
    }
    state = next.state;
    reflection.value = state.reflection;
    updateCounter();
    render({ message: "Tu boleto está listo para revisar en pantalla." });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const next = chooseMovie(state, title.value, year.value, selectedMovie);
    showError(title, next.errors.title);
    showError(year, next.errors.year);
    if (next.errors.title || next.errors.year) {
      announcement.textContent = next.errors.title || next.errors.year;
      (next.errors.title ? title : year).focus();
      return;
    }
    if (state.currentStep === "movie" && next.state.currentStep === "reflection") metrics.emit("movie_selected");
    state = next.state;
    render();
  });

  reflectionForm.addEventListener("submit", event => {
    event.preventDefault();
    submitReflection(false);
  });

  for (const field of [title, year, reflection]) {
    field.addEventListener("input", () => {
      showError(field);
      announcement.textContent = "";
      if (field === title || field === year) selectedMovie = null;
      if (field === reflection) {
        const previous = countCharacters(state.reflection);
        state = writeReflection(state, reflection.value);
        updateCounter();
        const count = countCharacters(reflection.value);
        if (count > limits.reflection && previous <= limits.reflection) {
          announcement.textContent = "Superaste el límite de 280 caracteres. Puedes editar o continuar sin reflexión.";
        }
      }
    });
  }

  flow.addEventListener("click", event => {
    const action = event.target.closest("button[data-action]")?.dataset.action;
    switch (action) {
      case "start":
        if (state.currentStep === "invitation") metrics.emit("experience_started");
        state = start(state);
        render();
        break;
      case "back":
        state = goBack(state);
        render();
        break;
      case "skip":
        submitReflection(true);
        break;
      case "restart":
        metrics.resetDraft();
        clearDraft("La experiencia se reinició y tu borrador se eliminó.");
        break;
      case "delete":
        metrics.resetDraft();
        clearDraft("Borrador eliminado.");
        break;
    }
  });

  addEventListener("pagehide", () => clearDraft("", false));
  // Clear again after a back/forward restoration, including restored DOM form values.
  addEventListener("pageshow", event => {
    if (event.persisted) clearDraft("", false);
  });
  clearDraft("", Boolean(byId("ccx-chooser")));
}

init();
