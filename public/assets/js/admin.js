import { el, fetchJSON } from "./utils.js";

const POLL_SLUG = "brick-wall";
const ANSWER_FILTERS = [
  { key: "bricked", label: "Bricked" },
  { key: "success", label: "FS / kaiHEN running" }
];

function optionLabel(question, key) {
  if (!question) return key;
  const option = question.options.find(function (item) {
    return item.key === key;
  });
  return option ? option.label : key;
}

function submissionEntrypoints(submission) {
  const values = [];
  if (submission.answers.entrypoint) values.push(submission.answers.entrypoint);
  if (submission.answers.working_entrypoint) values.push(submission.answers.working_entrypoint);
  return values;
}

function formatDate(value) {
  const date = new Date(value);
  if (isNaN(date.getTime())) return String(value || "");
  return date.toLocaleString();
}

function formatAnswerList(submission, config) {
  const list = el("dl", { class: "admin-answer-list" });
  const answers = submission.answers || {};

  if (config && Array.isArray(config.questions)) {
    config.questions.forEach(function (question) {
      const value = answers[question.key];
      if (!value) return;
      list.appendChild(el("dt", {}, [question.prompt]));
      list.appendChild(el("dd", {}, [optionLabel(question, value)]));
    });
  }

  if (!list.childNodes.length) {
    Object.keys(answers).forEach(function (key) {
      list.appendChild(el("dt", {}, [key]));
      list.appendChild(el("dd", {}, [answers[key]]));
    });
  }
  return list;
}

function entrypointOptions(config, submissions) {
  const options = new Map();
  if (config && Array.isArray(config.questions)) {
    config.questions.forEach(function (question) {
      if (question.key !== "entrypoint" && question.key !== "working_entrypoint") return;
      question.options.forEach(function (option) {
        options.set(option.key, option.label);
      });
    });
  }
  submissions.forEach(function (submission) {
    submissionEntrypoints(submission).forEach(function (key) {
      if (!options.has(key)) options.set(key, key);
    });
  });
  return Array.from(options.entries()).map(function (entry) {
    return { key: entry[0], label: entry[1] };
  });
}

