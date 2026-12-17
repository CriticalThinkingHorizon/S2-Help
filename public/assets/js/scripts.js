import { el, fetchJSON, copyToClipboard } from "./utils.js";

const OS_STORAGE_KEY = "s2-script-os";

function detectDefaultOs() {
  try {
    const stored = localStorage.getItem(OS_STORAGE_KEY);
    if (stored === "linux" || stored === "windows") return stored;
  } catch (error) {
    /* storage unavailable, fall back to platform detection */
  }
  const platform = navigator.userAgentData && navigator.userAgentData.platform
    ? navigator.userAgentData.platform
    : (navigator.platform || navigator.userAgent || "");
  return /win/i.test(platform) ? "windows" : "linux";
}

function saveOs(os) {
  try {
    localStorage.setItem(OS_STORAGE_KEY, os);
  } catch (error) {
    /* storage unavailable, keep the in-page selection */
  }
}

function renderRequirements(requirements) {
  const list = el("ul", { class: "script-reqs" });
  (requirements || []).forEach(function (requirement) {
    list.appendChild(el("li", { html: requirement }));
  });
  return list;
}

function renderNotes(notes) {
  if (!notes || !notes.length) return null;
  const box = el("div", { class: "script-notes" });
  box.appendChild(el("p", { class: "script-section-label" }, ["After it runs"]));
  const list = el("ul", {});
  notes.forEach(function (note) {
    list.appendChild(el("li", { html: note }));
  });
  box.appendChild(list);
  return box;
}

