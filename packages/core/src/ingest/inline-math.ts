// On its own, so importing a Markdown file does not load the web importer.
/** Whether what stands between two dollars is a sum, then words, with no mark of TeX: two prices ("$10 for milk. The
 *  tag says US$"), not a formula. */
export const priced = (tex: string): boolean => /^\d[\d.,]*(?:\s+\p{L}{2,}){2}/u.test(tex) && !/[\\^_={]/.test(tex);

/** Inline math as `$$…$$`, which the reader renders, so a plain `$` (prices) never reads as math.
 *  A span is math as Pandoc reads it: no space inside either `$`, no digit after the closing one
 *  ("$5 and $10" stays), and not `priced`. Code is left alone, fenced or inline. */
export function inlineMath(md: string): string {
  let fence = false;
  return md
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence;
      if (fence || !line.includes("$")) return line;
      // One alone on its line is shown on its own, which the reader reads by marks on lines of their own.
      const own = /^(\s{0,3})\$\$([^$]+)\$\$\s*$/.exec(line);
      if (own) return ["$$", own[2]!.trim(), "$$"].map((l) => own[1] + l).join("\n");
      // Inline code keeps its dollars too (a shell path in backticks), and so does a web address (Substack's pictures):
      // only the text between them is read.
      return line
        .split(/(`+[^`]*`+|\]\(https?:[^)\s]*\))/)
        .map((part, i) => (i % 2 ? part : part.replace(/(^|[^$\\])\$(?!\$)(\S(?:[^$\n]*?\S)?)\$(?![$\d])/g, (all, pre, tex) => (priced(tex) ? all : `${pre}$$${tex}$$`))))
        .join("");
    })
    .join("\n");
}
