// Apple's developer documentation and Human Interface Guidelines: a script draws each page from a file of its own, which
// anyone may ask for. The page comes in from that file, with its headings, tables, pictures and code.
import { ask, esc, link, type Thread } from "./posts.ts";

interface Node {
  type?: string; text?: string; level?: number; code?: string | string[]; syntax?: string; name?: string; identifier?: string; title?: string; header?: string;
  inlineContent?: Node[]; content?: Node[]; items?: (Node | string)[]; rows?: Node[][][]; tabs?: Node[]; columns?: Node[];
  overridingTitle?: string; term?: Node; definition?: Node;
}
interface Ref { type?: string; title?: string; url?: string; alt?: string | null; abstract?: Node[]; variants?: { url: string; traits?: string[] }[] }
interface Page {
  metadata?: { title?: string; customMetadata?: Record<string, string> };
  abstract?: Node[];
  primaryContentSections?: { kind: string; content?: Node[]; declarations?: { tokens?: { text?: string }[] }[] }[];
  topicSections?: { title?: string; identifiers?: string[] }[];
  references?: Record<string, Ref>;
}

const SITE = "https://developer.apple.com";

function drawn(page: Page): string {
  const refs = page.references ?? {};
  const inline = (nodes: Node[] = []): string => nodes.map((n) => {
    if (n.type === "codeVoice") return `<code>${esc(String(n.code ?? ""))}</code>`;
    if (n.type === "strong" || n.type === "emphasis") {
      const tag = n.type === "strong" ? "strong" : "em", said = inline(n.inlineContent);
      return said.trim() ? `<${tag}>${said}</${tag}>` : said;
    }
    if (n.type === "reference") return to(n.identifier ?? "", n.overridingTitle);
    if (n.type === "image") return picture(n.identifier ?? "");
    return n.text !== undefined ? esc(n.text) : inline(n.inlineContent);
  }).join("");
  const to = (id: string, named?: string) => {
    const r = refs[id], words = named ?? r?.title ?? "", at = r?.url ?? "";
    return link(at.startsWith("/") ? SITE + at : at, words);
  };
  const picture = (id: string) => {
    const r = refs[id], v = r?.variants ?? [], src = (v.find((x) => x.traits?.includes("2x") && !x.traits.includes("dark")) ?? v.find((x) => !x.traits?.includes("dark")) ?? v[0])?.url;
    return r?.type === "image" && src ? `<img src="${esc(src.startsWith("/") ? SITE + "/tutorials" + src : src)}" alt="${esc(r.alt ?? "")}">` : "";
  };
  const blocks = (nodes: Node[] = []): string => nodes.map((n): string => {
    switch (n.type) {
      case "heading": return `<h${Math.min(6, n.level ?? 2)}>${esc(n.text ?? "")}</h${Math.min(6, n.level ?? 2)}>`;
      case "paragraph": return `<p>${inline(n.inlineContent)}</p>`;
      case "small": return `<p>${inline(n.inlineContent)}</p>`;
      case "codeListing": return `<pre><code class="language-${esc(n.syntax ?? "")}">${esc([n.code ?? []].flat().join("\n"))}</code></pre>`;
      case "aside": return `<blockquote><p><strong>${esc(n.name ?? "Note")}</strong></p>${blocks(n.content)}</blockquote>`;
      case "unorderedList": case "orderedList": {
        const tag = n.type === "orderedList" ? "ol" : "ul";
        return `<${tag}>${(n.items ?? []).map((i) => `<li>${typeof i === "string" ? to(i) : blocks(i.content)}</li>`).join("")}</${tag}>`;
      }
      case "termList": return `<ul>${(n.items ?? []).map((i) => (typeof i === "string" ? "" : `<li><strong>${inline(i.term?.inlineContent)}</strong>: ${blocks(i.definition?.content)}</li>`)).join("")}</ul>`;
      case "links": return `<ul>${(n.items ?? []).map((i) => (typeof i === "string" && refs[i]?.title ? `<li>${to(i)}</li>` : "")).join("")}</ul>`;
      case "table": {
        // A cell of one paragraph is its words: a paragraph in a cell breaks the row.
        const cell = (c: Node[], tag: string) => `<${tag}>${c.map((x) => (x.type === "paragraph" ? inline(x.inlineContent) : blocks([x]))).join("<br>")}</${tag}>`;
        return `<table>${(n.rows ?? []).map((r, i) => `<tr>${r.map((c) => cell(c, i === 0 && /row|both/.test(n.header ?? "") ? "th" : "td")).join("")}</tr>`).join("")}</table>`;
      }
      // Tabs hold one size or platform each, under its own name.
      case "tabNavigator": return (n.tabs ?? []).map((t) => (t.content?.[0]?.type === "heading" ? "" : `<p><strong>${esc(t.title ?? "")}</strong></p>`) + blocks(t.content)).join("");
      case "row": return (n.columns ?? []).map((c) => blocks(c.content)).join("");
      case "image": return `<p>${picture(n.identifier ?? "")}</p>`;
      default: return n.inlineContent ? `<p>${inline(n.inlineContent)}</p>` : blocks(n.content);
    }
  }).join("\n");
  const main = (page.primaryContentSections ?? []).map((s) => (s.declarations ? s.declarations.map((d) => `<pre><code class="language-swift">${esc((d.tokens ?? []).map((t) => t.text ?? "").join(""))}</code></pre>`).join("") : blocks(s.content))).join("\n");
  // What a framework or a type holds, each with the line Apple gives it.
  const topics = (page.topicSections ?? []).map((t) => `<h3>${esc(t.title ?? "")}</h3><ul>${(t.identifiers ?? []).filter((i) => refs[i]?.title).map((i) => `<li>${to(i)}${refs[i]!.abstract?.length ? `: ${inline(refs[i]!.abstract)}` : ""}</li>`).join("")}</ul>`).join("");
  return `<p>${inline(page.abstract)}</p>${main}${topics ? `<h2>Topics</h2>${topics}` : ""}`;
}

/** A page of Apple's documentation, by its address; none when it isn't one, or its file won't come. */
export async function applePage(url: string): Promise<Thread | undefined> {
  const at = URL.parse(url);
  if (at?.hostname !== "developer.apple.com") return undefined;
  const path = at.pathname.replace(/\/$/, "").toLowerCase();
  if (!/^\/(?:design\/human-interface-guidelines|documentation)(?:\/|$)/.test(path)) return undefined;
  const page = await ask<Page>(`${SITE}/tutorials/data${path}.json`);
  const title = page?.metadata?.title;
  if (!page || !title) return undefined;
  const html = drawn(page);
  const day = page.metadata?.customMetadata?.["alert-date"];
  return { title, author: "Apple", published: /^\d{4}-\d\d-\d\d$/.test(day ?? "") ? day : undefined, html: `<html><head><title>${esc(title)}</title></head><body><article>${html}</article></body></html>` };
}
