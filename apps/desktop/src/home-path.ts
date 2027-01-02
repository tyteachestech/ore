import { localDay } from "../../../packages/core/src/ids";
import { planOf } from "./Forge";
import type { Item, Question, Skill, Try } from "./ore";
import { archivedOnly } from "./Skills";
import { kept, load, save } from "./util";

// Today's path on Home: after the review, one thing to read, one question to settle and one plan to use. They are
// chosen once a day and kept, so a step he has done stands closed until tomorrow and nothing takes its place. Only the
// reading follows him: what he reads on in instead of it becomes the day's reading.

/** `over`: the reading he read his day's worth of, so going back up in it opens nothing again. `from`: where each source he had begun stood when the day's path was chosen, so what he reads today counts whichever
 *  source it is in. `at`: when the reading was chosen. */
type Kept = { day: string; read?: string; from?: Record<string, number>; over?: string; at?: string; ask?: string; plan?: string; /** The steps he set aside until tomorrow, each by its id. */ not?: string[] };
export type Path = {
  read?: { item: Item; done: boolean };
  /** `fed`: today's reading may answer it. */
  ask?: { q: Question; skill: Skill; done: boolean; fed: boolean };
  plan?: { t: Try; skill: Skill; done: boolean };
};

const KEY = "ore.path";
export function loadPath(day: string): Kept {
  try {
    const v = JSON.parse(load(KEY) ?? "null") as Kept | null;
    return v?.day === day ? v : { day };
  } catch {
    return { day };
  }
}
export const savePath = (kept: Kept) => {
  const next = JSON.stringify(kept);
  if (load(KEY) !== next) save(KEY, next);
};

/** Today without this step: another takes its place, and it waits for tomorrow. */
export const notToday = (kept: Kept, id: string): Kept => {
  const { read, at, over, ask, plan, ...rest } = kept;
  return {
    ...rest,
    ...(read && read !== id ? { read, ...(at ? { at } : {}), ...(over ? { over } : {}) } : {}),
    ...(ask && ask !== id ? { ask } : {}),
    ...(plan && plan !== id ? { plan } : {}),
    not: [...(kept.not ?? []), id],
  };
};

const WEIGHT: Record<string, number> = { P1: 3, P2: 1.5, P3: 0 };
const WEEK = 7 * 86_400_000;
const skillOf = (q: Question, items: Item[], skills: Skill[]) =>
  (items.find((i) => i.id === q.item)?.skills ?? [])
    .flatMap((id) => skills.filter((s) => s.id === id && !s.archived))
    .sort((a, b) => (a.priority ?? "P2").localeCompare(b.priority ?? "P2"))[0];

/** The open question most worth his time: how much its skill matters to him, how near it is to an answer, what could
 *  answer it, and how long it has waited. Time counts for at most two, so an old stray never outranks a live one.
 *  The weights are a guess. */
export function questionToSettle(questions: Question[], items: Item[], skills: Skill[], now = Date.now()): { q: Question; skill: Skill } | undefined {
  const sources = new Map(items.map((i) => [i.id, i]));
  return questions
    .filter((q) => q.status !== "done" && sources.has(q.item))
    .flatMap((q) => {
      const skill = skillOf(q, [sources.get(q.item)!], skills);
      if (!skill) return [];
      const waited = Math.min(2, Math.max(0, now - Date.parse(q.ts)) / WEEK / 2);
      return [{ q, skill, worth: WEIGHT[skill.priority ?? "P2"]! + 1.5 * Math.min(2, q.answers.length) + Math.min(2, q.matches.length) + waited }];
    })
    .sort((a, b) => b.worth - a.worth || a.q.ts.localeCompare(b.q.ts))[0];
}

