import { getHash, setHash } from "./utils.js";
import { initNavigation, showSection, sectionExists } from "./navigation.js?v=20261217b";
import { initGlobalSearch } from "./search.js?v=20261217d";
import { initQuiz } from "./quiz.js?v=20261104h";
import { initKaihen } from "./kaihen.js?v=20261118e";
import { initScripts } from "./scripts.js?v=20261217d";
import { initBrickWall } from "./brick-wall.js?v=20261219c";
import { initFaq } from "./faq.js";
import { initTutorials } from "./tutorials.js?v=20261104f";
import { initExploits } from "./exploits.js";
import { initResources } from "./resources.js?v=20261215a";
import { initArchive } from "./archive.js?v=20261215b";
import { initKernelGame } from "./kernel-game.js?v=20261104l";
import { createFaqStats } from "./faq-stats.js";
import { initAlert } from "./alert.js";
import { initAdmin } from "./admin.js?v=20261219b";

function initLastUpdated() {
  const el = document.getElementById("last-updated-date");
  if (!el) return;

  const modified = new Date(document.lastModified);
  if (isNaN(modified.getTime())) return;

  el.setAttribute("datetime", modified.toISOString().slice(0, 10));
  el.textContent = modified.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

async function boot() {
  initAlert();
  initLastUpdated();
  initNavigation();

  let brickWallPromise = null;
  function ensureBrickWall() {
    if (!brickWallPromise) {
      brickWallPromise = initBrickWall().catch(function (error) {
        brickWallPromise = null;
        console.error("Failed to initialize the brick wall:", error);
      });
    }
    return brickWallPromise;
  }

  let adminPromise = null;
  function ensureAdmin() {
    if (!adminPromise) {
      adminPromise = initAdmin().catch(function (error) {
        adminPromise = null;
        console.error("Failed to initialize the admin section:", error);
      });
    }
    return adminPromise;
  }

  document.addEventListener("sectionchange", function (event) {
    if (event.detail && event.detail.name === "brickwall") ensureBrickWall();
    if (event.detail && event.detail.name === "admin") ensureAdmin();
  });

  const quiz = await initQuiz();

  let statsTracker = null;
  const faq = await initFaq({
    onOpen(faqId) {
      if (statsTracker) statsTracker.trackOpen(faqId);
    }
  });

  statsTracker = createFaqStats({
    onStats(stats) {
      faq.reorderByPopularity(stats);
    }
  });

  const tutorials = await initTutorials();
  await initKaihen();
  const scripts = await initScripts();
  await initExploits();

  await initResources();
  await initArchive();
  initKernelGame();

  function scrollToTarget(id, block) {
    const target = document.getElementById(id);
    if (!target) return;
    requestAnimationFrame(function () {
      target.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: block || "center"
      });
      target.classList.add("search-target");
      setTimeout(function () {
        target.classList.remove("search-target");
      }, 1800);
    });
  }

  function navigateFromSearch(target) {
    if (!target || !sectionExists(target.section)) return;
    if (target.section === "faq" && target.id) {
      showSection("faq");
      faq.clearSearch();
      faq.openById(target.id);
      setHash(target.id);
      scrollToTarget(target.id, "center");
      return;
    }
    if (target.section === "tutorials" && target.id) {
      showSection("tutorials");
      tutorials.openById(target.id);
      setHash(target.id);
      scrollToTarget(target.id, "start");
      return;
    }
    if (target.section === "scripts" && target.id) {
      showSection("scripts");
      scripts.openById(target.id);
      setHash(target.id);
      scrollToTarget(target.id, "start");
      return;
    }
    showSection(target.section);
    if (target.id) {
      setHash(target.id);
      scrollToTarget(target.id, "center");
    } else {
      setHash(target.section);
    }
  }

  initGlobalSearch({ onNavigate: navigateFromSearch }).catch(function (error) {
    console.error("Failed to initialize global search:", error);
  });

  function applyHashState() {
    const path = location.pathname.replace(/\/+$/, "");
    if (path === "/admin" || path.endsWith("/admin")) {
      showSection("admin");
      return;
    }

    const hash = getHash();

    if (!hash) {
      showSection("quiz");
      return;
    }

    if (sectionExists(hash)) {
      showSection(hash);
      return;
    }

    if (hash.indexOf("tutorial-") === 0) {
      showSection("tutorials");
      tutorials.openById(hash);
      scrollToTarget(hash, "start");
      return;
    }

    if (hash.indexOf("faq-") === 0) {
      showSection("faq");
      faq.clearSearch();
      faq.openById(hash);
      scrollToTarget(hash, "center");
      return;
    }

    if (hash.indexOf("resource-") === 0) {
      showSection("resources");
      scrollToTarget(hash, "center");
      return;
    }

    if (hash.indexOf("script-") === 0) {
      showSection("scripts");
      scripts.openById(hash);
      scrollToTarget(hash, "start");
      return;
    }

    if (hash.indexOf("exploit-") === 0) {
      showSection("exploits");
      scrollToTarget(hash, "center");
      return;
    }

    if (hash.indexOf("archive-") === 0) {
      showSection("archive");
      scrollToTarget(hash, "center");
      return;
    }

    showSection("quiz");
  }

  window.addEventListener("popstate", function () {
    quiz.handlePopState();
    applyHashState();
  });
  window.addEventListener("hashchange", applyHashState);
  applyHashState();
  document.body.classList.remove("booting");
}

boot().catch(function (error) {
  document.body.classList.remove("booting");
  console.error("Failed to initialize the application:", error);
});
