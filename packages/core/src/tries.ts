import { hasMark, markStatus, markText, plannedText, markView, PICK_CHANGED, PLAN_CHANGED, USE_CHANGED, withMarkText } from "./marks.ts";
import { findAnnotation, readAnnotations, reviseAnnotation, type Annotation, type AnnotationPatch } from "./annotations.ts";
import { addSnippet } from "./ingest/index.ts";
import { listItems, type Item } from "./items.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { isUlid, nowIso, ulid } from "./ids.ts";
import { loadSkills } from "./skills.ts";

// D127: techniques he plans to try on his own work (Apply-intent highlights). His plan is the note;
// checking one off records how it went (`reflection`), and enrich then drafts one Explain card from it.
// D148: "Next time I'll…" closes the round into `uses` and opens the try again with that line as its plan.
// D322: one try per skill is the one he is trying now (the one he picked last, else the oldest open);
// the rest wait. A plan is "When… I'll…", with what might get in the way. Done means it is his.

export interface TryView extends Annotation {
  item_title: string;
  /** The heading its passage sits under in the source, when there is one. */
  section?: string;
  /** The note he wrote on the passage itself: here `note` is the plan. */
  passage_note?: string;
  /** With a skill: the one try of that skill he is trying now. */
  active?: boolean;
  /** Trying now: the visible skill where this try is active, even for a plan without a source. */
  activeSkill?: string;
}

/** The heading above `at` in a source's Markdown; a `#` line inside a fenced code block is a comment, not a heading. */
function sectionAt(body: string, at: number): string | undefined {
  let found: string | undefined;
  let fence: string | null = null;
  let pos = 0;
  for (const line of body.split("\n")) {
    if (pos > at) break;
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (f && (!fence || f.startsWith(fence))) fence = fence ? null : f;
    else if (!fence) found = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)?.[1] ?? found;
    pos += line.length + 1;
  }
  return found;
}

/** Times he has used a try's idea: the rounds he closed, and the last one once it is his. */
export const useCount = (a: Annotation): number => (a.uses?.length ?? 0) + (markStatus(a, "apply") === "done" ? 1 : 0);

/** The same source context for a listed try and a just-saved one. */
export function tryView(item: Item, annotation: Annotation): TryView {
  const own = markText(annotation, "keep");
  return { ...markView(annotation, "apply"), item_title: item.meta.title, ...(own && { passage_note: own }), ...(annotation.point ? {} : { section: sectionAt(item.body, annotation.start) }) };
}

export function triesIn(item: Item, marks = readAnnotations(item)): TryView[] {
  return marks.filter((a) => hasMark(a, "apply")).map((a) => tryView(item, a));
}

type TrySource = { meta: Item["meta"]; tries: TryView[] };

/** Tries filed under `skill` (the skills of the source they were highlighted in): to try first, then
 *  tried; newest first in each. With a skill, one open try is `active`. */
export function listTries(lib: Library, opts: { skill?: string } = {}, catalog?: TrySource[]): TryView[] {
  return activeTry(collectTries(lib, catalog, opts.skill).map((t) => t.tried), opts.skill);
}

function collectTries(lib: Library, catalog?: TrySource[], skill?: string): { tried: TryView; skills: string[] }[] {
  const items = catalog ?? listItems(lib);
  return items
    .filter((i) => !skill || i.meta.skills.includes(skill))
    .flatMap((i) => ("tries" in i ? i.tries : triesIn(i)).map((tried) => ({ skills: i.meta.skills, tried })))
    .sort(({ tried: a }, { tried: b }) => (a.status === b.status ? b.id.localeCompare(a.id) : a.status === "open" ? -1 : 1));
}

function activeTry(all: TryView[], withSkill?: string): TryView[] {
  if (!withSkill) return all;
  const open = all.filter((t) => t.status === "open");
  // The one he picked last; before any pick, the first he marked (ids sort by time).
  const active = open.filter((t) => t.picked).sort((a, b) => b.picked!.localeCompare(a.picked!))[0] ?? open.at(-1);
  return all.map((t) => (t.id === active?.id ? { ...t, active: true, activeSkill: withSkill } : t));
}

/** The one try he is trying now in each skill (D322), each once however many skills its source is filed under. */
export function tryingNow(lib: Library, catalog?: TrySource[], pick?: string[]): TryView[] {
  // Filter before deduplicating. A plan active in two skills still belongs to
  // the one he picked. Home prefers a visible route for a shared plan.
  const skills = pick ?? loadSkills(lib).skills.slice().sort((a, b) => Number(!!a.archived) - Number(!!b.archived)).map(s => s.id);
  if (!skills.length) return [];
  const tries = collectTries(lib, catalog);
  const seen = new Set<string>();
  return skills.flatMap((id) => activeTry(tries.filter((t) => t.skills.includes(id)).map((t) => t.tried), id)
    .filter((t) => t.active && !seen.has(t.id) && !!seen.add(t.id)));
}

