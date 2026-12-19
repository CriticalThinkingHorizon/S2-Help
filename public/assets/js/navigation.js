import { setHash } from "./utils.js";

const sections = {
  quiz: document.getElementById("section-quiz"),
  kaihen: document.getElementById("section-kaihen"),
  scripts: document.getElementById("section-scripts"),
  brickwall: document.getElementById("section-brickwall"),
  faq: document.getElementById("section-faq"),
  tutorials: document.getElementById("section-tutorials"),
  exploits: document.getElementById("section-exploits"),
  resources: document.getElementById("section-resources"),
  archive: document.getElementById("section-archive"),
  admin: document.getElementById("section-admin"),
  game: document.getElementById("section-game")
};

const menuLinks = document.querySelectorAll("nav.menu [data-section]");
const sidebar = document.getElementById("sidebar");
const menuToggle = document.getElementById("menu-toggle");
const sidebarClose = document.getElementById("sidebar-close");
const sidebarBackdrop = document.getElementById("sidebar-backdrop");
const page = document.querySelector(".page");
const mobileQuery = window.matchMedia("(max-width: 960px)");

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isSidebarOpen() {
  return document.body.classList.contains("sidebar-open");
}

function syncSidebarAccessibility() {
  const isMobile = mobileQuery.matches;
  const open = isSidebarOpen();

  if (sidebar) {
    if (isMobile && !open) sidebar.setAttribute("inert", "");
    else sidebar.removeAttribute("inert");
  }
  if (page) {
    if (isMobile && open) page.setAttribute("inert", "");
    else page.removeAttribute("inert");
  }
  if (menuToggle) {
    menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (sidebarBackdrop) {
    sidebarBackdrop.setAttribute("aria-hidden", open ? "false" : "true");
  }
}

function setSidebarOpen(open, restoreFocus) {
  if (!sidebar) return;
  const wasOpen = isSidebarOpen();
  document.body.classList.toggle("sidebar-open", open);
  syncSidebarAccessibility();

  if (open && !wasOpen) {
    const target = sidebar.querySelector(".nav-link.active") || sidebar.querySelector("a, button");
    if (target) target.focus({ preventScroll: true });
  } else if (!open && wasOpen && restoreFocus && menuToggle && mobileQuery.matches) {
    menuToggle.focus({ preventScroll: true });
  }
}

export function showSection(name) {
  Object.keys(sections).forEach(function (key) {
    sections[key].classList.toggle("visible", key === name);
  });
  menuLinks.forEach(function (link) {
    const active = link.getAttribute("data-section") === name;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  window.scrollTo({
    top: 0,
    behavior: prefersReducedMotion() ? "auto" : "smooth"
  });
  setSidebarOpen(false, true);
  document.dispatchEvent(new CustomEvent("sectionchange", { detail: { name: name } }));
}

export function sectionExists(name) {
  return Boolean(sections[name]);
}

export function initNavigation() {
  menuLinks.forEach(function (link) {
    link.addEventListener("click", function (event) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const name = link.getAttribute("data-section");
      if (!sections[name]) return;
      event.preventDefault();
      showSection(name);
      setHash(name);
    });
  });

  if (menuToggle) {
    menuToggle.addEventListener("click", function () {
      setSidebarOpen(!isSidebarOpen(), true);
    });
  }
  if (sidebarClose) {
    sidebarClose.addEventListener("click", function () {
      setSidebarOpen(false, true);
    });
  }
  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener("click", function () {
      setSidebarOpen(false, true);
    });
  }
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && isSidebarOpen()) {
      setSidebarOpen(false, true);
    }
  });

  if (mobileQuery.addEventListener) {
    mobileQuery.addEventListener("change", syncSidebarAccessibility);
  } else if (mobileQuery.addListener) {
    mobileQuery.addListener(syncSidebarAccessibility);
  }
  syncSidebarAccessibility();
}
