import { createElement, type ReactNode } from "react";

// A long book often has hundreds of slices with just paragraphs and ATX headings. Avoid the
// Markdown syntax tree only for this narrow grammar. Preserve its inter-block newlines for
// selection and anchoring. Anything ambiguous goes through the usual parser, never raw HTML.
export function prose(md: string): ReactNode[] | null {
  if (/[\u0000\r\t&<>@*_~`$\[\]\\|]|www\.|:\/\//i.test(md)) return null;
  const out: ReactNode[] = [];
  let end = md.length;
  while (end && md[end - 1] === "\n") end--;
  for (const line of md.slice(0, end).split("\n\n")) {
    if (!line || line.includes("\n") || /^\s|\s$|^[-+>]|^\d+[.)](?: |$)/.test(line)) return null;
    const heading = line.startsWith("#") ? /^(#{1,6}) (\S.*)$/.exec(line) : null;
    if (line.includes("#") && (!heading || heading[2]!.includes("#"))) return null;
    if (out.length) out.push("\n");
    out.push(createElement(heading ? "h" + heading[1]!.length : "p", { key: out.length }, heading?.[2] ?? line));
  }
  return out;
}
