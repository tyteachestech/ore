// Prints the reviewer prompt for one axis, built from the guide so every family reads the same words.
//   bun .claude/skills/quality-review/prompt.ts <L|G|X|V> [guide path] > prompt-L.md
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AXES = { L: "L. Learning science", G: "G. Motivation and rewards", X: "X. Satisfying UX", V: "V. Beautiful, modern UI" } as const;
const axis = process.argv[2] as keyof typeof AXES;
if (!(axis in AXES)) { console.error("usage: prompt.ts <L|G|X|V> [guide]"); process.exit(1); }
const guide = readFileSync(process.argv[3] ?? join(import.meta.dir, "../../../docs/guides/quality-rubric.md"), "utf8");
const cut = (from: string, to: string) => { const a = guide.indexOf(from); return guide.slice(a, guide.indexOf(to, a + from.length)); };
const name = AXES[axis];

console.log(`You grade one screen of Ore, a learning app, on one axis: ${name.slice(3)}.
You are one of several independent graders. Work only from the packet folder you are given: screen-NN.png screenshots, steps.txt (what was done to reach each screenshot, and what happened) and job.txt (one line: the screen's job).

1. Look at every picture first, in order, and list what you see on each, before you read job.txt or the checks.
2. Then read job.txt and the checks below. Each check has anchors for 2 (meets), 1 (partly) and 0 (fails) and a Proof column. Do NOT grade U or T checks; leave them out.
3. Grade each other check 0, 1 or 2, "na" if it does not apply to this screen, or "cant" if this packet cannot show it (a flow nobody performed). Judge only what the files show; give no credit for what you cannot see.
4. Every grade (0, 1, 2 or na) needs a receipt: the file, and where in it, a quote of its words, or the step in steps.txt. A grade without one is thrown away.
5. Answer with JSON only:
{"family": "<opus|astra|neon>", "run": 1, "axis": "${axis}", "see": ["screen-01: ..."], "verdicts": [{"check": "${axis}1", "level": 1, "receipt": {"file": "screen-01.png", "where": "...", "quote": "..."}, "why": "one sentence"}]}

${cut("### Kinds of evidence", "\n## ")}
${cut(`## ${name}`, "\n## ")}`);
