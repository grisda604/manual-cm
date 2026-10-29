import { readFileSync } from "node:fs";

/**
 * Gives every h2/h3 of an MDX page an English, URL-safe id (e.g. /docs/admins#permission-presets).
 * Thai heading text -> English id comes from lib/heading-ids.json. Unknown headings fall back to
 * `section-<n>` (and warn), so add the new heading to the JSON file. Ids are unique per page.
 */
const MAP = JSON.parse(readFileSync(new URL("./heading-ids.json", import.meta.url), "utf8"));

const textOf = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(textOf).join(""));

export default function rehypeHeadingIds() {
  return (tree, file) => {
    const used = new Set();
    let n = 0;
    const walk = (node) => {
      if (node.type === "element" && (node.tagName === "h2" || node.tagName === "h3")) {
        n++;
        const text = textOf(node).trim().replace(/\s+/g, " ");
        let base = node.properties?.id || MAP[text];
        if (!base) {
          base = `section-${n}`;
          console.warn(`[heading-ids] no English id for "${text}" (${file.path ?? "mdx"}) — add it to lib/heading-ids.json`);
        }
        let id = base;
        for (let k = 2; used.has(id); k++) id = `${base}-${k}`;
        used.add(id);
        node.properties = { ...node.properties, id };
      }
      (node.children ?? []).forEach(walk);
    };
    walk(tree);
  };
}
