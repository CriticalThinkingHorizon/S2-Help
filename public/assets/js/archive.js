import { el, fetchJSON, slugify } from "./utils.js";

export async function initArchive() {
  const root = document.getElementById("archive-content");
  if (!root) return;

  const data = await fetchJSON("data/archive.json");
  root.innerHTML = "";

  if (data.notice) {
    root.appendChild(el("p", { class: "archive-notice" }, [data.notice]));
  }

  (data.groups || []).forEach(function (group) {
    const groupEl = el("div", { class: "resource-group" });
    groupEl.appendChild(el("h3", {}, [group.title]));
    if (group.description) {
      groupEl.appendChild(el("p", { class: "archive-group-desc" }, [group.description]));
    }

    (group.items || []).forEach(function (item) {
      const itemEl = el("div", {
        class: "resource-item",
        id: "archive-" + (item.id || slugify(item.title))
      });
      itemEl.appendChild(el("span", { class: "resource-title" }, [item.title]));
      if (item.desc) {
        itemEl.appendChild(el("span", { class: "resource-desc" }, [item.desc]));
      }
      if (item.notes) {
        itemEl.appendChild(el("span", { class: "resource-notes" }, [item.notes]));
      }
      itemEl.appendChild(el("a", {
        href: item.url,
        target: "_blank",
        rel: "noopener noreferrer"
      }, [item.url]));
      groupEl.appendChild(itemEl);
    });

    root.appendChild(groupEl);
  });
}
