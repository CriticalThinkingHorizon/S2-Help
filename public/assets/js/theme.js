(function () {
  var STORAGE_KEY = "s2-theme";
  var root = document.documentElement;

  function readStored() {
    try {
      var value = localStorage.getItem(STORAGE_KEY);
      return value === "light" || value === "dark" ? value : null;
    } catch (error) {
      return null;
    }
  }

  function systemTheme() {
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
      return "light";
    }
    return "dark";
  }

  function updateMeta(theme) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#ffffff" : "#000000");
  }

  function syncToggles(theme) {
    var toggles = document.querySelectorAll("[data-theme-toggle]");
    Array.prototype.forEach.call(toggles, function (toggle) {
      toggle.setAttribute("aria-checked", theme === "light" ? "true" : "false");
    });
  }

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    updateMeta(theme);
    syncToggles(theme);
    return theme;
  }

  var current = applyTheme(readStored() || systemTheme());

  function toggleTheme() {
    current = applyTheme(current === "light" ? "dark" : "light");
    try {
      localStorage.setItem(STORAGE_KEY, current);
    } catch (error) {
      /* storage unavailable, keep the in-page change */
    }
    window.dispatchEvent(new CustomEvent("themechange", { detail: { theme: current } }));
  }

  function bind() {
    var toggles = document.querySelectorAll("[data-theme-toggle]");
    Array.prototype.forEach.call(toggles, function (toggle) {
      toggle.setAttribute("aria-checked", current === "light" ? "true" : "false");
      toggle.addEventListener("click", toggleTheme);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }

  if (window.matchMedia) {
    var query = window.matchMedia("(prefers-color-scheme: light)");
    var onSystemChange = function (event) {
      if (readStored()) return;
      current = applyTheme(event.matches ? "light" : "dark");
      window.dispatchEvent(new CustomEvent("themechange", { detail: { theme: current } }));
    };
    if (query.addEventListener) query.addEventListener("change", onSystemChange);
    else if (query.addListener) query.addListener(onSystemChange);
  }
})();