const skillFor = (t: Try, items: Item[], skills: Skill[]) => {
  const under = items.find((i) => i.id === t.item)?.skills ?? [];
  return skills.find((s) => s.id === t.activeSkill && !s.archived) ?? skills.find((s) => under.includes(s.id) && !s.archived);
};
/** The plan he touched last, in a skill he still has. */
export const tryInPlay = (tries: Try[], skills: Skill[]) =>
  [...tries].sort((a, b) => b.ts.localeCompare(a.ts)).find((t) => t.active && t.status === "open" && planOf(t) && skills.some((s) => s.id === t.activeSkill && !s.archived));

/** A long book never ends in a day: this much of it read today closes the step. A guess. */
export const SITTING_MIN = 10;
/** Minutes a source takes whole: read at 230 words a minute, a video or a talk heard at about 150, the pace its
 *  transcript was spoken at. */
export const lengthOf = (item: Pick<Item, "words" | "type" | "video">) => (item.words ?? 0) / (item.type === "youtube" || item.video ? 150 : 230);
/** From where a source counts as nearly read: a few minutes end it, so it goes first. */
const NEARLY = 0.7;

/** The words of an exercise Home opens on: a long case is cut off there before it asks anything, so only what it asks
 *  shows. Whole when it is short, or when a cut could split a formula or code. */
