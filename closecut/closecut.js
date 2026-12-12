/* Canonical public release configuration. Visible copy is localized in HTML. */
const CLOSECUT_RELEASE = {
  state: "live",
  version15Available: true,
  appStoreURL: "https://apps.apple.com/mx/app/closecut-journal/id6786807402?l=en-GB",
};
document.documentElement.classList.add("js");

(() => {
  const labels = {
    en: ["Check availability", "Visit Support for current availability."],
    es: ["Consultar disponibilidad", "Consulta Soporte para conocer la disponibilidad."],
    pt: ["Consultar disponibilidade", "Consulte o Suporte para saber a disponibilidade."],
  };
  const [fallbackCTA, fallbackStatus] = labels[document.documentElement.lang.slice(0, 2)] || labels.en;
  const header = document.querySelector("[data-closecut-nav]");

  function applyReleaseState(release = CLOSECUT_RELEASE) {
    const available = release.state === "live" && /^https:\/\/apps\.apple\.com\//.test(release.appStoreURL || "");
    const support = header?.querySelector("[data-nav-support]")?.href;
    document.querySelectorAll("[data-release-cta], a[href*='apps.apple.com/mx/app/closecut-journal/id6786807402']").forEach((link) => {
      link.dataset.liveLabel ??= link.textContent.trim();
      link.textContent = available ? link.dataset.liveLabel : fallbackCTA;
      link.href = available ? release.appStoreURL : support || "/closecut/support/";
    });
    document.querySelectorAll("[data-release-status], [data-release-faq]").forEach((element) => {
      element.dataset.liveLabel ??= element.textContent.trim();
      const current = element.matches("[data-release-status]") ? release.version15Available : true;
      element.textContent = available && current ? element.dataset.liveLabel : fallbackStatus;
    });
  }

  applyReleaseState();
  window.CloseCutRelease = { apply: applyReleaseState };

  const toggle = header?.querySelector(".marketing-nav-toggle");
  const nav = header?.querySelector(".marketing-nav");
  const guides = nav?.querySelector("details");
  if (toggle && nav && guides) {
    const label = toggle.querySelector(".sr-only");
    function setMenu(open) {
      toggle.setAttribute("aria-expanded", String(open));
      label.textContent = open ? toggle.dataset.closeLabel : toggle.dataset.openLabel;
      nav.classList.toggle("open", open);
      if (!open) guides.open = false;
    }

    toggle.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
    nav.addEventListener("click", (event) => {
      const link = event.target.closest("a");
      if (!link) return;
      const destination = new URL(link.href);
      if (destination.pathname === location.pathname && destination.hash) {
        const section = document.getElementById(destination.hash.slice(1));
        if (section) {
          section.tabIndex = -1;
          section.focus({ preventScroll: true });
        }
      }
      setMenu(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (guides.open && guides.contains(document.activeElement)) {
        guides.open = false;
        guides.querySelector("summary").focus();
      } else if (nav.classList.contains("open")) {
        setMenu(false);
        toggle.focus();
      }
    });
    document.addEventListener("click", (event) => {
      if (!header.contains(event.target)) setMenu(false);
    });
    header.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
    });
    window.matchMedia("(min-width: 961px)").addEventListener?.("change", () => setMenu(false));
    window.addEventListener("pageshow", () => setMenu(false));
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const reveals = document.querySelectorAll(".reveal");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    reveals.forEach((element) => element.classList.add("visible"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: "0px 0px -8%", threshold: .08 });
  reveals.forEach((element) => observer.observe(element));
})();
