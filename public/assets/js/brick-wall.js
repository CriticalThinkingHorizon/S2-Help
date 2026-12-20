import { el, fetchJSON } from "./utils.js";

const POLL_SLUG = "brick-wall";
const DEVICE_KEY = "s2-brick-wall-device-id";
const CHART_SCRIPT = "assets/vendor/chart.umd.min.js?v=4.6.3";

const ENTRYPOINT_COLORS = {
  smilebasic: "#4f8cff",
  civ7: "#f5a623",
  seedsow: "#7ad48a",
  hamidashi: "#e879a8",
  jinkies: "#a78bfa",
  minecraft: "#9c7a54"
};
const FALLBACK_COLORS = ["#4f8cff", "#f5a623", "#7ad48a", "#e879a8", "#a78bfa", "#9c7a54", "#64b5f6", "#ff8a65"];

function entrypointColor(key, index) {
  return ENTRYPOINT_COLORS[key] || FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

let chartJsPromise = null;

function loadChartJS() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (chartJsPromise) return chartJsPromise;
  chartJsPromise = new Promise(function (resolve, reject) {
    const script = document.createElement("script");
    script.src = CHART_SCRIPT;
    script.async = true;
    script.onload = function () {
      if (window.Chart) resolve(window.Chart);
      else reject(new Error("Chart.js did not load"));
    };
    script.onerror = function () {
      chartJsPromise = null;
      reject(new Error("Chart.js failed to load"));
    };
    document.head.appendChild(script);
  });
  return chartJsPromise;
}

function createDeviceId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.prototype.map.call(bytes, function (byte) {
    return byte.toString(16).padStart(2, "0");
  }).join("");
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) +
    "-" + hex.slice(16, 20) + "-" + hex.slice(20);
}

function getDeviceId() {
  try {
    const stored = localStorage.getItem(DEVICE_KEY);
    if (stored) return stored;
    const generated = createDeviceId();
    localStorage.setItem(DEVICE_KEY, generated);
    return generated;
  } catch (error) {
    return createDeviceId();
  }
}

function questionByKey(config, key) {
  return config.questions.find(function (question) {
    return question.key === key;
  });
}

function optionLabel(question, key) {
  const option = question.options.find(function (item) {
    return item.key === key;
  });
  return option ? option.label : key;
}

function loadSocketIO() {
  return new Promise(function (resolve, reject) {
    if (window.io) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "socket.io/socket.io.js";
    script.onload = function () {
      if (window.io) resolve();
      else reject(new Error("Socket.IO client did not load"));
    };
    script.onerror = function () {
      reject(new Error("Socket.IO client failed to load"));
    };
    document.head.appendChild(script);
  });
}

function renderOptions(container, options, onPick) {
  const wrap = el("div", { class: "options" });
  options.forEach(function (option) {
    const button = el("button", { class: "option-btn", type: "button" }, [option.label]);
    button.addEventListener("click", function () {
      onPick(option.key);
    });
    wrap.appendChild(button);
  });
  container.appendChild(wrap);
}

function renderBack(container, label, onClick) {
  const row = el("div", { class: "nav-row" });
  const button = el("button", { class: "btn-secondary", type: "button" }, [label]);
  button.addEventListener("click", onClick);
  row.appendChild(button);
  container.appendChild(row);
}

function renderAnswerSummary(answers, config) {
  const brickedQuestion = questionByKey(config, "bricked");
  const entrypointQuestion = questionByKey(config, "entrypoint");
  const successQuestion = questionByKey(config, "success");
  const workingQuestion = questionByKey(config, "working_entrypoint");
  const list = el("ul", { class: "result-list" });

  list.appendChild(el("li", {}, [
    brickedQuestion.prompt + " " + optionLabel(brickedQuestion, answers.bricked)
  ]));

  if (answers.entrypoint) {
    list.appendChild(el("li", {}, [
      entrypointQuestion.prompt + " " + optionLabel(entrypointQuestion, answers.entrypoint)
    ]));
  }
  if (answers.success) {
    list.appendChild(el("li", {}, [
      successQuestion.prompt + " " + optionLabel(successQuestion, answers.success)
    ]));
  }
  if (answers.working_entrypoint) {
    list.appendChild(el("li", {}, [
      workingQuestion.prompt + " " + optionLabel(workingQuestion, answers.working_entrypoint)
    ]));
  }

  return list;
}