export function asking(question: string): string {
  if (question.length <= 150 || /[$`]/.test(question)) return question;
  const said = [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(question.trim())].map((s) => s.segment.trim()).filter(Boolean);
  const asks = (s?: string) => /\?["”’')]*$/.test(s ?? "");
  let at = said.findLastIndex(asks);
  while (asks(said[at - 1])) at--; // "Is that a mistake? Why?" is asked together
  return at < 0 ? question : said.slice(at).join(" ");
}

/** From where a source stands at its end, and only Finish is left. */
export const AT_END = 0.98;
/** The same for one source: where its references begin, when a list of them ends it (F2555). */
export const endOf = (item: Pick<Item, "ends">) => Math.min(AT_END, item.ends ?? 1);

/** On the iPhone a finish whose quiz waits for the Mac leaves the source unfinished, with nothing more to do in it there
 *  (D78.3): when he left it so, by source. */
const forMac = kept<string>("ore.quiz-on-mac", 90 * 86_400_000);
export const leftForMac = (id: string) => void forMac.set(id, new Date().toISOString());
export const leftAt = (id: string) => forMac.get(id) ?? "";

/** Today's steps, and what to keep of the choice. `reading`: what he is reading, newest first. `ready`: his questions
 *  and plans are read; until then only what was already chosen shows, so nothing swaps under him. `movedAt`: when he
 *  last read on in a source, as an ISO time. `leftAt`: when he last left one for the Mac's quiz. */
export function todaysPath({ items, reading, skills, questions, tries, kept, readTo, movedAt, leftAt = () => "", ready, now = Date.now() }: {
  items: Item[]; reading: Item[]; skills: Skill[]; questions: Question[]; tries: Try[]; kept: Kept; readTo: (id: string) => number; movedAt: (id: string) => string; leftAt?: (id: string) => string; ready: boolean; now?: number;
}): { path: Path; kept: Kept } {
  const today = (ts?: string) => !!ts && localDay(ts) === kept.day;
  // What he did on another day, heard of only now from his other device, is no step of today's.
  const before = (ts?: string) => !!ts && !today(ts);
  const not = new Set(kept.not);
  const next: Kept = { day: kept.day, ...(kept.not?.length ? { not: kept.not } : {}) };
  const path: Path = {};

  const pieceToday = (q: Question) => q.answers.some((a) => today(a.ts));
  const settled = (q: Question) => q.status === "done" || pieceToday(q);
  const was = questions.find((q) => q.id === kept.ask && !(q.status === "done" && before(q.ts) && !pieceToday(q)));
  const wasSkill = was && skillOf(was, items, skills);
  const ask = was && wasSkill ? { q: was, skill: wasSkill } : ready ? questionToSettle(questions.filter((q) => !settled(q) && !not.has(q.id)), items, skills, now) : undefined;

  const may = (i: Item) => !!ask && ask.q.matches.some((m) => m.item === i.id) && !ask.q.answers.some((a) => a.item === i.id);
  // Left for the Mac's quiz, and not read on in since.
  const left = (i: Item) => (i.status !== "done" && leftAt(i.id) >= movedAt(i.id) ? leftAt(i.id) : "");
  const over = (i: Item) => (i.status === "done" ? before(i.finished_at) : before(left(i)));
  const waits = (i: Item) => i.status !== "done" && !i.archived_at && !left(i) && !not.has(i.id);
  const open = reading.filter(waits);
  // A place he moved to on another day, heard of only now from his other device, is where he began today.
  const from = Object.fromEntries(items.filter((i) => i.status !== "done" && !i.archived_at && (readTo(i.id) > 0 || i.id in (kept.from ?? {})))
    .flatMap((i) => (!kept.from || before(movedAt(i.id)) ? [[i.id, readTo(i.id)]] : i.id in kept.from ? [[i.id, kept.from[i.id]!]] : [])));
  // He has read his day's share of it, whatever becomes of it after.
  const earned = (i: Item) => {
    const at = readTo(i.id), start = from[i.id] ?? 0;
    return kept.over === i.id || (at - start) * lengthOf(i) >= SITTING_MIN || (at >= endOf(i) && start < endOf(i));
  };
  const read = (i: Item) => i.status === "done" || today(left(i)) || earned(i);
  const chosen = items.find((i) => i.id === kept.read && !i.archived_at && !over(i));
  // When he finished it, or left it for the Mac's quiz.
  const ended = (i: Item) => (i.status === "done" ? i.finished_at : left(i)) ?? "";
  // Since the last choice: what he had finished before it gives way to what he chose then.
  const finished = items.filter((i) => !i.archived_at && today(ended(i)) && ended(i) > (kept.at ?? "")).sort((a, b) => ended(b).localeCompare(ended(a)))[0];
  // Opened only to check something is not read on in, and a reading he has done stays. One he read to its end counts too.
  const instead = chosen && !read(chosen)
    ? finished ?? items.filter((i) => !i.archived_at && !i.preview && !over(i) && !not.has(i.id) && movedAt(i.id) > (kept.at ?? "")).sort((a, b) => movedAt(b.id).localeCompare(movedAt(a.id)))[0] : undefined;
  const begun = (i: Item) => i.status === "reading" || readTo(i.id) > 0;
  const item = instead ?? chosen
    ?? (ready ? finished ?? open.find(may) ?? items.find((i) => waits(i) && may(i) && !archivedOnly(i.skills, skills)) ?? open.find((i) => i.status === "reading" && readTo(i.id) >= NEARLY) ?? open.find(begun) ?? open[0] : undefined);
  if (item) {
    const same = item.id === kept.read;
    path.read = { item, done: read(item) };
    if (item.status !== "done" && earned(item)) next.over = item.id;
    Object.assign(next, { read: item.id, from, at: same ? kept.at : new Date(now).toISOString() });
  }
  if (ask) {
    path.ask = { ...ask, done: settled(ask.q), fed: !!item && may(item) };
    next.ask = ask.q.id;
  }

  const usedToday = (t: Try) => t.uses?.findLast((u) => today(u.ts));
  const used = (t: Try) => t.status === "done" || !!usedToday(t);
  const plan = tries.find((t) => t.id === kept.plan && !(t.status === "done" && before(t.done_at))) ?? (ready ? tryInPlay(tries.filter((t) => !used(t) && !not.has(t.id)), skills) : undefined);
  const skill = plan && skillFor(plan, items, skills);
  if (plan && skill) {
    // A use can leave him with another plan, which is tomorrow's: the closed step says the one he used.
    const use = plan.status === "open" ? usedToday(plan) : undefined;
    path.plan = { t: use?.plan ? { ...plan, note: use.plan, when: use.when } : plan, skill, done: used(plan) };
    next.plan = plan.id;
  }
  return { path, kept: next };
}
