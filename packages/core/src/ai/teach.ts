import { z } from "zod";
import { feedView, listFeeds, readTeach, saveTeach, type FeedPost } from "../feeds.ts";
import type { Library } from "../library.ts";
import { loadSkills } from "../skills.ts";
import { runAgent } from "./adapter.ts";

// One line per Feed post on what it would teach him (D-new-feed-teach-line), shown when he hovers the post. Written
// for every unread post that has none in one AI call, in the background after a refresh on the Mac, never per hover.
// Kept in `.index/feed-teach.json`: disposable, and gone with the post.

/** At most this many posts in one call; the rest wait for the next refresh (a first import can bring hundreds). */
const MAX_POSTS = 80;
/** A hint is 280px wide: about two lines. The prompt asks for 90 characters; a line past this is left out. */
const LINE_MAX = 120;
/** A run marked started this long ago is taken for dead, so one that crashed never blocks the next for good. */
const RUN_MS = 10 * 60_000;

// No length limit here: one long line must not refuse (and pay again for) the whole batch. It is left out below.
export const TeachOutput = z.strictObject({
  lines: z.array(z.strictObject({ n: z.number().int().min(1), line: z.string().nullable() })),
});

/** The unread posts in the Feed that have not been asked about, newest first, with the feed's own summary of each. */
export function teachPending(lib: Library): FeedPost[] {
  const have = readTeach(lib).lines;
  return feedView(lib, new Date(), true).posts.filter((p) => !p.read && !(p.url in have)).slice(0, MAX_POSTS);
}

/** Whether a run is in flight: marked started, and not so long ago that it must have died. */
export function teachRunning(lib: Library, now = Date.now()): boolean {
  const started = readTeach(lib).started;
  return !!started && now - Date.parse(started) < RUN_MS;
}

/** Whether a run should start: there are posts to ask about and no run is in flight. */
export const teachDue = (lib: Library, now = Date.now()): boolean => !teachRunning(lib, now) && teachPending(lib).length > 0;

/** Takes the next run, if one should start: the check and the mark in one locked step, so two refreshes close
 *  together start one run. `run` is the mark this call set (pass it to `writeTeachLines`); `busy` when another
 *  run holds it; neither when nothing is waiting to be asked about. */
export async function claimTeach(lib: Library, now = Date.now()): Promise<{ run?: string; busy?: true }> {
  let got: { run?: string; busy?: true } = {};
  await saveTeach(lib, (c) => {
    if (c.started && now - Date.parse(c.started) < RUN_MS) return (got = { busy: true }), c;
    if (!teachPending(lib).length) return c;
    got = { run: new Date(now).toISOString() };
    return { ...c, started: got.run };
  });
  return got;
}

/** Asks once about every pending post and keeps each line with who wrote it. A post with nothing true to say, or
 *  whose line came back too long for a hint, is kept with an empty line, so it is not asked about again. With
 *  `run` it is the run that claimed that mark; without, it claims its own. While another run holds the mark it
 *  asks nothing (`busy`), and it clears only the mark that is its own. Throws when the AI can't be reached or
 *  answers badly twice: nothing is kept, and the Feed shows no line. */
export async function writeTeachLines(lib: Library, opts: { run?: string } = {}): Promise<{ written: number; asked: number; busy?: true }> {
  const run = opts.run ?? (await claimTeach(lib)).run;
  if (!run || readTeach(lib).started !== run) {
    if (readTeach(lib).started) return { written: 0, asked: 0, busy: true };
    await saveTeach(lib, (c) => ({ ...c, lines: live(lib, c.lines) }));
    return { written: 0, asked: 0 };
  }
  try {
    const posts = teachPending(lib);
    if (!posts.length) return { written: 0, asked: 0 };
    const skills = loadSkills(lib).skills;
    const name = new Map(skills.map((s) => [s.id, s.name]));
    const filed = new Map(listFeeds(lib).map((f) => [f.url, f.skills.flatMap((id) => name.get(id) ?? [])]));
    const { data, ai } = await runAgent(lib, {
      prompt: "teach-line",
      cwd: lib.root,
      schema: TeachOutput,
      input: {
        skills: skills.filter((s) => !s.archived).map((s) => ({ name: s.name, goal: s.goal ?? null })),
        posts: posts.map((p, i) => ({ n: i + 1, title: p.title, feed: p.feed_title, skills: filed.get(p.feed) ?? [], ...(p.summary ? { summary: p.summary } : {}) })),
      },
      check: (d) => {
        const stray = d.lines.find((l) => l.n > posts.length);
        return stray ? `lines: n ${stray.n} is no post; they are numbered 1 to ${posts.length}` : null;
      },
    });
    const at = new Date().toISOString();
    const said = new Map(data.lines.map((l) => {
      const line = l.line?.replace(/\s+/g, " ").trim() ?? "";
      return [l.n, line.length > LINE_MAX ? "" : line];
    }));
    await saveTeach(lib, (c) => ({ ...c, lines: { ...c.lines, ...Object.fromEntries(posts.map((p, i) => [p.url, { line: said.get(i + 1) ?? "", ai, at }])) } }));
    return { written: posts.filter((_, i) => said.get(i + 1)).length, asked: posts.length };
  } finally {
    // The run is over either way: its own mark goes (never one a later run set after this one was taken for
    // dead), and lines of posts that have left the Feed go with them.
    await saveTeach(lib, ({ started, ...c }) => ({ ...(started && started !== run ? { started } : {}), lines: live(lib, c.lines) }));
  }
}

/** The lines of posts still in the Feed. */
function live<T>(lib: Library, lines: Record<string, T>): Record<string, T> {
  const urls = new Set(feedView(lib).posts.map((p) => p.url));
  return Object.fromEntries(Object.entries(lines).filter(([url]) => urls.has(url)));
}
