import { el, fetchJSON, buildResourceIndex, resolveResourceRef } from "./utils.js";

function renderList(items, className) {
  const list = el("ul", { class: className || "smilebasic-list" });
  (items || []).forEach(function (item) {
    list.appendChild(el("li", {}, [item]));
  });
  return list;
}

function renderProfile(profile) {
  const card = el("article", { class: "ns2jb-profile" });

  const head = el("div", { class: "ns2jb-profile-head" });
  head.appendChild(el("h3", { class: "ns2jb-profile-name" }, [profile.name]));
  if (profile.tag) {
    head.appendChild(el("span", { class: "ns2jb-profile-tag" }, [profile.tag]));
  }
  card.appendChild(head);

  card.appendChild(el("p", { class: "ns2jb-profile-summary" }, [profile.summary]));

  const bestFor = el("p", { class: "ns2jb-bestfor" });
  bestFor.appendChild(el("strong", {}, ["Best for: "]));
  bestFor.appendChild(document.createTextNode(profile.bestFor || ""));
  card.appendChild(bestFor);

  if (profile.url) {
    card.appendChild(el("a", {
      class: "ns2jb-repo-link",
      href: profile.url,
      target: "_blank",
      rel: "noopener noreferrer"
    }, [profile.url]));
  }

  const columns = el("div", { class: "ns2jb-proscons" });
  const pros = el("div", { class: "ns2jb-pros" });
  pros.appendChild(el("h4", {}, ["Pros"]));
  pros.appendChild(renderList(profile.pros));
  columns.appendChild(pros);

  const cons = el("div", { class: "ns2jb-cons" });
  cons.appendChild(el("h4", {}, ["Cons"]));
  cons.appendChild(renderList(profile.cons));
  columns.appendChild(cons);

  card.appendChild(columns);
  return card;
}

function renderComparison(comparison) {
  const wrap = el("div", {
    class: "comparison-table-wrap",
    role: "region",
    "aria-label": "Comparison of Kurumuz ns2jb and so1anum ns2jb",
    tabindex: "0"
  });
  const table = el("table", { class: "comparison-table" });
  table.appendChild(el("caption", { class: "sr-only" }, [
    "Comparison of Kurumuz ns2jb and so1anum ns2jb"
  ]));

  const thead = el("thead");
  const headRow = el("tr");
  (comparison.columns || ["Aspect", "Kurumuz ns2jb", "so1anum ns2jb"]).forEach(function (column) {
    headRow.appendChild(el("th", { scope: "col" }, [column]));
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = el("tbody");
  (comparison.rows || []).forEach(function (row) {
    const tr = el("tr");
    tr.appendChild(el("th", { scope: "row" }, [row.label]));
    tr.appendChild(el("td", {}, [row.kurumuz || ""]));
    tr.appendChild(el("td", {}, [row.so1anum || ""]));
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

function renderResources(container, ids, resourceIndex) {
  const links = (ids || [])
    .map(function (id) { return resolveResourceRef(id, resourceIndex); })
    .filter(Boolean);
  if (!links.length) return;

  const box = el("div", { class: "related-resources" });
  box.appendChild(el("p", { class: "related-label" }, ["Repositories"]));
  links.forEach(function (link) {
    const anchor = el("a", {
      class: "related-link",
      href: link.url,
      target: "_blank",
      rel: "noopener noreferrer"
    });
    anchor.appendChild(el("span", { class: "related-title" }, [link.title]));
    anchor.appendChild(el("span", { class: "related-url" }, [link.url]));
    if (link.notes) {
      anchor.appendChild(el("span", { class: "related-notes" }, [link.notes]));
    }
    box.appendChild(anchor);
  });
  container.appendChild(box);
}

export async function initSmilebasic() {
  const root = document.getElementById("smilebasic-content");
  if (!root) return;

  const data = await fetchJSON("data/smilebasic.json");
  const resourceGroups = await fetchJSON("data/resources.json");
  const resourceIndex = buildResourceIndex(resourceGroups);
  root.innerHTML = "";

  const intro = el("div", { class: "smilebasic-info" });
  intro.appendChild(el("p", { class: "smilebasic-intro" }, [data.intro]));

  if (data.callout) {
    intro.appendChild(el("p", { class: "smilebasic-callout" }, [data.callout]));
  }

  intro.appendChild(el("h3", { class: "smilebasic-section-title" }, ["Requirements"]));
  intro.appendChild(renderList(data.requirements));

  intro.appendChild(el("h3", { class: "smilebasic-section-title" }, ["Choose your tool"]));
  const profiles = el("div", { class: "ns2jb-profiles" });
  (data.profiles || []).forEach(function (profile) {
    profiles.appendChild(renderProfile(profile));
  });
  intro.appendChild(profiles);

  intro.appendChild(el("h3", { class: "smilebasic-section-title" }, ["Comparison"]));
  if (data.comparison) {
    intro.appendChild(renderComparison(data.comparison));
  }

  intro.appendChild(el("h3", { class: "smilebasic-section-title" }, ["Common workflow"]));
  const steps = el("ol", { class: "smilebasic-steps" });
  (data.commonSteps || []).forEach(function (step) {
    steps.appendChild(el("li", {}, [step]));
  });
  intro.appendChild(steps);

  if (Array.isArray(data.notes) && data.notes.length) {
    intro.appendChild(el("h3", { class: "smilebasic-section-title" }, ["Good to know"]));
    intro.appendChild(renderList(data.notes));
  }

  renderResources(intro, data.resources, resourceIndex);
  root.appendChild(intro);
}
