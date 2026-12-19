// A note's prose and its headings, with no imports: the app reads them too (the skill page's Contents).

// The note's lines, with those inside fenced code blocks emptied: a `# comment` or a link
// written there is code, not a heading or a link (the editor shows it as text).
export function proseLines(text: string): string[] {
  let fence: string | null = null;
  return text.split("\n").map((line) => {
    const f = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (f && f[1]![0] === fence[0] && f[1]!.length >= fence.length && !line.slice(f[0].length).trim()) fence = null;
      return "";
    }
    if (f && !(f[1]![0] === "`" && line.slice(f[0].length).includes("`"))) {
      fence = f[1]!;
      return "";
    }
    return line;
  });
}

/** The part headings among a note's prose lines (levels 1 to 3, closing #s off), with their line numbers. */
export function partHeads(prose: string[]): { i: number; depth: number; heading: string }[] {
  return prose.flatMap((l, i) => {
    const m = l.match(/^(#{1,3}) +(.*\S)/);
    return m ? [{ i, depth: m[1]!.length, heading: m[2]!.replace(/\s+#+\s*$/, "") }] : [];
  });
}
