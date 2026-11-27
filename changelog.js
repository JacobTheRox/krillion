// Shows changelog.md as a page.  A tiny markdown reader: headings, bullet lists, **bold**, *italic*, `code`.
function inline(doc, text, parent) {
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  for (const part of text.split(pattern)) {
    if (!part) continue;
    let el;
    if (part.startsWith("**")) { el = doc.createElement("strong"); el.textContent = part.slice(2, -2); }
    else if (part.startsWith("`")) { el = doc.createElement("code"); el.textContent = part.slice(1, -1); }
    else if (part.startsWith("*") && part.length > 2) { el = doc.createElement("em"); el.textContent = part.slice(1, -1); }
    else el = doc.createTextNode(part);
    parent.appendChild(el);
  }
}

export function render(markdown, root, doc = document) {
  let card = null;
  let list = null;
  const newCard = () => { card = doc.createElement("div"); card.className = "card"; root.appendChild(card); list = null; return card; };
  for (const raw of markdown.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) { continue; }
    let match;
    if ((match = /^(#{1,3})\s+(.*)$/.exec(line))) {
      const level = match[1].length;
      if (level <= 2 && (level === 2 || !card)) newCard();
      if (!card) newCard();
      const heading = doc.createElement("h" + level);
      inline(doc, match[2], heading);
      card.appendChild(heading);
      list = null;
    } else if ((match = /^(\s*)[-*]\s+(.*)$/.exec(line))) {
      if (!card) newCard();
      const nested = match[1].length >= 2;
      if (!list || (nested && !list.nested)) {
        const ul = doc.createElement("ul");
        if (nested && list) list.item.appendChild(ul); else card.appendChild(ul);
        ul.nested = nested;
        list = { ul, nested, item: null };
      }
      if (!nested && list.nested) { list = { ul: card.lastChild, nested: false, item: null }; }
      const li = doc.createElement("li");
      inline(doc, match[2], li);
      list.ul.appendChild(li);
      if (!nested) list.item = li;
    } else {
      if (!card) newCard();
      const p = doc.createElement("p");
      inline(doc, line.trim(), p);
      card.appendChild(p);
      list = null;
    }
  }
}

if (typeof document !== "undefined" && document.getElementById("changelog")) {
  const target = document.getElementById("changelog");
  fetch("changelog.md").then((r) => r.text()).then((text) => render(text, target, document))
    .catch(() => { target.textContent = "Das Änderungsprotokoll konnte nicht geladen werden."; });
}