function renderBrickWall(wall, bricks) {
  wall.innerHTML = "";
  const styles = window.getComputedStyle(wall);
  const gap = parseFloat(styles.getPropertyValue("--mortar")) || 4;
  const brickWidth = parseFloat(styles.getPropertyValue("--brick-w")) || 44;
  const paddingX = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
  const innerWidth = Math.max(brickWidth, wall.clientWidth - paddingX);
  const baseColumns = Math.max(1, Math.floor((innerWidth + gap) / (brickWidth + gap)));
  let brickIndex = 0;
  let rowIndex = 0;

  while (brickIndex < bricks.length) {
    const offset = rowIndex % 2 === 1;
    const columns = offset ? baseColumns + 1 : baseColumns;
    const course = el("div", { class: "brickwall-course" + (offset ? " is-offset" : "") });
    for (let column = 0; column < columns && brickIndex < bricks.length; column++, brickIndex++) {
      const brick = bricks[brickIndex];
      const date = new Date(brick.createdAt);
      const confirmed = brick.confirmed !== false;
      const dateLabel = isNaN(date.getTime()) ? brick.createdAt : date.toLocaleDateString();
      const label = brick.entrypointLabel + ", " + dateLabel + (confirmed ? "" : " (unconfirmed)");
      course.appendChild(el("span", {
        class: "brickwall-brick brickwall-brick-" + brick.entrypoint +
          " brickwall-tone-" + (brickIndex % 4) +
          (confirmed ? "" : " is-unconfirmed"),
        title: label,
        "aria-label": label
      }));
    }
    wall.appendChild(course);
    rowIndex++;
  }
}

