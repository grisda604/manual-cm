/**
 * Puts a zoomed/focused <Screenshot> on the left and the paragraphs/lists that explain it on the right
 * (two columns on large screens, stacked on small ones).
 *
 * Applies to <Screenshot> elements at the top level of an MDX page that
 *   - are zoom crops: slug="layout" or sub="ui/…" (full-page screenshots keep the full width), and
 *   - are not marked `wide` (very wide strips such as the top bar stay full width), and
 *   - are followed by at least one paragraph / list. Everything up to the next heading, table, Steps, Tour, Callout
 *     or another Screenshot is moved into the right-hand column.
 */
const TEXT_TAGS = new Set(["p", "ul", "ol", "blockquote"]);

const attr = (node, name) => node.attributes?.find((a) => a.type === "mdxJsxAttribute" && a.name === name);
const isShot = (n) => n.type === "mdxJsxFlowElement" && n.name === "Screenshot";
const isBlank = (n) => n.type === "text" && !n.value.trim();

function wanted(node) {
  if (!isShot(node) || attr(node, "wide")) return false;
  const slug = attr(node, "slug")?.value;
  const sub = attr(node, "sub")?.value;
  return slug === "layout" || (typeof sub === "string" && sub.startsWith("ui/"));
}

export default function rehypeSplit() {
  return (tree) => {
    const kids = tree.children;
    const out = [];
    for (let i = 0; i < kids.length; i++) {
      const node = kids[i];
      if (!wanted(node)) {
        out.push(node);
        continue;
      }
      const text = [];
      let j = i + 1;
      for (; j < kids.length; j++) {
        const n = kids[j];
        if (isBlank(n)) continue;
        if (n.type === "element" && TEXT_TAGS.has(n.tagName)) text.push(n);
        else break;
        if (text.length >= 8) {
          j++;
          break;
        }
      }
      if (!text.length) {
        out.push(node);
        continue;
      }
      out.push({
        type: "element",
        tagName: "div",
        properties: { className: ["split"] },
        children: [node, { type: "element", tagName: "div", properties: { className: ["split-text"] }, children: text }],
      });
      i = j - 1;
    }
    tree.children = out;
  };
}