/** Every "how it went" he wrote on a try, earlier rounds first: what enrich drafts the card from. */
export const reflections = (a: Annotation): string[] => [...(a.uses ?? []).map((u) => u.reflection), a.reflection].filter((r): r is string => !!r);

export interface PlanInput {
  /** The lines being edited, including empty ones, and optionally the state in which he edited them. */
  ifFields?: Pick<PlanInput, "plan" | "when" | "obstacle"> & { status?: "open" | "done" };
  /** "I'll…": what he will do. Empty clears it, except on a try he typed, which is its plan. */
  plan?: string;
  /** "When…": the moment that cues it. Empty clears it. */
  when?: string;
  /** "If… then I'll…": what might get in the way. Empty clears it. */
  obstacle?: string;
  /** Makes it the one he is trying now (an open try only). */
  pick?: boolean;
  /** Restore this try's previous pick only while our own pick still stands. */
  undoPick?: string;
}

/** Writes a try's plan, or picks it as the one he is trying now (D322). */
export async function planTry(lib: Library, ref: string, input: PlanInput): Promise<{ tried: Annotation; item: Item; undoPick?: string }> {
  return withLock(paths.lock(lib), () => {
    const { item, annotation } = findAnnotation(lib, ref);
    if (annotation.status === "deleted" || !hasMark(annotation, "apply")) throw new Error(`${annotation.id} is a ${annotation.intent} highlight, not a try`);
    const before = input.ifFields;
    if (before !== undefined) {
      const lines = (["plan", "when", "obstacle"] as const).filter(k => input[k] !== undefined);
      if (!before || typeof before !== "object" || input.pick || input.undoPick !== undefined ||
        !lines.length || Object.keys(before).filter(k => k !== "status").length !== lines.length || lines.some(k => typeof before[k] !== "string"))
        throw new Error("--if-fields needs the previous text of exactly the plan lines being edited.");
      // Finishing on another device can leave the same words attached to a reflection.
      if (before.status !== undefined && before.status !== markStatus(annotation, "apply")) throw new Error(PLAN_CHANGED);
      const saved = { plan: markText(annotation, "apply"), when: annotation.when ?? "", obstacle: annotation.obstacle ?? "" };
      if (lines.some(k => saved[k] !== before[k])) throw new Error(PLAN_CHANGED);
    }
    if (input.pick && markStatus(annotation, "apply") !== "open") throw new Error("this one is already yours; put it back to try it again");
    if (input.undoPick !== undefined) {
      const [picked, prior, ...extra] = input.undoPick.split("/");
      if (!picked || !isUlid(picked) || prior === undefined || (prior && !isUlid(prior)) || extra.length)
        throw new Error("invalid Undo value for this pick");
      if (input.pick || input.plan !== undefined || input.when !== undefined || input.obstacle !== undefined)
        throw new Error("--undo-pick goes alone");
      if (picked !== annotation.picked) throw new Error(PICK_CHANGED);
      return { tried: reviseAnnotation(item, annotation, { picked: prior || undefined }), item };
    }
    const text = (v: string) => v.trim() || undefined;
    if (annotation.point && input.plan !== undefined && !input.plan.trim()) throw new Error("a try needs what you'll do");
    const patch = {
      ...(input.plan !== undefined ? { note: text(input.plan) } : {}),
      ...(input.when !== undefined ? { when: text(input.when) } : {}),
      ...(input.obstacle !== undefined ? { obstacle: text(input.obstacle) } : {}),
      ...(input.pick ? { picked: ulid() } : {}),
    };
    const tried = Object.keys(patch).length ? reviseAnnotation(item, annotation, patch, annotation.marks ? "apply" : undefined) : annotation;
    // The visible list may be incomplete. Capture the exact previous value under the write lock.
    return { tried, item, ...(patch.picked && { undoPick: `${patch.picked}/${annotation.picked ?? ""}` }) };
  });
}

/** A try he typed in a skill's Forge, with no passage behind it: its own snippet, kept out of the source lists. */
export async function addTry(lib: Library, input: { skill: string; plan: string; when?: string }): Promise<{ tried: Annotation; item: Item }> {
  const plan = input.plan.trim();
  if (!plan) throw new Error("a try needs what you'll do");
  const { item, annotation } = await addSnippet(lib, { text: plan, intent: "apply", note: plan, skills: [input.skill], point: true, when: input.when });
  return { tried: annotation, item };
}