export async function initAdmin() {
  const root = document.getElementById("admin-content");
  if (!root) return;

  const state = {
    loading: true,
    configured: true,
    authenticated: false,
    submitting: false,
    busy: false,
    error: null,
    notice: null,
    submissions: [],
    counts: { total: 0, confirmed: 0, unconfirmed: 0 },
    filterStatus: "all",
    filterEntrypoint: "all",
    answerFilters: {
      bricked: "all",
      success: "all"
    },
    selected: new Set()
  };

  let config = null;
  try {
    config = await fetchJSON("data/polls/brick-wall.json");
  } catch (error) {
    config = null;
  }

  function countFor(submissions) {
    const confirmed = submissions.filter(function (item) {
      return item.confirmed;
    }).length;
    return {
      total: submissions.length,
      confirmed: confirmed,
      unconfirmed: submissions.length - confirmed
    };
  }

  function matchesBaseFilters(submission) {
    if (state.filterEntrypoint !== "all") {
      if (submissionEntrypoints(submission).indexOf(state.filterEntrypoint) === -1) {
        return false;
      }
    }
    return ANSWER_FILTERS.every(function (filter) {
      const selected = state.answerFilters[filter.key] || "all";
      if (selected === "all") return true;
      return Boolean(submission.answers) && submission.answers[filter.key] === selected;
    });
  }

  function filteredSubmissions() {
    return state.submissions.filter(function (submission) {
      if (state.filterStatus === "confirmed" && !submission.confirmed) return false;
      if (state.filterStatus === "unconfirmed" && submission.confirmed) return false;
      return matchesBaseFilters(submission);
    });
  }

  function handleUnauthorized() {
    state.authenticated = false;
    state.loading = false;
    state.submitting = false;
    state.busy = false;
    state.submissions = [];
    state.counts = { total: 0, confirmed: 0, unconfirmed: 0 };
    state.selected.clear();
    state.error = "Your admin session expired. Please enter the password again.";
    render();
  }

  async function apiRequest(path, options, treatUnauthorizedAsSession) {
    const response = await fetch(path, Object.assign({
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      }
    }, options || {}));
    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      data = null;
    }
    if (response.status === 401 && treatUnauthorizedAsSession !== false) {
      handleUnauthorized();
      return null;
    }
    if (!response.ok) {
      throw new Error(data && data.error ? data.error : "Request failed (" + response.status + ")");
    }
    return data;
  }

  async function loadSubmissions() {
    state.loading = true;
    render();
    try {
      const data = await apiRequest(
        "admin/submissions?slug=" + encodeURIComponent(POLL_SLUG)
      );
      if (!data) return;
      state.submissions = Array.isArray(data.submissions) ? data.submissions : [];
      state.counts = data.counts || countFor(state.submissions);
      const existingIds = new Set(state.submissions.map(function (item) {
        return item.id;
      }));
      Array.from(state.selected).forEach(function (id) {
        if (!existingIds.has(id)) state.selected.delete(id);
      });
      state.authenticated = true;
      state.error = null;
      state.loading = false;
      render();
    } catch (error) {
      state.loading = false;
      state.error = error.message || "Could not load submissions.";
      render();
    }
  }

  async function checkSession() {
    state.loading = true;
    render();
    try {
      const response = await fetch("admin/session", {
        credentials: "same-origin",
        headers: { Accept: "application/json" }
      });
      const data = await response.json();
      state.configured = data.configured !== false;
      state.authenticated = Boolean(data.authenticated);
      state.loading = false;
      if (state.authenticated) {
        await loadSubmissions();
      } else {
        render();
      }
    } catch (error) {
      state.loading = false;
      state.error = "Could not reach the admin service.";
      render();
    }
  }

  async function login(password) {
    state.submitting = true;
    state.error = null;
    state.notice = null;
    render();
    try {
      const data = await apiRequest("admin/login", {
        method: "POST",
        body: JSON.stringify({ password: password })
      }, false);
      if (!data) {
        state.submitting = false;
        render();
        return;
      }
      state.submitting = false;
      state.authenticated = true;
      await loadSubmissions();
    } catch (error) {
      state.submitting = false;
      state.error = error.message || "Invalid password.";
      render();
      const input = document.getElementById("admin-password");
      if (input) input.focus();
    }
  }

  async function logout() {
    try {
      await fetch("admin/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json" }
      });
    } catch (error) {
      /* Clear the local view regardless. */
    }
    state.authenticated = false;
    state.submissions = [];
    state.counts = { total: 0, confirmed: 0, unconfirmed: 0 };
    state.selected.clear();
    state.error = null;
    state.notice = "Logged out.";
    render();
  }

  async function setConfirmed(ids, confirmed) {
    if (!ids.length || state.busy) return;
    state.busy = true;
    state.error = null;
    state.notice = null;
    render();
    try {
      if (ids.length === 1) {
        const result = await apiRequest(
          "admin/submissions/" + encodeURIComponent(ids[0]) +
            "?slug=" + encodeURIComponent(POLL_SLUG),
          {
            method: "PATCH",
            body: JSON.stringify({ confirmed: confirmed })
          }
        );
        if (!result) {
          state.busy = false;
          return;
        }
      } else {
        const result = await apiRequest(
          "admin/submissions/confirm?slug=" + encodeURIComponent(POLL_SLUG),
          {
            method: "POST",
            body: JSON.stringify({ ids: ids, confirmed: confirmed })
          }
        );
        if (!result) {
          state.busy = false;
          return;
        }
      }
      state.busy = false;
      state.selected.clear();
      state.notice = ids.length === 1
        ? "Submission marked " + (confirmed ? "confirmed." : "unconfirmed.")
        : ids.length + " submissions marked " + (confirmed ? "confirmed." : "unconfirmed.");
      await loadSubmissions();
      render();
    } catch (error) {
      state.busy = false;
      state.error = error.message || "Could not update submission.";
      render();
    }
  }

  function renderLogin() {
    const box = el("div", { class: "admin-login-box" });
    if (!state.configured) {
      box.appendChild(el("h3", { class: "step-title" }, ["Admin access is not configured"]));
      box.appendChild(el("p", { class: "admin-hint" }, [
        "Set the ADMIN_PASSWORD environment variable on the server to enable this section."
      ]));
      root.appendChild(box);
      return;
    }

    const form = el("form", {
      class: "admin-login-form",
      id: "admin-login-form",
      autocomplete: "off",
      novalidate: ""
    });
    form.appendChild(el("h3", { class: "step-title" }, ["Admin access"]));
    form.appendChild(el("p", { class: "admin-hint" }, [
      "Enter the admin password to view and moderate brick wall submissions."
    ]));

    const fieldLabel = el("label", {
      class: "admin-field-label",
      for: "admin-password"
    }, ["Password"]);
    form.appendChild(fieldLabel);

    const input = el("input", {
      class: "admin-input",
      type: "password",
      id: "admin-password",
      name: "admin-password",
      autocomplete: "current-password",
      spellcheck: "false",
      required: "",
      "aria-describedby": state.error ? "admin-login-error" : ""
    });
    if (state.submitting) input.disabled = true;
    form.appendChild(input);

    if (state.error) {
      form.appendChild(el("p", {
        class: "admin-error",
        id: "admin-login-error",
        role: "alert"
      }, [state.error]));
    }
    if (state.notice) {
      form.appendChild(el("p", {
        class: "admin-notice",
        role: "status",
        "aria-live": "polite"
      }, [state.notice]));
    }

    const submitAttrs = { class: "btn-primary", type: "submit" };
    if (state.submitting) submitAttrs.disabled = "";
    const submit = el("button", submitAttrs, [
      state.submitting ? "Checking…" : "Unlock admin"
    ]);
    form.appendChild(el("div", { class: "admin-actions" }, [submit]));

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (state.submitting) return;
      const password = input.value;
      if (!password) {
        state.error = "Enter the admin password.";
        render();
        const nextInput = document.getElementById("admin-password");
        if (nextInput) nextInput.focus();
        return;
      }
      login(password);
    });

    box.appendChild(form);
    root.appendChild(box);
  }

  function renderAdmin() {
    const header = el("div", { class: "admin-toolbar" });
    const heading = el("div", { class: "admin-toolbar-title" });
    heading.appendChild(el("h3", { class: "step-title" }, ["Brick Wall submissions"]));
    heading.appendChild(el("p", { class: "admin-hint" }, [
      "All submissions are shown here regardless of confirmation status."
    ]));
    header.appendChild(heading);

    const headerActions = el("div", { class: "admin-actions" });
    const refresh = el("button", { class: "btn-secondary", type: "button" }, ["Refresh"]);
    refresh.disabled = state.busy;
    refresh.addEventListener("click", function () { loadSubmissions(); });
    const logoutButton = el("button", { class: "btn-secondary", type: "button" }, ["Log out"]);
    logoutButton.addEventListener("click", logout);
    headerActions.appendChild(refresh);
    headerActions.appendChild(logoutButton);
    header.appendChild(headerActions);
    root.appendChild(header);

    if (state.error) {
      root.appendChild(el("p", { class: "admin-error", role: "alert" }, [state.error]));
    }
    if (state.notice) {
      root.appendChild(el("p", {
        class: "admin-notice",
        role: "status",
        "aria-live": "polite"
      }, [state.notice]));
    }

    const baseFiltered = state.submissions.filter(matchesBaseFilters);
    const baseCounts = countFor(baseFiltered);

    const summary = el("div", { class: "admin-summary" });
    [
      { label: "All reports", value: baseCounts.total },
      { label: "Confirmed", value: baseCounts.confirmed },
      { label: "Unconfirmed", value: baseCounts.unconfirmed }
    ].forEach(function (item) {
      const card = el("div", { class: "admin-summary-card" });
      card.appendChild(el("span", { class: "admin-summary-value" }, [String(item.value)]));
      card.appendChild(el("span", { class: "admin-summary-label" }, [item.label]));
      summary.appendChild(card);
    });
    root.appendChild(summary);

    const filters = el("div", { class: "admin-filters" });
    const statusGroup = el("div", {
      class: "admin-filter-group",
      role: "group",
      "aria-label": "Filter by confirmation status"
    });
    statusGroup.appendChild(el("span", { class: "admin-filter-label" }, ["Status"]));
    const statusButtons = el("div", { class: "admin-segmented" });
    [
      { key: "all", label: "All" },
      { key: "confirmed", label: "Confirmed" },
      { key: "unconfirmed", label: "Unconfirmed" }
    ].forEach(function (item) {
      const active = state.filterStatus === item.key;
      const button = el("button", {
        class: "admin-segment-btn" + (active ? " is-active" : ""),
        type: "button",
        "aria-pressed": active ? "true" : "false"
      }, [item.label]);
      button.addEventListener("click", function () {
        state.filterStatus = item.key;
        state.selected.clear();
        render();
      });
      statusButtons.appendChild(button);
    });
    statusGroup.appendChild(statusButtons);
    filters.appendChild(statusGroup);

    const entryGroup = el("div", { class: "admin-filter-group" });
    const entryLabel = el("label", {
      class: "admin-filter-label",
      for: "admin-entrypoint-filter"
    }, ["Entry point"]);
    entryGroup.appendChild(entryLabel);
    const entrySelect = el("select", {
      class: "admin-select",
      id: "admin-entrypoint-filter",
      name: "entrypoint-filter"
    });
    const allOption = el("option", { value: "all" }, ["All entry points"]);
    entrySelect.appendChild(allOption);
    entrypointOptions(config, state.submissions).forEach(function (option) {
      entrySelect.appendChild(el("option", { value: option.key }, [option.label]));
    });
    entrySelect.value = state.filterEntrypoint;
    entrySelect.addEventListener("change", function () {
      state.filterEntrypoint = entrySelect.value;
      state.selected.clear();
      render();
    });
    entryGroup.appendChild(entrySelect);
    filters.appendChild(entryGroup);

    ANSWER_FILTERS.forEach(function (answerFilter) {
      const question = config && Array.isArray(config.questions)
        ? config.questions.find(function (item) {
            return item.key === answerFilter.key;
          })
        : null;
      const selectId = "admin-filter-" + answerFilter.key;
      const group = el("div", { class: "admin-filter-group" });
      group.appendChild(el("label", {
        class: "admin-filter-label",
        for: selectId
      }, [answerFilter.label]));
      const select = el("select", {
        class: "admin-select",
        id: selectId,
        name: answerFilter.key + "-filter"
      });
      select.appendChild(el("option", { value: "all" }, ["Any"]));
      const options = question && Array.isArray(question.options) && question.options.length
        ? question.options
        : [{ key: "yes", label: "Yes" }, { key: "no", label: "No" }];
      options.forEach(function (option) {
        select.appendChild(el("option", { value: option.key }, [option.label]));
      });
      select.value = state.answerFilters[answerFilter.key] || "all";
      select.addEventListener("change", function () {
        state.answerFilters[answerFilter.key] = select.value;
        state.selected.clear();
        render();
      });
      group.appendChild(select);
      filters.appendChild(group);
    });
    root.appendChild(filters);

    const visible = filteredSubmissions();
    const visibleIds = visible.map(function (item) { return item.id; });
    const selectedVisible = visibleIds.filter(function (id) {
      return state.selected.has(id);
    });

    const bulk = el("div", { class: "admin-bulk" });
    const selectAllLabel = el("label", { class: "admin-checkbox-label" });
    const selectAll = el("input", {
      type: "checkbox",
      id: "admin-select-all",
      name: "select-all"
    });
    selectAll.checked = visibleIds.length > 0 && selectedVisible.length === visibleIds.length;
    selectAll.indeterminate = selectedVisible.length > 0 && selectedVisible.length < visibleIds.length;
    selectAll.disabled = !visibleIds.length || state.busy;
    selectAll.addEventListener("change", function () {
      if (selectAll.checked) {
        visibleIds.forEach(function (id) { state.selected.add(id); });
      } else {
        visibleIds.forEach(function (id) { state.selected.delete(id); });
      }
      render();
    });
    selectAllLabel.appendChild(selectAll);
    selectAllLabel.appendChild(el("span", {}, [
      "Select all" + (visible.length ? " (" + visible.length + ")" : "")
    ]));
    bulk.appendChild(selectAllLabel);

    const bulkActions = el("div", { class: "admin-actions" });
    const confirmSelected = el("button", {
      class: "btn-primary",
      type: "button"
    }, ["Confirm selected (" + selectedVisible.length + ")"]);
    confirmSelected.disabled = !selectedVisible.length || state.busy;
    confirmSelected.addEventListener("click", function () {
      setConfirmed(selectedVisible, true);
    });
    const unconfirmSelected = el("button", {
      class: "btn-secondary",
      type: "button"
    }, ["Unconfirm selected (" + selectedVisible.length + ")"]);
    unconfirmSelected.disabled = !selectedVisible.length || state.busy;
    unconfirmSelected.addEventListener("click", function () {
      setConfirmed(selectedVisible, false);
    });
    bulkActions.appendChild(confirmSelected);
    bulkActions.appendChild(unconfirmSelected);
    bulk.appendChild(bulkActions);
    root.appendChild(bulk);

    if (!visible.length) {
      root.appendChild(el("p", { class: "admin-empty" }, [
        state.submissions.length
          ? "No submissions match these filters."
          : "No brick wall submissions yet."
      ]));
      return;
    }

    const list = el("div", { class: "admin-submission-list" });
    visible.forEach(function (submission) {
      const confirmed = Boolean(submission.confirmed);
      const row = el("div", {
        class: "admin-submission" + (confirmed ? " is-confirmed" : " is-unconfirmed")
      });

      const checkLabel = el("label", { class: "admin-checkbox-label admin-row-check" });
      const checkbox = el("input", {
        type: "checkbox",
        name: "submission-" + submission.id,
        value: submission.id
      });
      checkbox.checked = state.selected.has(submission.id);
      checkbox.disabled = state.busy;
      checkbox.setAttribute("aria-label", "Select submission " + submission.id);
      checkbox.addEventListener("change", function () {
        if (checkbox.checked) state.selected.add(submission.id);
        else state.selected.delete(submission.id);
        render();
      });
      checkLabel.appendChild(checkbox);
      checkLabel.appendChild(el("span", { class: "sr-only" }, [
        "Select submission " + submission.id
      ]));
      row.appendChild(checkLabel);

      const body = el("div", { class: "admin-submission-body" });
      const head = el("div", { class: "admin-submission-head" });
      head.appendChild(el("span", {
        class: "admin-status-badge " + (confirmed ? "badge-confirmed" : "badge-unconfirmed")
      }, [confirmed ? "Confirmed" : "Unconfirmed"]));
      head.appendChild(el("time", {
        class: "admin-date",
        datetime: submission.createdAt
      }, [formatDate(submission.createdAt)]));
      body.appendChild(head);
      body.appendChild(formatAnswerList(submission, config));
      body.appendChild(el("code", {
        class: "admin-submission-id",
        title: submission.id
      }, [submission.id]));
      row.appendChild(body);

      const toggle = el("button", {
        class: confirmed ? "btn-secondary" : "btn-primary",
        type: "button"
      }, [confirmed ? "Mark unconfirmed" : "Confirm"]);
      toggle.disabled = state.busy;
      toggle.addEventListener("click", function () {
        setConfirmed([submission.id], !confirmed);
      });
      row.appendChild(toggle);
      list.appendChild(row);
    });
    root.appendChild(list);
  }

  function render() {
    root.innerHTML = "";

    if (state.loading) {
      root.appendChild(el("p", { class: "brickwall-loading" }, ["Loading admin…"]));
      return;
    }

    if (!state.authenticated) {
      renderLogin();
      return;
    }

    renderAdmin();
  }

  await checkSession();
}