export async function initScripts() {
  const root = document.getElementById("scripts-list");
  if (!root) {
    return { openById: function () {} };
  }

  const data = await fetchJSON("data/scripts.json");
  root.innerHTML = "";

  if (data.disclaimer) {
    root.appendChild(el("div", { class: "script-disclaimer", html: data.disclaimer }));
  }

  const cards = [];
  const gameButtons = new Map();
  let activeOs = detectDefaultOs();
  let selectedScriptId = null;

  function setActiveOs(os) {
    activeOs = os;
    saveOs(os);
    cards.forEach(function (card) {
      card.applyOs(os);
    });
  }

  const pickerData = data.picker || {};
  const picker = el("div", { class: "script-picker" });
  picker.appendChild(el("p", { class: "script-section-label" }, [pickerData.label || "Pick your game first"]));
  if (pickerData.hint) {
    picker.appendChild(el("p", { class: "script-picker-hint" }, [pickerData.hint]));
  }
  const gameOptions = el("div", {
    class: "script-game-options",
    role: "group",
    "aria-label": "Choose your game"
  });
  picker.appendChild(gameOptions);
  root.appendChild(picker);

  const empty = el("p", { class: "script-empty" }, [pickerData.empty || "Pick a game above to reveal its script."]);
  root.appendChild(empty);

  function selectGame(scriptId, options) {
    const opts = options || {};
    selectedScriptId = scriptId;

    gameButtons.forEach(function (button, id) {
      button.setAttribute("aria-pressed", id === selectedScriptId ? "true" : "false");
    });

    cards.forEach(function (card) {
      const selected = card.scriptId === selectedScriptId;
      if (selected) card.node.removeAttribute("hidden");
      else card.node.setAttribute("hidden", "");
      if (!selected || !opts.keepOpen) card.node.open = false;
    });

    if (selectedScriptId) empty.setAttribute("hidden", "");
    else empty.removeAttribute("hidden");
  }

  (data.scripts || []).forEach(function (script) {
    const gameButton = el("button", {
      type: "button",
      class: "script-game-btn",
      "aria-pressed": "false"
    });
    gameButton.appendChild(el("span", { class: "script-game-name" }, [script.game || script.name]));
    if (script.gameMeta) {
      gameButton.appendChild(el("span", { class: "script-game-meta" }, [script.gameMeta]));
    }
    gameButton.addEventListener("click", function () {
      selectGame(script.id);
    });
    gameOptions.appendChild(gameButton);
    gameButtons.set(script.id, gameButton);

    const card = el("details", {
      class: "script-card",
      id: "script-" + script.id,
      hidden: ""
    });
    card.dataset.scriptId = script.id;

    const summary = el("summary", { class: "script-card-summary" });
    const head = el("span", { class: "script-card-head" });
    head.appendChild(el("span", { class: "script-card-title" }, [script.name]));
    if (script.tag) {
      head.appendChild(el("span", { class: "script-tag" }, [script.tag]));
    }
    summary.appendChild(head);
    card.appendChild(summary);

    const body = el("div", { class: "script-card-body" });

    if (script.repo) {
      const repo = el("p", { class: "script-repo-link" });
      repo.appendChild(document.createTextNode("Repo: "));
      repo.appendChild(el("a", {
        href: script.repo,
        target: "_blank",
        rel: "noopener noreferrer"
      }, [script.repo]));
      body.appendChild(repo);
    }

    if (script.summary) {
      body.appendChild(el("p", { class: "script-summary" }, [script.summary]));
    }

    if (script.risk) {
      const risk = el("div", { class: "script-risk" });
      risk.appendChild(el("span", { class: "script-risk-label" }, ["Brick risk"]));
      risk.appendChild(el("span", { html: script.risk }));
      body.appendChild(risk);
    }

    body.appendChild(el("p", { class: "script-section-label" }, ["Requirements"]));
    body.appendChild(renderRequirements(script.requirements));

    const block = el("div", { class: "script-block" });
    const bar = el("div", { class: "script-tabs", role: "tablist", "aria-label": "Operating system" });
    const tabButtons = [];
    const panels = [];

    function selectTab(index, moveFocus) {
      const os = (script.snippets || [])[index].os;
      setActiveOs(os);
      if (moveFocus) tabButtons[index].focus();
    }

    (script.snippets || []).forEach(function (snippet, index) {
      const tabId = "script-" + script.id + "-tab-" + snippet.os;
      const panelId = "script-" + script.id + "-panel-" + snippet.os;
      const tab = el("button", {
        type: "button",
        class: "script-tab",
        role: "tab",
        id: tabId,
        "aria-controls": panelId,
        "aria-selected": "false"
      }, [snippet.label || snippet.os]);
      tab.addEventListener("click", function () {
        selectTab(index, false);
      });
      tab.addEventListener("keydown", function (event) {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const count = script.snippets.length;
        const delta = event.key === "ArrowRight" ? 1 : -1;
        selectTab((index + delta + count) % count, true);
      });
      bar.appendChild(tab);
      tabButtons.push(tab);

      const panel = el("div", {
        class: "script-panel",
        role: "tabpanel",
        id: panelId,
        "aria-labelledby": tabId,
        hidden: ""
      });
      const pre = el("pre", {});
      pre.appendChild(el("code", { "data-lang": snippet.lang || "" }, [snippet.code]));
      panel.appendChild(pre);
      panels.push({ os: snippet.os, node: panel, snippet: snippet });
    });

    const copyButton = el("button", {
      type: "button",
      class: "script-copy",
      "aria-label": "Copy " + script.name + " commands"
    }, ["Copy"]);
    let copyTimer = null;
    copyButton.addEventListener("click", function () {
      const panel = panels.find(function (item) {
        return item.os === activeOs;
      }) || panels[0];
      if (!panel) return;
      copyToClipboard(panel.snippet.code).then(function () {
        copyButton.textContent = "Copied";
        copyButton.classList.add("copied");
        if (copyTimer) clearTimeout(copyTimer);
        copyTimer = setTimeout(function () {
          copyButton.textContent = "Copy";
          copyButton.classList.remove("copied");
        }, 1600);
      });
    });
    bar.appendChild(copyButton);
    block.appendChild(bar);

    panels.forEach(function (item) {
      block.appendChild(item.node);
    });
    body.appendChild(block);

    const notes = renderNotes(script.notes);
    if (notes) body.appendChild(notes);

    card.appendChild(body);

    const cardController = {
      scriptId: script.id,
      node: card,
      applyOs: function (os) {
        const available = panels.some(function (item) {
          return item.os === os;
        });
        const selected = available ? os : panels[0] && panels[0].os;
        tabButtons.forEach(function (tab, index) {
          const isSelected = panels[index].os === selected;
          tab.setAttribute("aria-selected", isSelected ? "true" : "false");
          tab.setAttribute("tabindex", isSelected ? "0" : "-1");
        });
        panels.forEach(function (item) {
          if (item.os === selected) item.node.removeAttribute("hidden");
          else item.node.setAttribute("hidden", "");
        });
      }
    };

    cards.push(cardController);
    root.appendChild(card);
    cardController.applyOs(activeOs);
  });

  selectGame(null);

  return {
    openById: function (id) {
      const card = cards.find(function (item) {
        return item.node.id === id || item.scriptId === id;
      });
      if (!card) return false;
      selectGame(card.scriptId, { keepOpen: true });
      card.node.open = true;
      return true;
    },
    getSelectedScriptId: function () {
      return selectedScriptId;
    }
  };
}
