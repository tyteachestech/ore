import { cleanAuthor, cleanDate } from "./check.ts";

/** A Markdeep document ("Ray Tracing in One Weekend"): Markdown a script draws in the browser, sent as plain text in an
 *  HTML file, which came in as one run of words with its code in the middle of sentences. */
export function markdeep(html: string, url: string): { title?: string; author?: string; published?: string; markdown: string } | undefined {
  if (!/<script[^>]*\bmarkdeep[\w.-]*\.js\b|<!--\s*Markdeep:/i.test(html)) return undefined;
  const text = (html.replace(/\r/g, "").split(/<!--\s*Markdeep:/i)[0]!.length > 800 ? html.replace(/<!--\s*Markdeep:[\s\S]*$/i, "") : html)
    .replace(/<(script|style|title)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<!doctype[^>]*>|<\/?(?:meta|link|html|head|body)\b[^>]*>|^ *\(insert \S+ here\) *$/gim, "");
  const refs = new Map<string, string>();
  const body = text.replace(/^ {0,3}\[([^\]\n]+)\]:\s*(\S+)[^\n]*$/gm, (_, name: string, to: string) => (refs.set(name.toLowerCase(), URL.parse(to, url)?.href ?? to), ""));
  const words = (s: string) => s.replace(/<[^>\n]+>/g, "").replace(/\s+/g, " ").replace(/^\s*(?:Figure|Image|Listing|Table) \[[\w-]+\]:? ?/, "").trim();
  const links = (s: string) => s
    .replace(/!\[((?:[^\][]|\[[^\]]*\])*)\]\(\s*<?([^\s)>]+)>?[^)]*\)/g, (_, alt: string, to: string) => `\n\n![${words(alt)}](${URL.parse(to, url)?.href ?? to})\n\n`)
    .replace(/(?<!!)\[([^\]\n]+)\]\[([^\]\n]*)\]/g, (all, label: string, name: string) => { const to = refs.get((name || label).toLowerCase()); return to ? `[${label}](${to})` : name ? label : all; })
    .replace(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g, (_, to: string) => `](${URL.parse(to, url)?.href ?? to})`)
    // "[Listing [vec3-class]: …]", a caption under its code, and "Figure [lerp]" in a sentence.
    .replace(/^ *\[(?:Listing|Figure|Table) \[[\w-]+\]:? ?(.*?)\] *$/gm, (_, said: string) => `*${words(said)}*`)
    .replace(/\b(Listing|Figure|Table) \[([\w-]+)\]/g, (_, kind: string, id: string) => `${kind.toLowerCase()} “${id.replace(/-/g, " ")}”`)
    .replace(/<br\s*\/?>|<\/?(?:div|center|span|small|p)\b[^>]*>/gi, "").replace(/<(kbd|code)>(.*?)<\/\1>/gi, "`$2`").replace(/<(b|strong)>(.*?)<\/\1>/gi, "**$2**").replace(/<(i|em)>(.*?)<\/\1>/gi, "*$2*")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  // Code is between rows of ~ or `, set in as its paragraph is; a second row with words after it only marks some of it.
  const out: string[] = []; let prose: string[] = [];
  const flush = () => { out.push(links(prose.map((l) => l.replace(/^ {1,8}(?=\S)(?![-*+] |\d+[.)] )/, "")).join("\n"))); prose = []; };
  const lines = body.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const open = /^( *)(~{3,}|`{3,}) *([\w+#-]*)[^~`]*$/.exec(lines[i]!);
    if (!open) { prose.push(lines[i]!); continue; }
    const code: string[] = [], mark = open[2]![0]!, row = new RegExp(`^ *\\${mark}{3,}`);
    for (i++; i < lines.length; i++) {
      if (!row.test(lines[i]!)) code.push(lines[i]!.startsWith(open[1]!) ? lines[i]!.slice(open[1]!.length) : lines[i]!.trimStart());
      else if (!/[\w+#]/.test(lines[i]!)) break;
    }
    flush();
    out.push(`\n\`\`\`${open[3]!.toLowerCase()}\n${code.join("\n").replace(/^\n+|\n+$/g, "")}\n\`\`\`\n`);
  }
  flush();
  let md = out.join("\n").replace(/^(?!\s)(.{1,160})\n(={4,}|-{4,})[ \t]*$/gm, (_, head: string, under: string) => `\n${under[0] === "=" ? "##" : "###"} ${head.trim()}\n`)
    .replace(/^(#{1,5}) +(.*?) *#*$/gm, "$1 $2").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  // Its first bold line is the title, with who wrote it and when on the lines under it.
  const title = /^\*\*([^*\n]{3,160})\*\*\s*$/m.exec(md.slice(0, 600));
  const first = /^#{1,5} /m.exec(md)?.index ?? 0;
  const top = title ? md.slice(title.index + title[0].length, Math.max(first, title.index + title[0].length)) : "";
  const names = top.split("\n").map((l) => l.trim()).find((l) => /^(?:\[?\p{Lu}[\p{L}.’'-]+ [\p{Lu}][^,]{1,40}(?:\]\(\S+\))?(?:, | and |$))+/u.test(l) && !/copyright|version|\d/i.test(l.replace(/\(\S+\)/g, "")));
  if (title && first > title.index) md = md.slice(0, title.index) + (top.length > 700 ? top : "") + md.slice(first);
  return md.length < 800 ? undefined : { title: title?.[1]?.trim(), author: cleanAuthor(names?.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")), published: cleanDate(/\b\d{4}-\d{2}-\d{2}\b/.exec(top)?.[0]), markdown: `${md.trim()}\n` };
}