export async function initBrickWall() {
  const root = document.getElementById("brickwall-content");
  if (!root) return;
  root.innerHTML = "";
  root.appendChild(el("p", { class: "brickwall-loading" }, ["Loading the brick wall…"]));

  let config;
  try {
    config = await fetchJSON("data/polls/brick-wall.json");
  } catch (error) {
    root.innerHTML = "";
    root.appendChild(el("p", { class: "brickwall-error" }, [
      "The brick wall is temporarily unavailable."
    ]));
    return;
  }

  root.innerHTML = "";
  const deviceId = getDeviceId();
  const state = {
    socket: null,
    connection: "connecting",
    stats: null,
    statsAll: null,
    statsAllLoading: false,
    includeUnconfirmed: false,
    report: null,
    step: "bricked",
    bricked: null,
    entrypoint: null,
    success: null,
    workingEntrypoint: null,
    submitting: false,
    error: null,
    retries: 0,
    retryTimer: null,
    brickChart: null,
    wallObserver: null
  };

  const chartLoad = loadChartJS().catch(function () {
    return null;
  });

  const intro = el("div", { class: "brickwall-intro" });
  intro.appendChild(el("p", { class: "kaihen-intro" }, [config.description]));
  if (config.note) {
    intro.appendChild(el("p", { class: "brickwall-big-note" }, [config.note]));
  }
  intro.appendChild(el("p", { class: "brickwall-privacy" }, [config.privacy]));
  root.appendChild(intro);

  const flow = el("div", { class: "brickwall-flow" });
  root.appendChild(flow);

  const statsControls = el("div", { class: "brickwall-stats-controls" });
  statsControls.hidden = true;
  const statsTablist = el("div", {
    class: "brickwall-tabs",
    role: "tablist",
    "aria-label": "Brick wall report scope"
  });
  const statsPanelId = "brickwall-stats-panel";
  const statsTabs = [
    {
      value: false,
      id: "brickwall-tab-confirmed",
      label: (config.labels && config.labels.confirmedOnly) || "Confirmed only"
    },
    {
      value: true,
      id: "brickwall-tab-all",
      label: (config.labels && config.labels.allSubmissions) || "All submissions"
    }
  ].map(function (item, index) {
    const button = el("button", {
      type: "button",
      class: "brickwall-tab",
      role: "tab",
      id: item.id,
      "aria-selected": "false",
      "aria-controls": statsPanelId
    }, [item.label]);
    button.addEventListener("click", function () {
      setIncludeUnconfirmed(item.value, false);
    });
    button.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" &&
          event.key !== "Home" && event.key !== "End") return;
      event.preventDefault();
      let nextIndex = index;
      if (event.key === "ArrowLeft") {
        nextIndex = (index - 1 + statsTabs.length) % statsTabs.length;
      } else if (event.key === "ArrowRight") {
        nextIndex = (index + 1) % statsTabs.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else {
        nextIndex = statsTabs.length - 1;
      }
      setIncludeUnconfirmed(statsTabs[nextIndex].value, true);
    });
    statsTablist.appendChild(button);
    return { value: item.value, id: item.id, button: button };
  });
  statsControls.appendChild(statsTablist);
  const statsScopeNote = el("span", {
    class: "brickwall-scope-note",
    role: "status",
    "aria-live": "polite"
  });
  statsControls.appendChild(statsScopeNote);

  const statsPanel = el("div", { class: "brickwall-stats-panel" });
  root.appendChild(statsPanel);
  statsPanel.appendChild(statsControls);
  const statsContent = el("div", {
    class: "brickwall-stats-content",
    id: statsPanelId,
    role: "tabpanel",
    "aria-labelledby": statsTabs[0].id
  });
  statsPanel.appendChild(statsContent);

  function syncStatsTabs() {
    statsTabs.forEach(function (tab) {
      const selected = tab.value === state.includeUnconfirmed;
      tab.button.setAttribute("aria-selected", selected ? "true" : "false");
      tab.button.setAttribute("tabindex", selected ? "0" : "-1");
      if (selected) statsContent.setAttribute("aria-labelledby", tab.id);
    });
  }

  async function setIncludeUnconfirmed(value, moveFocus) {
    state.includeUnconfirmed = Boolean(value);
    syncStatsTabs();
    if (moveFocus) {
      const activeTab = statsTabs.find(function (tab) {
        return tab.value === state.includeUnconfirmed;
      });
      if (activeTab) activeTab.button.focus();
    }
    if (state.includeUnconfirmed && !state.statsAll) {
      state.statsAllLoading = true;
      renderStats();
      try {
        const response = await fetch(
          "polls/" + POLL_SLUG + "/stats?includeUnconfirmed=1",
          {
            credentials: "same-origin",
            headers: { Accept: "application/json" }
          }
        );
        if (response.ok) state.statsAll = await response.json();
      } catch (error) {
        /* Keep the current stats if the all-reports request fails. */
      }
      state.statsAllLoading = false;
    }
    renderStats();
  }

  function activeStats() {
    return state.includeUnconfirmed ? state.statsAll : state.stats;
  }

  function renderStats() {
    if (state.brickChart) {
      state.brickChart.destroy();
      state.brickChart = null;
    }
    if (state.wallObserver) {
      state.wallObserver.disconnect();
      state.wallObserver = null;
    }
    statsContent.innerHTML = "";
    const stats = activeStats();
    statsControls.hidden = !state.stats && !stats;
    syncStatsTabs();
    if (state.includeUnconfirmed) {
      statsScopeNote.textContent = "Showing all reported bricks, including unconfirmed reports.";
    } else {
      const hiddenCount = state.stats && Number(state.stats.unconfirmedCount) > 0
        ? Number(state.stats.unconfirmedCount)
        : 0;
      statsScopeNote.textContent = "Showing confirmed reports only." +
        (hiddenCount ? " " + hiddenCount + " unconfirmed hidden." : "");
    }
    if (!stats) {
      const message = state.error
        ? "Community stats are temporarily unavailable."
        : state.includeUnconfirmed && state.statsAllLoading
          ? "Loading all reported bricks…"
          : state.includeUnconfirmed && state.stats
            ? "All reported bricks are temporarily unavailable."
            : "Loading community stats…";
      statsContent.appendChild(el("p", { class: "brickwall-loading" }, [message]));
      return;
    }

    const labels = config.labels || {};
    const overview = el("div", { class: "brickwall-overview" });
    const cards = el("div", { class: "brickwall-stat-grid" });
    const totalSubmitted = Number(stats.totalSubmitted);
    const brickRate = Number(stats.brickRate);
    const brickRateValue = totalSubmitted > 0 && Number.isFinite(brickRate)
      ? String(Math.round(brickRate * 10) / 10) + "%"
      : "—";
    [
      { label: labels.bricked || "Bricked consoles", value: stats.bricked },
      { label: labels.success || "FS/kaiHEN working without a brick", value: stats.successWithoutBrick },
      { label: labels.total || "Total reports", value: stats.totalResponses },
      { label: labels.brickRate || "Confirmed bricks / all reports", value: brickRateValue }
    ].forEach(function (item) {
      const card = el("div", { class: "brickwall-stat" });
      card.appendChild(el("span", { class: "brickwall-stat-value" }, [String(item.value)]));
      card.appendChild(el("span", { class: "brickwall-stat-label" }, [item.label]));
      cards.appendChild(card);
    });
    overview.appendChild(cards);

    const brickEntries = (stats.brickedByEntrypoint || [])
      .filter(function (item) { return item.count > 0; })
      .slice()
      .sort(function (a, b) { return b.count - a.count; });
    const brickTotal = stats.bricked || brickEntries.reduce(function (sum, item) {
      return sum + item.count;
    }, 0);

    const chartCard = el("div", { class: "brickwall-chart-card" });
    chartCard.appendChild(el("h4", {}, [labels.entrypoints || "Bricked by entrypoint"]));
    const chartBody = el("div", { class: "brickwall-chart-body" });
    const chartWrap = el("div", { class: "brickwall-chart-wrap" });
    const canvas = el("canvas", {
      role: "img",
      "aria-label": "Donut chart of bricked consoles by entrypoint"
    });
    chartWrap.appendChild(canvas);
    const center = el("div", { class: "brickwall-chart-center" });
    center.appendChild(el("span", { class: "brickwall-chart-total" }, [String(brickTotal)]));
    center.appendChild(el("span", { class: "brickwall-chart-caption" }, ["bricks"]));
    chartWrap.appendChild(center);
    chartBody.appendChild(chartWrap);

    const chartLegend = el("div", { class: "brickwall-chart-legend" });
    if (brickEntries.length) {
      brickEntries.forEach(function (item) {
        const entry = el("div", { class: "brickwall-chart-legend-item" });
        entry.appendChild(el("span", { class: "brickwall-swatch brickwall-brick-" + item.key }));
        entry.appendChild(el("span", { class: "brickwall-chart-legend-label" }, [item.label]));
        const pct = brickTotal > 0 ? Math.round(item.count / brickTotal * 1000) / 10 : 0;
        entry.appendChild(el("span", { class: "brickwall-chart-legend-count" }, [
          item.count + " (" + pct + "%)"
        ]));
        chartLegend.appendChild(entry);
      });
    } else {
      chartLegend.appendChild(el("p", { class: "brickwall-chart-empty" }, [
        labels.wallEmpty || "No bricks yet. Keep it that way."
      ]));
    }
    chartBody.appendChild(chartLegend);
    chartCard.appendChild(chartBody);
    overview.appendChild(chartCard);
    statsContent.appendChild(overview);

    if (config.sampleNote) {
      statsContent.appendChild(el("p", {
        class: "brickwall-sample-note",
        role: "note"
      }, [config.sampleNote]));
    }

    const ChartCtor = window.Chart;
    if (ChartCtor) {
      const rootStyles = window.getComputedStyle(document.documentElement);
      const surfaceColor = rootStyles.getPropertyValue("--surface").trim() || "#141414";
      const emptyColor = rootStyles.getPropertyValue("--border-strong").trim() || "#2a2420";
      const hasData = brickEntries.length > 0;
      const dataItems = hasData ? brickEntries : [{ key: "empty", label: "No bricks", count: 1 }];
      state.brickChart = new ChartCtor(canvas.getContext("2d"), {
        type: "doughnut",
        data: {
          labels: dataItems.map(function (item) { return item.label; }),
          datasets: [{
            data: dataItems.map(function (item) { return item.count; }),
            backgroundColor: dataItems.map(function (item, index) {
              return hasData ? entrypointColor(item.key, index) : emptyColor;
            }),
            borderColor: surfaceColor,
            borderWidth: 2,
            hoverOffset: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "70%",
          animation: { duration: 450 },
          plugins: {
            legend: { display: false },
            tooltip: {
              enabled: hasData,
              callbacks: {
                label: function (context) {
                  const value = context.parsed || 0;
                  const total = context.dataset.data.reduce(function (sum, item) {
                    return sum + item;
                  }, 0);
                  const pct = total > 0 ? Math.round(value / total * 1000) / 10 : 0;
                  return " " + context.label + ": " + value + " (" + pct + "%)";
                }
              }
            }
          }
        }
      });
    } else {
      const fallback = el("div", { class: "brickwall-breakdown" });
      fallback.appendChild(el("h4", {}, [labels.entrypoints || "Bricked by entrypoint"]));
      (stats.brickedByEntrypoint || []).forEach(function (item) {
        const row = el("div", { class: "brickwall-bar-row" });
        const heading = el("div", { class: "brickwall-bar-heading" });
        heading.appendChild(el("span", {}, [item.label]));
        heading.appendChild(el("span", {}, [String(item.count)]));
        row.appendChild(heading);
        const progress = el("progress", {
          class: "brickwall-bar",
          max: "100",
          value: String(brickTotal > 0 ? Math.round(item.count / brickTotal * 100) : 0)
        });
        row.appendChild(progress);
        fallback.appendChild(row);
      });
      statsContent.appendChild(fallback);
    }

    if (Array.isArray(stats.workingByEntrypoint) && stats.workingByEntrypoint.length) {
      const workingBreakdown = el("div", { class: "brickwall-breakdown brickwall-working-breakdown" });
      const workingTotal = stats.workingByEntrypoint.reduce(function (sum, item) {
        return sum + item.count;
      }, 0);
      workingBreakdown.appendChild(el("h4", {}, [labels.workingEntrypoints || "FS/kaiHEN working by entrypoint"]));
      stats.workingByEntrypoint.forEach(function (item) {
        const row = el("div", { class: "brickwall-bar-row" });
        const heading = el("div", { class: "brickwall-bar-heading" });
        heading.appendChild(el("span", {}, [item.label]));
        heading.appendChild(el("span", {}, [String(item.count)]));
        row.appendChild(heading);
        const progress = el("progress", {
          class: "brickwall-bar",
          max: "100",
          value: String(workingTotal > 0 ? Math.round(item.count / workingTotal * 100) : 0)
        });
        row.appendChild(progress);
        workingBreakdown.appendChild(row);
      });
      statsContent.appendChild(workingBreakdown);
    }

    const wallBox = el("div", { class: "brickwall-wall-box" });
    const wallHeading = el("div", { class: "brickwall-wall-heading" });
    wallHeading.appendChild(el("h4", {}, [labels.wall || "The Brick Wall"]));
    wallHeading.appendChild(el("span", {}, [String(stats.bricked) + " bricks"]));
    wallBox.appendChild(wallHeading);

    if (!stats.bricks.length) {
      const emptyWall = el("div", {
        class: "brickwall-wall brickwall-wall-empty",
        role: "img",
        "aria-label": "Brick wall of reported bricked consoles"
      });
      emptyWall.appendChild(el("p", { class: "brickwall-empty" }, [
        labels.wallEmpty || "No bricks yet. Keep it that way."
      ]));
      wallBox.appendChild(emptyWall);
    } else {
      const wall = el("div", {
        class: "brickwall-wall",
        role: "img",
        "aria-label": "Brick wall of reported bricked consoles"
      });
      wallBox.appendChild(wall);
      renderBrickWall(wall, stats.bricks);
      if (typeof ResizeObserver === "function") {
        let lastWidth = wall.clientWidth;
        const observer = new ResizeObserver(function () {
          const width = wall.clientWidth;
          if (!width || width === lastWidth) return;
          lastWidth = width;
          renderBrickWall(wall, stats.bricks);
        });
        observer.observe(wall);
        state.wallObserver = observer;
      }
      if (stats.bricked > stats.bricks.length) {
        wallBox.appendChild(el("p", { class: "brickwall-note" }, [
          "Showing the latest " + stats.bricks.length + " of " + stats.bricked + " bricks."
        ]));
      }
    }

    const legend = el("div", { class: "brickwall-legend" });
    stats.brickedByEntrypoint.forEach(function (item) {
      const entry = el("span", { class: "brickwall-legend-item" });
      entry.appendChild(el("span", { class: "brickwall-swatch brickwall-brick-" + item.key }));
      entry.appendChild(document.createTextNode(item.label + " (" + item.count + ")"));
      legend.appendChild(entry);
    });
    wallBox.appendChild(legend);
    statsContent.appendChild(wallBox);
  }

  function renderConfirm() {
    const box = el("div", { class: "brickwall-confirm" });
    box.appendChild(el("h3", { class: "step-title" }, ["Ready to add your report?"]));
    const answers = { bricked: state.bricked };
    if (state.bricked === "yes") {
      answers.entrypoint = state.entrypoint;
    } else {
      answers.success = state.success;
      if (state.success === "yes") answers.working_entrypoint = state.workingEntrypoint;
    }
    box.appendChild(renderAnswerSummary(answers, config));

    const actions = el("div", { class: "brickwall-actions" });
    const submitAttrs = { class: "btn-primary", type: "button" };
    if (state.submitting) submitAttrs.disabled = "";
    const submit = el("button", submitAttrs, [
      state.submitting ? "Saving…" : "Submit report"
    ]);
    submit.addEventListener("click", submitReport);
    const back = el("button", { class: "btn-secondary", type: "button" }, ["<< Back"]);
    back.addEventListener("click", function () {
      if (state.bricked === "yes") state.step = "entrypoint";
      else if (state.success === "yes") state.step = "workingEntrypoint";
      else state.step = "success";
      state.submitting = false;
      renderFlow();
    });
    actions.appendChild(submit);
    actions.appendChild(back);
    box.appendChild(actions);
    flow.appendChild(box);
  }

  function renderReport() {
    const box = el("div", { class: "result-box result-success" });
    box.appendChild(el("p", { class: "result-title" }, [
      el("span", { class: "badge badge-success" }, ["SAVED"]),
      " " + (config.labels.submitted || "Report saved")
    ]));
    box.appendChild(renderAnswerSummary(state.report.answers, config));
    box.appendChild(el("p", { class: "brickwall-note" }, [
      "You can undo this report at any time and remove your brick from the wall."
    ]));
    const actions = el("div", { class: "brickwall-actions" });
    const undo = el("button", { class: "btn-danger", type: "button" }, [
      config.labels.undo || "Undo and remove my brick"
    ]);
    undo.addEventListener("click", undoReport);
    actions.appendChild(undo);
    box.appendChild(actions);
    flow.appendChild(box);
  }

  function renderFlow() {
    flow.innerHTML = "";

    if (state.error) {
      flow.appendChild(el("p", { class: "brickwall-error" }, [state.error]));
      if (state.connection !== "ready") {
        renderBack(flow, "<< Retry", function () {
          state.retries = 0;
          connect();
        });
        return;
      }
    }

    if (state.connection === "connecting") {
      flow.appendChild(el("p", { class: "brickwall-loading" }, ["Connecting to the reporting service…"]));
      return;
    }

    if (state.report) {
      renderReport();
      return;
    }

    if (state.submitting) {
      flow.appendChild(el("p", { class: "brickwall-loading" }, ["Saving your report…"]));
      return;
    }

    if (state.step === "confirm") {
      renderConfirm();
      return;
    }

    const brickedQuestion = questionByKey(config, "bricked");
    const entrypointQuestion = questionByKey(config, "entrypoint");
    const successQuestion = questionByKey(config, "success");
    const workingQuestion = questionByKey(config, "working_entrypoint");

    if (state.step === "bricked") {
      flow.appendChild(el("h3", { class: "step-title" }, [brickedQuestion.prompt]));
      renderOptions(flow, brickedQuestion.options, function (value) {
        state.error = null;
        state.bricked = value;
        state.entrypoint = null;
        state.success = null;
        state.workingEntrypoint = null;
        state.step = value === "yes" ? "entrypoint" : "success";
        renderFlow();
      });
      return;
    }

    if (state.step === "entrypoint") {
      flow.appendChild(el("h3", { class: "step-title" }, [entrypointQuestion.prompt]));
      renderOptions(flow, entrypointQuestion.options, function (value) {
        state.error = null;
        state.entrypoint = value;
        state.step = "confirm";
        renderFlow();
      });
      renderBack(flow, "<< Back", function () {
        state.error = null;
        state.step = "bricked";
        renderFlow();
      });
      return;
    }

    if (state.step === "workingEntrypoint") {
      flow.appendChild(el("h3", { class: "step-title" }, [workingQuestion.prompt]));
      renderOptions(flow, workingQuestion.options, function (value) {
        state.error = null;
        state.workingEntrypoint = value;
        state.step = "confirm";
        renderFlow();
      });
      renderBack(flow, "<< Back", function () {
        state.error = null;
        state.step = "success";
        renderFlow();
      });
      return;
    }

    flow.appendChild(el("h3", { class: "step-title" }, [successQuestion.prompt]));
    renderOptions(flow, successQuestion.options, function (value) {
      state.error = null;
      state.success = value;
      state.workingEntrypoint = null;
      state.step = value === "yes" ? "workingEntrypoint" : "confirm";
      renderFlow();
    });
    renderBack(flow, "<< Back", function () {
      state.error = null;
      state.step = "bricked";
      renderFlow();
    });
  }

  function submitReport() {
    if (!state.socket || !state.socket.connected || state.submitting) return;
    const answers = { bricked: state.bricked };
    if (state.bricked === "yes") {
      answers.entrypoint = state.entrypoint;
    } else {
      answers.success = state.success;
      if (state.success === "yes") answers.working_entrypoint = state.workingEntrypoint;
    }

    state.submitting = true;
    state.error = null;
    renderFlow();

    state.socket.emit("poll:submit", { slug: POLL_SLUG, deviceId: deviceId, answers: answers }, function (response) {
      state.submitting = false;
      if (!response || !response.ok) {
        state.error = response && response.error ? response.error : "Could not save your report.";
        renderFlow();
        return;
      }
      state.report = response.report;
      if (response.stats) state.stats = response.stats;
      if (response.statsAll) state.statsAll = response.statsAll;
      state.step = "bricked";
      renderFlow();
      renderStats();
    });
  }

  function undoReport() {
    if (!state.socket || !state.socket.connected) return;
    state.socket.emit("poll:undo", { slug: POLL_SLUG, deviceId: deviceId }, function (response) {
      if (!response || !response.ok) {
        state.error = response && response.error ? response.error : "Could not undo your report.";
        renderFlow();
        return;
      }
      state.report = null;
      state.bricked = null;
      state.entrypoint = null;
      state.success = null;
      state.workingEntrypoint = null;
      state.step = "bricked";
      state.error = null;
      if (response.stats) state.stats = response.stats;
      if (response.statsAll) state.statsAll = response.statsAll;
      renderFlow();
      renderStats();
    });
  }

  function clearRetry() {
    if (state.retryTimer) {
      clearTimeout(state.retryTimer);
      state.retryTimer = null;
    }
  }

  function failConnection(message) {
    if (state.report) return;
    clearRetry();
    if (state.retries >= 2) {
      state.connection = "error";
      state.error = message;
      renderFlow();
      renderStats();
      return;
    }
    state.retries += 1;
    state.connection = "connecting";
    state.error = null;
    renderFlow();
    renderStats();
    state.retryTimer = setTimeout(function () {
      state.retryTimer = null;
      connect();
    }, 800 * state.retries);
  }

  async function connect() {
    clearRetry();
    if (state.socket) {
      const previous = state.socket;
      state.socket = null;
      previous.disconnect();
    }
    state.connection = "connecting";
    state.error = null;
    renderFlow();

    try {
      const sessionResponse = await fetch("poll-session", {
        credentials: "same-origin",
        headers: { Accept: "application/json" }
      });
      if (!sessionResponse.ok) throw new Error("Session unavailable");
      const session = await sessionResponse.json();
      await loadSocketIO();

      const socket = window.io("/polls", {
        transports: ["websocket", "polling"],
        reconnection: false,
        auth: { csrfToken: session.csrfToken }
      });
      state.socket = socket;

      socket.on("connect", function () {
        if (state.socket !== socket) return;
        socket.emit("poll:status", { slug: POLL_SLUG, deviceId: deviceId }, function (response) {
          if (state.socket !== socket) return;
          if (!response || !response.ok) {
            failConnection(response && response.error ? response.error : "Reporting is temporarily unavailable.");
            return;
          }
          state.report = response.report;
          state.stats = response.stats;
          if (response.statsAll) state.statsAll = response.statsAll;
          state.connection = "ready";
          state.error = null;
          state.retries = 0;
          clearRetry();
          renderFlow();
          renderStats();
        });
      });

      socket.on("poll:stats", function (payload) {
        if (state.socket !== socket) return;
        if (!payload || payload.slug !== POLL_SLUG) return;
        if (payload.stats) state.stats = payload.stats;
        if (payload.statsAll) state.statsAll = payload.statsAll;
        renderStats();
      });

      socket.on("connect_error", function () {
        if (state.socket !== socket) return;
        failConnection("Reporting is temporarily unavailable.");
      });

      socket.on("disconnect", function () {
        if (state.socket !== socket) return;
        failConnection("Connection lost. Retry to report or undo.");
      });
    } catch (error) {
      failConnection("Reporting is temporarily unavailable.");
    }
  }

  window.addEventListener("themechange", function () {
    if (activeStats()) renderStats();
  });

  await chartLoad;

  try {
    const statsResponse = await fetch("polls/" + POLL_SLUG + "/stats", {
      credentials: "same-origin",
      headers: { Accept: "application/json" }
    });
    if (statsResponse.ok) {
      state.stats = await statsResponse.json();
      renderStats();
    }
  } catch (error) {
    /* Socket status will retry the stats load. */
  }

  renderFlow();
  renderStats();
  connect();
}
