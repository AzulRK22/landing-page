(() => {
  const demo = document.querySelector("[data-memory-demo]");
  if (!demo) return;

  const kind = demo.querySelector("#memory-kind");
  const title = demo.querySelector("#memory-title");
  const reflection = demo.querySelector("#memory-reflection");
  const prompt = demo.querySelector("#memory-prompt");
  const preview = demo.querySelector("#memory-preview");
  const copy = demo.querySelector("#copy-memory");
  const status = demo.querySelector("#memory-status");

  function update() {
    const option = kind.selectedOptions[0];
    prompt.textContent = option.dataset.prompt;
    const heading = title.value.trim() || option.textContent;
    const note = reflection.value.trim();
    preview.textContent = note ? `${heading}\n${note}` : heading;
    status.textContent = "";
  }

  kind.addEventListener("change", update);
  title.addEventListener("input", update);
  reflection.addEventListener("input", update);
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(preview.textContent);
      status.textContent = copy.dataset.success;
    } catch {
      status.textContent = copy.dataset.failure;
    }
  });
  addEventListener("pagehide", () => {
    title.value = "";
    reflection.value = "";
    kind.selectedIndex = 0;
    update();
  });
  update();
  demo.hidden = false;
})();
