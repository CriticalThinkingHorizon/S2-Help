import { el, fetchJSON, slugify } from "./utils.js";

const DEFAULT_LIMIT = 30;

function flattenText(value) {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(flattenText).join(" ");
  if (typeof value === "object") {
    return Object.keys(value).map(function (key) {
      return flattenText(value[key]);
    }).join(" ");
  }
  return "";
}

function stripHtml(value) {
  return String(value == null ? "" : value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function makeEntry(category, title, body, href, target, subtitle) {
  const cleanTitle = stripHtml(title);
  const cleanBody = stripHtml(body);
  const cleanSubtitle = stripHtml(subtitle || "");
  return {
    category: category,
    subtitle: cleanSubtitle,
    title: cleanTitle,
    body: cleanBody,
    href: href,
    target: target,
    searchText: (category + " " + cleanSubtitle + " " + cleanTitle + " " + cleanBody).toLowerCase()
  };
}

function buildEntries(data) {
  const entries = [];
  const usedFaqIds = {};

  data.faq.forEach(function (item) {
    const baseId = item.id || "faq-" + slugify(item.q);
    let id = baseId;
    let suffix = 2;
    while (usedFaqIds[id]) {
      id = baseId + "-" + suffix;
      suffix++;
    }
    usedFaqIds[id] = true;
    entries.push(makeEntry(
      "FAQ",
      item.q,
      flattenText(item.a),
      "#" + id,
      { section: "faq", id: id }
    ));
  });

  const kaihen = data.kaihen;
  if (kaihen) {
    entries.push(makeEntry(
      "kaiHEN",
      "kaiHEN overview",
      [
        kaihen.intro,
        kaihen.possibilities,
        kaihen.warning,
        kaihen.safety,
        kaihen.precheckQuestion,
        kaihen.precheckHint,
        kaihen.blocked,
        kaihen.entrypointQuestion,
        kaihen.entrypointHint,
        kaihen.none
      ].map(flattenText).join(" "),
      "#kaihen",
      { section: "kaihen" }
    ));
    (kaihen.entrypoints || []).forEach(function (entrypoint) {
      entries.push(makeEntry(
        "kaiHEN",
        entrypoint.title || entrypoint.label,
        [entrypoint.label, entrypoint.summary].join(" "),
        "#kaihen",
        { section: "kaihen" },
        "Entrypoint guide"
      ));
    });
  }

  if (data.scripts) {
    (data.scripts.scripts || []).forEach(function (script) {
      const id = "script-" + script.id;
      entries.push(makeEntry(
        "Quick Scripts",
        script.name,
        [
          script.summary,
          script.risk,
          script.tag,
          script.requirements,
          (script.snippets || []).map(function (snippet) {
            return [snippet.label, snippet.lang, snippet.code].join(" ");
          }),
          script.notes
        ].map(flattenText).join(" "),
        "#" + id,
        { section: "scripts", id: id },
        "Copy-paste commands"
      ));
    });
  }

  data.resources.forEach(function (group) {
    (group.items || []).forEach(function (item) {
      const id = "resource-" + (item.id || slugify(item.title));
      const isInternal = typeof item.url === "string" && item.url.charAt(0) === "#";
      entries.push(makeEntry(
        "Resources",
        item.title,
        [item.desc, item.notes, item.url].join(" "),
        isInternal ? item.url : "#" + id,
        isInternal ? { section: item.url.slice(1) } : { section: "resources", id: id },
        group.title
      ));
    });
  });

  if (data.archive) {
    (data.archive.groups || []).forEach(function (group) {
      (group.items || []).forEach(function (item) {
        const id = "archive-" + (item.id || slugify(item.title));
        entries.push(makeEntry(
          "Archive",
          item.title,
          [item.desc, item.notes, item.url, group.description].join(" "),
          "#" + id,
          { section: "archive", id: id },
          group.title
        ));
      });
    });
  }

  data.tutorials.forEach(function (tutorial) {
    entries.push(makeEntry(
      "Tutorials",
      tutorial.title,
      [tutorial.tag, tutorial.intro, tutorial.sections, tutorial.note].join(" "),
      "#" + tutorial.id,
      { section: "tutorials", id: tutorial.id },
      tutorial.tag
    ));
  });

  data.exploits.forEach(function (exploit) {
    entries.push(makeEntry(
      "Exploits",
      exploit.name,
      [exploit.desc, exploit.pros, exploit.cons].join(" "),
      "#exploit-" + exploit.id,
      { section: "exploits", id: "exploit-" + exploit.id }
    ));
  });

  (data.quiz.games || []).forEach(function (game) {
    entries.push(makeEntry(
      "Questionnaire",
      game.label || game.optionLabel || game.id,
      [
        game.optionLabel,
        game.subQuestion,
        game.versionQuestion,
        game.versionDisclaimer,
        game.payloadStatus,
        game.homebrewNote,
        game.availablePossibilities,
        game.futurePossibilities,
        game.successNotes,
        game.missingTitle,
        game.missingText,
        game.blockedTitle,
        game.blockedText
      ].map(flattenText).join(" "),
      "#quiz",
      { section: "quiz" },
      "Entrypoint"
    ));
  });

  return entries;
}

function runSearch(entries, query) {
  const normalized = query.trim().toLowerCase();
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (!tokens.length) return { results: [], total: 0, tokens: [] };

  const matches = [];
  entries.forEach(function (entry) {
    for (let index = 0; index < tokens.length; index++) {
      if (entry.searchText.indexOf(tokens[index]) === -1) return;
    }
    const titleLower = entry.title.toLowerCase();
    let score = 0;
    if (titleLower === normalized) score += 100;
    if (titleLower.indexOf(normalized) !== -1) score += 50;
    tokens.forEach(function (token) {
      if (titleLower.indexOf(token) !== -1) score += 15;
    });
    if (entry.body.toLowerCase().indexOf(normalized) !== -1) score += 10;
    matches.push({ entry: entry, score: score });
  });

  matches.sort(function (left, right) {
    if (right.score !== left.score) return right.score - left.score;
    return left.entry.title.localeCompare(right.entry.title);
  });

  return {
    results: matches.slice(0, DEFAULT_LIMIT).map(function (match) { return match.entry; }),
    total: matches.length,
    tokens: tokens
  };
}

function makeSnippet(entry, tokens) {
  const body = entry.body;
  if (!body) return entry.subtitle || "";
  const lower = body.toLowerCase();
  let index = -1;
  tokens.forEach(function (token) {
    const found = lower.indexOf(token);
    if (found !== -1 && (index === -1 || found < index)) index = found;
  });
  if (index === -1) {
    return body.length > 170 ? body.slice(0, 169).trimEnd() + "…" : body;
  }
  const start = Math.max(0, index - 45);
  const end = Math.min(body.length, start + 180);
  return (start > 0 ? "…" : "") +
    body.slice(start, end).trim() +
    (end < body.length ? "…" : "");
}

function appendHighlighted(container, text, tokens) {
  const pattern = tokens
    .slice()
    .sort(function (left, right) { return right.length - left.length; })
    .map(escapeRegExp)
    .join("|");
  if (!pattern) {
    container.appendChild(document.createTextNode(text));
    return;
  }
  const parts = text.split(new RegExp("(" + pattern + ")", "gi"));
  parts.forEach(function (part, index) {
    if (!part) return;
    if (index % 2 === 1) {
      const mark = el("mark");
      mark.textContent = part;
      container.appendChild(mark);
    } else {
      container.appendChild(document.createTextNode(part));
    }
  });
}

export async function initGlobalSearch(options) {
  options = options || {};
  const input = document.getElementById("global-search-input");
  const resultsPanel = document.getElementById("global-search-results");
  const clearButton = document.getElementById("global-search-clear");
  const status = document.getElementById("global-search-status");
  const shortcut = document.getElementById("global-search-kbd");
  const wrap = document.getElementById("global-search-wrap");
  const topbarSearch = document.getElementById("topbar-search");
  if (!input || !resultsPanel || !wrap) return;

  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");
  if (shortcut) shortcut.textContent = isMac ? "⌘K" : "Ctrl K";

  let entries = [];
  let loading = true;
  let loadFailed = false;
  let currentQuery = "";

  function syncClearButton() {
    const hasValue = input.value.length > 0;
    if (clearButton) clearButton.hidden = !hasValue;
    if (shortcut) shortcut.hidden = hasValue;
  }

  function hideResults() {
    resultsPanel.hidden = true;
    input.setAttribute("aria-expanded", "false");
    if (status) status.textContent = "";
  }

  function renderResults() {
    const query = currentQuery.trim();
    if (!query) {
      resultsPanel.innerHTML = "";
      hideResults();
      return;
    }

    resultsPanel.hidden = false;
    input.setAttribute("aria-expanded", "true");
    resultsPanel.innerHTML = "";

    if (loading) {
      resultsPanel.appendChild(el("p", { class: "search-empty" }, ["Loading search…"]));
      if (status) status.textContent = "Loading search…";
      return;
    }
    if (loadFailed) {
      resultsPanel.appendChild(el("p", { class: "search-empty" }, [
        "Search is temporarily unavailable. Try reloading the page."
      ]));
      if (status) status.textContent = "Search unavailable";
      return;
    }

    const output = runSearch(entries, query);
    if (!output.total) {
      resultsPanel.appendChild(el("p", { class: "search-empty" }, [
        "No results for “" + query + "”."
      ]));
      if (status) status.textContent = "No results";
      return;
    }

    output.results.forEach(function (entry) {
      const metaText = entry.category + (entry.subtitle ? " · " + entry.subtitle : "");
      const link = el("a", { class: "search-result", href: entry.href });
      link.appendChild(el("span", { class: "search-result-meta" }, [metaText]));

      const titleEl = el("span", { class: "search-result-title" });
      appendHighlighted(titleEl, entry.title, output.tokens);
      link.appendChild(titleEl);

      const snippet = makeSnippet(entry, output.tokens);
      if (snippet) {
        const snippetEl = el("span", { class: "search-result-snippet" });
        appendHighlighted(snippetEl, snippet, output.tokens);
        link.appendChild(snippetEl);
      }

      link.addEventListener("click", function (event) {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (typeof options.onNavigate === "function") {
          options.onNavigate(entry.target);
        }
        clearSearch(false);
      });
      resultsPanel.appendChild(link);
    });

    if (output.total > output.results.length) {
      resultsPanel.appendChild(el("p", { class: "search-summary" }, [
        "Showing the first " + output.results.length + " of " + output.total + " results"
      ]));
    }
    if (status) {
      status.textContent = output.total + (output.total === 1 ? " result" : " results");
    }
  }

  function clearSearch(focusInput) {
    input.value = "";
    currentQuery = "";
    syncClearButton();
    resultsPanel.innerHTML = "";
    hideResults();
    if (focusInput) input.focus({ preventScroll: true });
  }

  input.addEventListener("input", function () {
    currentQuery = input.value;
    syncClearButton();
    renderResults();
  });

  input.addEventListener("focus", function () {
    if (input.value.trim()) renderResults();
  });

  input.addEventListener("keydown", function (event) {
    if (event.key === "ArrowDown" && !resultsPanel.hidden) {
      const first = resultsPanel.querySelector(".search-result");
      if (first) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.key === "Escape" && input.value) {
      event.preventDefault();
      event.stopPropagation();
      clearSearch(true);
    }
  });

  resultsPanel.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      clearSearch(true);
      return;
    }
    if (event.key === "ArrowUp") {
      const links = resultsPanel.querySelectorAll(".search-result");
      if (links.length && event.target === links[0]) {
        event.preventDefault();
        input.focus({ preventScroll: true });
      }
    }
  });

  if (clearButton) {
    clearButton.addEventListener("click", function () {
      clearSearch(true);
    });
  }

  if (topbarSearch) {
    topbarSearch.addEventListener("click", function () {
      if (!document.body.classList.contains("sidebar-open")) {
        const toggle = document.getElementById("menu-toggle");
        if (toggle) toggle.click();
      }
      input.focus({ preventScroll: true });
      if (input.value.trim()) renderResults();
    });
  }

  document.addEventListener("keydown", function (event) {
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (window.matchMedia("(max-width: 960px)").matches &&
          !document.body.classList.contains("sidebar-open")) {
        const toggle = document.getElementById("menu-toggle");
        if (toggle) toggle.click();
      }
      input.focus({ preventScroll: true });
      if (input.value.trim()) renderResults();
    }
  });

  document.addEventListener("click", function (event) {
    if (resultsPanel.hidden) return;
    if (!wrap.contains(event.target)) hideResults();
  });

  syncClearButton();

  try {
    const loaded = await Promise.all([
      fetchJSON("data/faq.json"),
      fetchJSON("data/kaihen.json"),
      fetchJSON("data/resources.json"),
      fetchJSON("data/tutorials.json"),
      fetchJSON("data/exploits.json"),
      fetchJSON("data/quiz.json"),
      fetchJSON("data/archive.json"),
      fetchJSON("data/scripts.json")
    ]);
    entries = buildEntries({
      faq: loaded[0],
      kaihen: loaded[1],
      scripts: loaded[7],
      resources: loaded[2],
      tutorials: loaded[3],
      exploits: loaded[4],
      quiz: loaded[5],
      archive: loaded[6]
    });
    loading = false;
  } catch (error) {
    loading = false;
    loadFailed = true;
  }

  if (currentQuery.trim()) renderResults();
}