export interface TriedInput {
  /** How it went, in his words. Empty or missing: checked off with no reflection, so no card. */
  reflection?: string;
  /** "Next time I'll…": the round closes into `uses` and the try is open again with this as its plan. */
  next?: string;
  /** With `next`: the plan he saw as he wrote it. Refused when it was changed elsewhere since. */
  ifPlan?: string;
  /** He used it and keeps going: the round closes into `uses` and the try stays open with the same plan. */
  again?: boolean;
  /** That use's `ts`: changes the use he saved last instead of adding one, and refuses once another is last: `reflection` its words ("" takes them off), `next` the plan
   *  from here on. With `mine`, that use makes the try his, under the plan he follows now. */
  last?: string;
  /** When a use saved again (Redo) was first saved: it is the same use. */
  at?: string;
  mine?: boolean;
  /** One step back (Undo): a tried try goes back to "to try" and its reflection goes too; a try
   *  re-planned with `next` gets its last round back as it was. Redo sends the step again.
   *  With `last`, that one use comes off whole, given as it was saved (`reflection`, `next`, `mine`): uses and plans
   *  written since stay, and a use changed since is refused. */
  undo?: boolean;
}

/** Checks a try off with how it went, plans the next round, or steps back (D127, D148). */
export async function markTried(lib: Library, ref: string, input: TriedInput): Promise<{ tried: Annotation; item: Item; card: boolean }> {
  return withLock(paths.lock(lib), () => {
    const { item, annotation } = findAnnotation(lib, ref);
    if (annotation.status === "deleted" || !hasMark(annotation, "apply")) throw new Error(`${annotation.id} is a ${annotation.intent} highlight, not a try`);
    const save = (patch: AnnotationPatch) => reviseAnnotation(item, annotation, patch, annotation.marks ? "apply" : undefined);
    const status = markStatus(annotation, "apply");
    const plan = markText(annotation, "apply") || undefined;
    // A round keeps the plan as it stood, his note on the passage when that was it; the try's own plan stays his to write.
    const planned = plannedText(annotation) || undefined;
    const reflection = input.reflection?.trim() || undefined;
    const next = input.next?.trim() || undefined;
    if (input.undo && input.last !== undefined) {
      const mine = status === "done" && annotation.done_at === input.last;
      const uses = annotation.uses ?? [], use = uses.find((u) => u.ts === input.last), held = mine ? annotation : use;
      if (!held || mine !== !!input.mine || held.reflection !== reflection) throw new Error(USE_CHANGED);
      if (mine) return { tried: save({ status: "open", reflection: undefined, line: undefined, done_at: undefined, used_under: undefined }), item, card: false };
      if (!use) throw new Error(USE_CHANGED);
      const was = use.plan;
      // His plan goes back only while it is still the one this use gave it. His note on the passage was the plan unless he wrote one.
      const back = next && status === "open" && plan === next && uses.at(-1) === use ? { note: was === plannedText(withMarkText(annotation, "apply", "")) ? undefined : was } : {};
      return { tried: save({ uses: uses.filter((u) => u !== use), ...back }), item, card: false };
    }
    if (input.undo) {
      const last = status === "open" && !annotation.reflection ? annotation.uses?.at(-1) : undefined;
      // His note on the passage was the plan, unless he had written one, which a try he keeps going with still holds.
      const tried = last
        ? save({ status: "done", note: plan !== last.plan && last.plan === plannedText(withMarkText(annotation, "apply", "")) ? undefined : last.plan, reflection: last.reflection, line: last.line, done_at: last.ts, used_under: undefined, uses: annotation.uses!.slice(0, -1) })
        : save({ status: "open", reflection: undefined, line: undefined, done_at: undefined, used_under: undefined });
      return { tried, item, card: false };
    }
    if (input.next !== undefined && input.ifPlan !== undefined && input.ifPlan !== (plan ?? "")) throw new Error(PLAN_CHANGED);
    if (input.last !== undefined) {
      const last = status === "open" ? annotation.uses?.at(-1) : undefined;
      if (!last || last.ts !== input.last) throw new Error("This try has no saved use to change. Reopen it to see the latest changes.");
      const use = input.reflection === undefined || reflection === last.reflection ? last : { ...last, reflection, line: undefined };
      const uses = annotation.uses!.slice(0, -1), note = input.next === undefined ? plan : next;
      const tried = input.mine
        ? save({ status: "done", note, done_at: use.ts, reflection: use.reflection, line: use.line, uses, used_under: use.plan === planned && use.when === annotation.when ? undefined : { plan: use.plan, when: use.when } })
        : save({ note, uses: [...uses, use] });
      return { tried, item, card: !!reflection };
    }
    // The use that made it his keeps the plan it was made under.
    const under = (status === "done" && annotation.used_under) || { plan: planned, when: annotation.when };
    const tried = next || input.again
      ? save({ status: "open", note: next ?? plan, reflection: undefined, line: undefined, done_at: undefined, used_under: undefined, uses: [...(annotation.uses ?? []), { ts: (status === "done" && annotation.done_at) || (input.at ?? nowIso()), plan: under.plan, reflection, ...(under.when ? { when: under.when } : {}), ...(annotation.line && reflection === annotation.reflection ? { line: annotation.line } : {}) }] })
      : save({ status: "done", done_at: status === "done" ? annotation.done_at : input.at ?? nowIso(), ...(reflection ? { reflection, ...(reflection !== annotation.reflection ? { line: undefined } : {}) } : {}) });
    return { tried, item, card: !!reflection };
  });
}
