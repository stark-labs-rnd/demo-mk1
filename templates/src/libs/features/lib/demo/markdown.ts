/**
 * A small Markdown → HTML converter for the run sheet (DEMO.md) on /command-center: headings, paragraphs,
 * nested ordered/unordered lists, tables, code fences, **bold**, *italic*, `code`, [links](url) and bare URLs.
 * Site paths in code spans (`/hotels/maui`) become links. Input is the demo's own file; HTML is escaped first.
 */
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const inline = (s: string) => {
  const codes: string[] = [];
  let out = esc(s).replace(/`([^`]+)`/g, (_, c: string) => {
    codes.push(
      /^\/[^\s]*$/.test(c)
        ? `<a href="${c}"><code>${c}</code></a>`
        : `<code>${c}</code>`,
    );
    return `\u0000${codes.length - 1}\u0000`;
  });
  out = out
    .replace(
      /\[([^\]]+)\]\(([^)\s]+)\)/g,
      (_, t, u) =>
        `<a href="${u}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener noreferrer"' : ""}>${t}</a>`,
    )
    .replace(
      /(^|[\s(])(https?:\/\/[^\s<)]+)/g,
      (_, p, u) =>
        `${p}<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`,
    )
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
};

export const markdownToHtml = (md: string): string => {
  const lines = md.replace(/<!--[\s\S]*?-->/g, "").split("\n");
  const html: string[] = [];
  const lists: { indent: number; tag: "ol" | "ul" }[] = [];
  let para: string[] = [];
  // The current list item's text: wrapped lines join first, so **bold** / *italic* can span them.
  let item: string | null = null;
  const flushItem = () => {
    if (item !== null) html.push(inline(item));
    item = null;
  };
  const flushPara = () => {
    if (para.length) html.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const closeLists = (toIndent = -1) => {
    flushItem();
    while (lists.length && lists[lists.length - 1].indent > toIndent)
      html.push(`</li></${lists.pop()!.tag}>`);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flushPara();
      closeLists();
      const code: string[] = [];
      while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
      html.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flushPara();
      closeLists();
      const level = Math.min(h[1].length + 1, 6);
      html.push(`<h${level}>${inline(h[2])}</h${level}>`);
      continue;
    }
    if (/^\s*\|/.test(line)) {
      flushPara();
      closeLists();
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        rows.push(
          lines[i]
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => c.trim()),
        );
        i++;
      }
      i--;
      const body = rows.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)));
      const [head, ...rest] = body;
      html.push(
        `<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rest
          .map(
            (r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`,
          )
          .join("")}</tbody></table>`,
      );
      continue;
    }
    const li = line.match(/^(\s*)(\d+\.|[-*])\s+(.*)$/);
    if (li) {
      flushPara();
      const indent = li[1].length;
      const tag = /\d/.test(li[2]) ? "ol" : "ul";
      flushItem();
      const top = lists[lists.length - 1];
      if (!top || indent > top.indent) {
        lists.push({ indent, tag });
        html.push(`<${tag}><li>`);
      } else {
        closeLists(indent);
        html.push(`</li><li>`);
      }
      item = li[3];
      continue;
    }
    if (!line.trim()) {
      flushPara();
      continue;
    }
    // A wrapped continuation of a list item, or a paragraph line.
    if (lists.length && item !== null && /^\s+/.test(line))
      item += ` ${line.trim()}`;
    else {
      closeLists();
      para.push(line.trim());
    }
  }
  flushPara();
  closeLists();
  return html.join("");
};
