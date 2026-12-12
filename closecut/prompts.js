(() => {
  const prompts = {
    film: [
      "Which moment would you describe to someone without spoiling the story?",
      "What did the film let you understand without saying it out loud?",
      "Which sound or image kept returning after the credits?",
      "What did you expect to feel, and what did you actually feel?",
    ],
    series: [
      "Which small decision changed how you saw a character?",
      "What made you want to stay with this world for another episode?",
      "What scene would you point to if someone asked what the season was really about?",
    ],
    rewatch: [
      "What did you notice this time that you missed the first time?",
      "Which scene landed differently, and what changed in your life since the first watch?",
      "What did you remember incorrectly before pressing play?",
    ],
  };

  const kind = document.querySelector("#prompt-kind");
  const output = document.querySelector("#journal-prompt");
  const status = document.querySelector("#prompt-status");
  const copy = document.querySelector("#copy-prompt");
  let index = 0;

  function showPrompt() {
    output.textContent = prompts[kind.value][index];
    status.textContent = "";
  }

  kind.addEventListener("change", () => {
    index = 0;
    showPrompt();
  });
  document.querySelector("#next-prompt").addEventListener("click", () => {
    index = (index + 1) % prompts[kind.value].length;
    showPrompt();
    window.closeCutAnalytics?.track("prompt_generate", { location: "movie-journal" });
  });
  copy.hidden = !navigator.clipboard;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(output.textContent);
      status.textContent = "Prompt copied.";
      window.closeCutAnalytics?.track("prompt_copy", { location: "movie-journal" });
    } catch {
      status.textContent = "Could not copy automatically. Select the prompt to copy it.";
    }
  });
  document.querySelector("#prompt-actions").hidden = false;
})();
