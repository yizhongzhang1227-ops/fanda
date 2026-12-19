// Apply the saved palette before painting. This preference never enters an order.
const appearancePicker = (() => {
  const key = "saig.fanda.appearance.v1";
  const modes = new Map([
    ["system", "跟随系统"],
    ["light", "浅色（白）"],
    ["dark", "深色（黑）"],
    ["native", "原生风格"],
  ]);
  const system = matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  const bar = document.querySelector('meta[name="theme-color"]');
  let choice = "native";

  function apply(value) {
    choice = modes.has(value) ? value : "native";
    const palette = choice === "system" ? (system.matches ? "dark" : "light") : choice;
    // Repaint text and background together, even on controls with hover transitions.
    if (document.body) root.classList.add("fd-switching");
    if (palette === "native") delete root.dataset.appearance;
    else root.dataset.appearance = palette;
    bar.content = { native: "#125d42", light: "#ffffff", dark: "#17181b" }[palette];
    if (document.body) {
      void root.offsetWidth;
      root.classList.remove("fd-switching");
    }
    const select = document.getElementById("appearance");
    if (select) {
      select.value = choice;
      select.title = "外观 · " + modes.get(choice);
    }
  }
  function restore() {
    try {
      apply(localStorage.getItem(key));
    } catch {
      apply(choice);
    }
  }
  restore();
  const sync = () => {
    if (choice === "system") apply(choice);
  };
  if (system.addEventListener) system.addEventListener("change", sync);
  else system.addListener(sync);
  window.addEventListener("storage", (e) => {
    if (e.key === key || e.key === null) restore();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) restore();
  });
  document.addEventListener("change", (e) => {
    if (e.target.id !== "appearance") return;
    apply(e.target.value);
    try {
      localStorage.setItem(key, choice);
    } catch {
      // Storage may be unavailable. Keep the selection for this visit.
    }
  });
  return () => `<label class="fd-look">外观
    <select id="appearance" aria-label="外观" title="外观 · ${modes.get(choice)}">
      ${[...modes].map(([id, title]) =>
        `<option value="${id}"${id === choice ? " selected" : ""}>${title}</option>`
      ).join("")}
    </select>
  </label>`;
})();
