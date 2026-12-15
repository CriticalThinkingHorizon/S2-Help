import { el, fetchJSON, slugify } from "./utils.js";

export async function initResources() {
  const resourceGroups = await fetchJSON("data/resources.json");
  const resourcesList = document.getElementById("resources-list");

  resourceGroups.forEach(function (group) {
    const groupEl = el("div", { class: "resource-group" });
    groupEl.appendChild(el("h3", {}, [group.title]));
    group.items.forEach(function (item) {
      const itemEl = el("div", {
        class: "resource-item",
        id: "resource-" + (item.id || slugify(item.title))
      });
      itemEl.appendChild(el("span", { class: "resource-title" }, [item.title]));
      if (item.desc) {
        itemEl.appendChild(el("span", { class: "resource-desc" }, [item.desc]));
      }
      if (item.notes) {
        itemEl.appendChild(el("span", { class: "resource-notes" }, [item.notes]));
      }
      const isInternal = typeof item.url === "string" && item.url.charAt(0) === "#";
      const linkAttrs = { href: item.url };
      if (!isInternal) {
        linkAttrs.target = "_blank";
        linkAttrs.rel = "noopener noreferrer";
      }
      const link = el("a", linkAttrs, [item.url]);
      itemEl.appendChild(link);
      groupEl.appendChild(itemEl);
    });
    resourcesList.appendChild(groupEl);
  });
}
