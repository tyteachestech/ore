// On its own, so importing a Markdown file does not load the web importer.
/** Inline math as `$$…$$`, which the reader renders, so a plain `$` (prices) never reads as math.
 *  A span is math as Pandoc reads it: no space inside either `$`, no digit after the closing one
 *  ("$5 and $10" stays). Code is left alone, fenced or inline. */
export function inlineMath(md: string): string {
  let fence = false;
  return md
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence;
      if (fence || !line.includes("$")) return line;
      // Inline code keeps its dollars too (a shell path in backticks): only the text between code spans is read.
      return line
        .split(/(`+[^`]*`+)/)
        .map((part, i) => (i % 2 ? part : part.replace(/(^|[^$\\])\$(?!\$)(\S(?:[^$\n]*?\S)?)\$(?![$\d])/g, (_, pre, tex) => `${pre}$$${tex}$$`)))
        .join("");
    })
    .join("\n");
}
