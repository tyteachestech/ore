#!/usr/bin/env bun
// `bun run claims`: the findings rows each open PR adds or changes, so nobody hunts a bug another thread is already on
// (three threads hunted F2266 in the same days). `bun run claims F2266 picture` shows only the rows that say one of
// those words. A row is claimed by pushing it: the draft PR that adds or edits it is the claim.
import { FINDINGS } from "./ids";
import { run, type Run } from "./ship";

const REPO = "repos/{owner}/{repo}";

/** Each open PR that adds or changes a matching row: its number and title, then those rows. */
export function claims(sh: Run, words: string[] = []): string {
  // Every page, asked for one by one: a PR's findings file can sit past the first 100, and `gh api --paginate` can stop early.
  const all = (path: string, q: string) => {
    const lines: string[] = [];
    for (let page = 1; ; page++) {
      const r = sh(["gh", "api", `${REPO}/${path}per_page=100&page=${page}`, "-q", `length, (.[] | ${q})`]);
      if (r.code !== 0) throw new Error(`Couldn't read the open PRs:\n${r.out}`);
      const [count, ...rest] = r.out.split("\n");
      lines.push(...rest.filter(Boolean));
      if (Number(count) < 100) return lines;
    }
  };
  const wanted = words.map((w) => w.toLowerCase());
  return all("pulls?state=open&", '"\\(.number) \\(.title)"').flatMap((pr) => {
    // GitHub leaves the patch out of a very large diff: said, not passed over.
    const patch = all(`pulls/${pr.split(" ")[0]}/files?`, `select(.filename == "${FINDINGS}") | .patch // "TOO LARGE"`);
    if (patch[0] === "TOO LARGE") return [`#${pr}\n  changes the table, too much to show: read its diff`];
    const rows = patch.flatMap((line) => {
      const row = /^\+\| (F\S+) \| [^|]*\| (.*)/.exec(line);
      return row && (!wanted.length || wanted.some((w) => line.toLowerCase().includes(w))) ? [`  ${row[1]} ${row[2]!.slice(0, 160)}`] : [];
    });
    return rows.length ? [`#${pr}\n${rows.join("\n")}`] : [];
  }).join("\n");
}

if (import.meta.main) console.log(claims(run, process.argv.slice(2)) || "No open PR touches a matching row.");
