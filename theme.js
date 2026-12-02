"use strict";

(() => {
  const key = "codex-map-theme";
  const root = document.documentElement;
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const browserColor = document.querySelector('meta[name="theme-color"]');

  function updateBrowserColor() {
    const preference = root.dataset.theme;
    const isDark = preference ? preference === "dark" : systemTheme.matches;
    browserColor.content = isDark ? "#111820" : "#f5f4ed";
  }

  function applyTheme(preference) {
    if (preference === "light" || preference === "dark") {
      root.dataset.theme = preference;
    } else {
      delete root.dataset.theme;
    }
    updateBrowserColor();
  }

  let savedTheme;
  try {
    savedTheme = localStorage.getItem(key);
  } catch {
    // The theme can still be changed for the current page.
  }
  applyTheme(savedTheme);
  systemTheme.addEventListener("change", updateBrowserColor);

  document.addEventListener("DOMContentLoaded", () => {
    const select = document.getElementById("theme-select");
    select.value = root.dataset.theme ?? "system";
    select.hidden = false;
    select.addEventListener("change", () => {
      applyTheme(select.value);
      try {
        localStorage.setItem(key, select.value);
      } catch {
        // The selected theme remains active until the page closes.
      }
    });
  });
})();
