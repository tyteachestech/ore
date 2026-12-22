import { existsSync, readFileSync } from "node:fs";
import type * as YAMLLib from "yaml";
import { z } from "zod";
import { cardsForChange, checkReceiptExercises, listCards, writeCardMeta } from "./cards.ts";
import { withReviewIndex } from "./db.ts";
import { parseYaml, stringifyFrontmatter, loadYaml } from "./frontmatter.ts";
import { isOther, tidyCollection } from "./collection-name.ts";
import { saveAutomaticUpdate, saveKeptPost } from "./feed-undo.ts";
import { errorLine, localMarkdownNames, localStat, requireLocal, writeAtomic } from "./fsutil.ts";
import { createItem, findItem, itemsForChange, parseItemMeta, SuggestedSkill, updateItemMeta, type Item, type ItemMeta, type NewItem } from "./items.ts";
import { isUlid, nowIso, slugify } from "./ids.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { readTopic, writeTopic } from "./topics.ts";

import { skillStrength } from "./today.ts";
import { SkillId, skillDir } from "./skill-path.ts";

export const Priority = z.enum(["P1", "P2", "P3"]);
export type Priority = z.infer<typeof Priority>;

// Named colors, so the app can render each one for its own theme.
export const SkillColor = z.enum(["gray", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"]);
export type SkillColor = z.infer<typeof SkillColor>;

export const SkillSchema = z.object({
  id: SkillId,
  name: z.string(),
  priority: Priority,
  earned_peak: z.number().int().nonnegative().optional(), // D63: retained before exercises leave this skill
  hook: z.string().optional(),
  goal: z.string().optional(), // D101: what he could show he can do, tried from memory on the skill page
  icon: z.string().optional(), // "mc:<name>", a pixel skill icon (D36, D157); emoji and "ph:" from before D157 draw nothing
  color: SkillColor.optional(),
  collection: z.string().optional(), // sidebar group, e.g. "Ty Teaches Tech"
  archived: z.boolean().optional(), // D173: out of sight: off the sidebar's list, out of review, Home and enrich
});
export type Skill = z.infer<typeof SkillSchema>;

// Daily review (D60): a goal in minutes of active review, weekends optional, and how many
// new drafts enter review a day. All optional; defaults below.
export const ReviewSettingsSchema = z.object({
  goal_minutes: z.number().int().min(1).max(240).optional(),
  weekdays_only: z.boolean().optional(),
  new_per_day: z.number().int().min(0).max(200).optional(),
  remix: z.boolean().optional(), // D66: cards he knows come back as variants
  plan: z.string().trim().max(80).optional(), // D67: the cue in "After <plan>, I review."; "" for none
  reminder: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "reminder must be HH:MM, or empty for off").optional(), // D67: local time; "" off
});
export type ReviewSettings = Required<z.infer<typeof ReviewSettingsSchema>>;
export const REVIEW_DEFAULTS: ReviewSettings = { goal_minutes: 10, weekdays_only: false, new_per_day: 10, remix: true, plan: "", reminder: "" };

/** The AI's jobs, each of which can have its own AI (D356): the tutor chat and explaining a term; marking and
 *  feedback on his answers; writing exercises and quiz questions; answers from his library and finding sources. */
export const AI_JOBS = ["tutor", "grade", "write", "ask"] as const;
export type AiJob = (typeof AI_JOBS)[number];
const JobAiSchema = z.object({ ai: z.enum(["claude", "codex"]), model: z.string().optional() });
export const SkillsFileSchema = z.object({
  ai: z.enum(["claude", "codex"]).optional(),
  models: z.object({ claude: z.string().optional(), codex: z.string().optional() }).optional(), // the model per vendor; ORE_AI_MODEL overrides
  jobs: z.object({ tutor: JobAiSchema.optional(), grade: JobAiSchema.optional(), write: JobAiSchema.optional(), ask: JobAiSchema.optional() }).optional(), // an AI for one job; the rest run on `ai:`
  review: ReviewSettingsSchema.optional(),
  skills: z.array(SkillSchema),
});
export type SkillsFile = z.infer<typeof SkillsFileSchema>;

// D25's nine, Tyler's own. A new library starts with none (D-new-empty-start): each learner names his own, and the
// AI read these names as his goals (it set strategy exercises in "your creator business"). Kept for tests and seeds.
export const TYLER_SKILLS: Skill[] = [
  { id: "ai", name: "AI", priority: "P1", hook: "Build and explain AI systems in my work" },
  { id: "learning", name: "Learning", priority: "P1", hook: "How people learn and remember" },
  { id: "teaching", name: "Teaching", priority: "P1", hook: "Explaining ideas so they land" },
  { id: "storytelling-writing", name: "Storytelling & Writing", priority: "P2", hook: "Clear, compelling writing and narrative" },
  { id: "creator-business", name: "Creator Business", priority: "P2", hook: "Running a creator business" },
  { id: "creativity", name: "Creativity", priority: "P2", hook: "Generating and shaping ideas" },
  { id: "habits", name: "Habits", priority: "P3", hook: "Building and breaking habits" },
  { id: "focus-attention", name: "Focus & Attention", priority: "P3", hook: "Directing attention, deep work" },
  { id: "self-regulation-motivation", name: "Self-Regulation & Motivation", priority: "P3", hook: "Managing energy, emotion and drive" },
];

export const HOOK_MAX = 140; // one line under the skill's name

export const RETENTION: Record<Priority, number> = { P1: 0.92, P2: 0.88, P3: 0.8 };
export const PRIORITY_WEIGHT: Record<Priority, number> = { P1: 3, P2: 2, P3: 1 };
const DEFAULT_PRIORITY: Priority = "P2";
/** D173: a skill he makes starts Light; he raises it once it matters. */
export const NEW_SKILL_PRIORITY: Priority = "P3";

export function defaultSkillsYaml(skills: Skill[] = []): string {
  return (
    "# Skills (D25). Priority maps to desired retention (P1 0.92, P2 0.88, P3 0.80)\n" +
    "# and breaks ties in the review queue. It never changes FSRS math.\n" +
    "# ai: claude | codex   (the AI for every job; ORE_AI overrides. One job can have its own under `jobs:`, e.g. jobs: {grade: {ai: codex}})\n" +
    loadYaml().stringify({ ai: "claude", skills }, { lineWidth: 0 })
  );
}

export function loadSkills(lib: Library): SkillsFile {
  const text = readFileSync(paths.skills(lib), "utf8");
  let data: unknown;
  try {
    data = parseYaml(text);
  } catch {
    // Every screen reads skills.yaml, so a typo in it must say where (Bun's parser gives no line).
    const why = loadYaml().parseDocument(text).errors[0]?.message.split("\n")[0]?.replace(/:$/, "") ?? "it isn’t valid YAML";
    throw new Error(`skills.yaml in your library has a typo: ${why}. Fix it in a text editor.`);
  }
  const { file } = parseSkillsFile(data);
  // A collection named Other, saved before it was refused, reads as none: its skills join Other, and
  // the next arrange writes them so.
  for (const s of file.skills) if (s.collection !== undefined && isOther(s.collection)) delete s.collection;
  return file;
}

/** What `loadSkills` had to leave out of skills.yaml to read it, for `ore doctor`. */
export const skillsFileProblems = (lib: Library): string[] => parseSkillsFile(parseYaml(readFileSync(paths.skills(lib), "utf8"))).dropped;

// Fields a hand edit can get wrong without the skill itself being unreadable: each falls back to its
// default (no colour, no icon, P2), so one typo like `color: violet` doesn't blank every screen.
const LENIENT = new Set(["color", "icon", "priority", "hook", "goal", "collection", "archived"]);

/** Reads skills.yaml's data, dropping fields a hand edit got wrong (named in `dropped`); a file that still
 *  can't be read says which skill and field, with the fix, instead of zod's raw path. */
export function parseSkillsFile(data: unknown): { file: SkillsFile; dropped: string[] } {
  const r = parseFile(data);
  // A name a hand edit left empty shows the skill's id, so it is never a blank row (Codex sweep 4).
  for (const k of r.file.skills) if (!k.name.trim()) {
    r.dropped.push(`skill "${k.id}" has no name, so its id is shown`);
    k.name = k.id;
  }
  return r;
}

function parseFile(data: unknown): { file: SkillsFile; dropped: string[] } {
  if (data == null) throw new Error("skills.yaml in your library is empty. Restore it from the library's history, or run `ore init` in a new folder for a fresh one.");
  const first = SkillsFileSchema.safeParse(data);
  if (first.success) return { file: first.data, dropped: [] };
  const copy = structuredClone(data) as Record<string, unknown>;
  const dropped: string[] = [];
  for (const issue of first.error.issues) {
    const [top, n, field] = issue.path;
    const skill = top === "skills" && typeof n === "number" ? ((copy.skills as Record<string, unknown>[])[n] as Record<string, unknown> | undefined) : undefined;
    if (skill && typeof field === "string" && LENIENT.has(field)) {
      if (field === "priority" ? skill.priority === DEFAULT_PRIORITY : !(field in skill)) continue; // one field, several issues
      dropped.push(`skill "${String(skill.name ?? skill.id ?? Number(n) + 1)}" has ${field} ${JSON.stringify(skill[field])}, which Ore can't use, so ${field === "priority" ? `${DEFAULT_PRIORITY} is used` : "it is left out"}`);
      if (field === "priority") skill.priority = DEFAULT_PRIORITY;
      else delete skill[field];
    } else if ((top === "review" || top === "models" || top === "jobs") && typeof n === "string" && copy[top] && typeof copy[top] === "object" && n in (copy[top] as object)) {
      dropped.push(`${top}.${n} is ${JSON.stringify((copy[top] as Record<string, unknown>)[n])}, which Ore can't use, so ${top === "jobs" ? "that job runs on the default AI" : "the default is used"}`);
      delete (copy[top] as Record<string, unknown>)[n];
    } else if ((top === "review" || top === "models" || top === "jobs") && issue.path.length === 1 && top in copy) {
      // The whole block isn't one (`jobs: codex`): each of its values is the default.
      dropped.push(`${top} is ${JSON.stringify(copy[top])}, which Ore can't use, so the defaults are used`);
      delete copy[top];
    } else if (top === "ai" && issue.path.length === 1 && "ai" in copy) {
      dropped.push(`ai is ${JSON.stringify(copy.ai)} (claude or codex), so claude is used`);
      delete copy.ai;
    }
  }
  const second = SkillsFileSchema.safeParse(copy);
  if (second.success) return { file: second.data, dropped };
  const issue = second.error.issues[0]!;
  const [top, n, field] = issue.path;
  const skill = top === "skills" && typeof n === "number" ? ((copy.skills as Record<string, unknown>[] | undefined)?.[n] as Record<string, unknown> | undefined) : undefined;
  const where = skill && typeof skill === "object"
    ? `skill ${Number(n) + 1}${typeof skill.name === "string" ? ` ("${skill.name}")` : typeof skill.id === "string" ? ` (id ${skill.id})` : ""} ${field ? `has no usable ${String(field)}` : "isn't a skill"}`
    : top === "skills" ? "its skills: list is missing or not a list" : `${issue.path.join(".") || "the file"}: ${issue.message}`;
  throw new Error(`skills.yaml in your library: ${where}. Fix it in a text editor.`);
}

// A card's priority is the one he set on its source (`set`), else the highest priority among its skills;
// an archived skill counts only when all of them are archived (D173). Read each time, never copied onto
// the source, so a skill's importance changing needs nothing rewritten.
export function cardPriority(skillIds: string[], skills: Skill[], set?: Priority | null): Priority {
  if (set) return set;
  const own = skills.filter((s) => skillIds.includes(s.id));
  const live = own.filter((s) => !s.archived);
  const ps = (live.length ? live : own).map((s) => s.priority);
  return ps.length ? ps.sort()[0]! : DEFAULT_PRIORITY;
}

/** Filed under no skill there is (none, or only ids no longer in skills.yaml): What to review's No skill row (D204). */
export const unfiled = (skillIds: string[], skills: Skill[]): boolean => !skillIds.some((id) => skills.some((s) => s.id === id));

/** Filed only under archived skills (D173): its cards wait out of review, its sources off Home. */
export const archivedOnly = (skillIds: string[], skills: Skill[]): boolean => {
  const own = skills.filter((s) => skillIds.includes(s.id));
  return own.length > 0 && own.every((s) => s.archived);
};

// Archived or not, as a card's skills were: archiving changes only what is listed and due, never a
// card's retention, so its review history replays to the same schedule (D22, D173).
export const desiredRetention = (skillIds: string[], skills: Skill[], own?: Priority | null): number =>
  RETENTION[cardPriority(skillIds, skills.map((s) => (s.archived ? { ...s, archived: undefined } : s)), own)];

/** The importance he set on a card's source, if any; a card whose source is gone has none. */
export function sourcePriority(lib: Library, item: string): Priority | undefined {
  if (!isUlid(item)) return;
  try {
    const meta = findItem(lib, item).meta;
    return meta.id === item ? meta.priority : undefined;
  } catch {
    // While a source downloads use the same importance as Review. A scan
    // drops a real deletion. An unavailable index must never block a rating.
    try { return withReviewIndex(lib, undefined, (i) => i.items().find((row) => row.id === item)?.priority ?? undefined); }
    catch { return undefined; }
  }
}

/** A new skill's id: its name's slug, numbered when another skill holds it ("C#" after "C++"). A name with
 *  no Latin letters or digits keeps its own letters ("日本語", "русский") instead of "untitled": the id names
 *  the skills/<id>/ folder and `ore:skill/<id>` links, and both take any letter. */
const newSkillId = (lib: Library, skills: Skill[], name: string): string => {
  const ascii = slugify(name);
  const own = name.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, "-").replace(/^-+|-+$/g, "");
  const base = ascii === "untitled" && own ? [...own].slice(0, 60).join("").replace(/-+$/, "") : ascii;
  let id = base;
  // A deleted skill's note stays on disk (removeSkill), so its folder's id is taken too: a new skill of
  // the same name starts with its own empty note (Codex sweep 3).
  const taken = (id: string) => skills.some((s) => s.id === id) || existsSync(skillDir(lib, id));
  for (let n = 2; taken(id); n++) id = `${base}-${n}`;
  return id;
};

/** Names that read the same: case aside, and "é" typed (one letter) or from a Mac file name (e + accent). */
const sameName = (a: string, b: string) => a.normalize("NFC").toLowerCase() === b.normalize("NFC").toLowerCase();

export const matchSkill = (skills: Skill[], name: string): Skill | undefined =>
  skills.find((s) => s.id === name.trim() || sameName(s.name, name.trim().replace(/\s+/g, " ")));

// "mc:<file_name>", a pixel skill icon (D157). Checked on write only, so a hand-edited skills.yaml never stops
// loading; the app just doesn't draw an icon it can't read.
export const isSkillIcon = (icon: string): boolean => /^mc:[A-Za-z0-9]+(_[A-Za-z0-9]+)*$/.test(icon);

export const reviewSettings = (lib: Library, file = loadSkills(lib)): ReviewSettings => ({ ...REVIEW_DEFAULTS, ...file.review });

// Change the daily review settings in skills.yaml (D60), keeping comments.
export async function setReviewSettings(lib: Library, patch: Partial<ReviewSettings>): Promise<ReviewSettings> {
  const valid = ReviewSettingsSchema.parse(patch);
  return withLock(paths.lock(lib), () => {
    const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
    for (const [k, v] of Object.entries(valid)) if (v !== undefined) doc.setIn(["review", k], v);
    writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    return { ...REVIEW_DEFAULTS, ...parseSkillsFile(doc.toJSON()).file.review };
  });
}

// The AI vendor for enrichment and grading (`ai:` in skills.yaml), keeping comments.
export async function setAiVendor(lib: Library, vendor: "claude" | "codex"): Promise<"claude" | "codex"> {
  const ai = SkillsFileSchema.shape.ai.unwrap().parse(vendor);
  return withLock(paths.lock(lib), () => {
    const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
    doc.set("ai", ai);
    writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    return ai;
  });
}

// Rename a skill, or set its icon, color, collection, hook (his "why I'm learning this", D63) or goal (D101) in
// skills.yaml; an empty string clears the field (never the name). The ID stays, so links survive (D39).
// Edits the YAML document in place so Tyler's comments and ordering survive.
export async function setSkillLook(lib: Library, id: string, look: Partial<Record<"name" | "icon" | "color" | "collection" | "hook" | "goal" | "priority", string>>): Promise<Skill> {
  return withLock(paths.lock(lib), () => {
    const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
    const list = doc.get("skills") as YAMLLib.YAMLSeq<YAMLLib.YAMLMap>;
    const node = list.items.find((m) => m.get("id") === id);
    if (!node) throw new Error(`unknown skill "${id}"`);
    const name = look.name?.trim().replace(/\s+/g, " ");
    if (name !== undefined) {
      if (!name) throw new Error("a skill needs a name");
      const other = loadSkills(lib).skills.find((s) => s.id !== id && sameName(s.name, name));
      if (other) throw new Error(`skill "${other.name}" already exists`);
      node.set("name", name);
    }
    if (look.priority !== undefined) {
      const p = Priority.safeParse(look.priority.trim().toUpperCase());
      if (!p.success) throw new Error("priority must be P1 (Focus), P2 (Normal) or P3 (Light)");
      node.set("priority", p.data);
    }
    for (const key of ["icon", "color", "collection", "hook", "goal"] as const) {
      const raw = look[key];
      const v = raw === undefined ? undefined : key === "collection" ? collectionName(raw, loadSkills(lib).skills.filter((s) => s.id !== id).map((s) => s.collection)) : key === "hook" || key === "goal" ? raw.trim().replace(/\s+/g, " ") : raw.trim();
      if (v === undefined) continue;
      if (key === "color" && v && !SkillColor.options.includes(v as SkillColor))
        throw new Error(`color must be one of ${SkillColor.options.join("|")}`);
      if (key === "icon" && v && !isSkillIcon(v)) throw new Error('icon must be "mc:<name>"');
      if ((key === "hook" || key === "goal") && v.length > HOOK_MAX) throw new Error(`${key} must be at most ${HOOK_MAX} characters`);
      if (v) node.set(key, v);
      else node.delete(key);
    }
    // Read as loadSkills reads it: a bad value he typed elsewhere in the file doesn't stop this change.
    const skill = parseSkillsFile(doc.toJSON()).file.skills.find((s) => s.id === id)!;
    writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    return skill;
  });
}

/** Archives a skill, or brings it back (D173): only the flag changes; its sources, cards and FSRS
 *  state stay as they are, so bringing it back is the same call with `false`. */
export async function archiveSkill(lib: Library, id: string, archived: boolean) {
  return withLock(paths.lock(lib), () => {
    const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
    const skill = parseSkillsFile(doc.toJSON()).file.skills.find((s) => s.id === id);
    if (!skill) throw new Error(`unknown skill "${id}"`);
    if (!!skill.archived === archived) return { ...skill, changed: false };
    setArchived(doc, id, archived);
    writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    return { ...skill, archived: archived || undefined, changed: true };
  });
}

function setArchived(doc: YAMLLib.Document, id: string, archived: boolean): boolean {
  const node = (doc.get("skills") as YAMLLib.YAMLSeq<YAMLLib.YAMLMap>).items.find((m) => m.get("id") === id);
  if (!node) return false;
  if (archived) node.set("archived", true);
  else node.delete("archived");
  return true;
}

/** A refusal to restore the skill must leave the original in the inbox and
 *  no visible source. A duplicate or a preview leaves the filing to its own save. */
export async function createFiledItem(lib: Library, input: NewItem, already?: () => Item | undefined) {
  let revived: string[] = [];
  const item = await createItem(lib, input, already, (save) => {
    revived = unarchiveFiled(lib, input.preview ? [] : input.skills ?? [], save);
  });
  return { ...item, revived };
}

/** Filing a source under an archived skill brings the skill back (D173): he is learning it again.
 *  Call inside the library lock. Restore the original YAML if saving the source fails. */
export function unarchiveFiled(lib: Library, ids: string[], save?: () => void): string[] {
  const back = ids.length ? loadSkills(lib).skills.filter((s) => s.archived && ids.includes(s.id)).map((s) => s.id) : [];
  if (!back.length) {
    save?.();
    return back;
  }
  const yaml = paths.skills(lib);
  const before = readFileSync(yaml, "utf8");
  const doc = loadYaml().parseDocument(before);
  for (const id of back) setArchived(doc, id, false);
  writeAtomic(yaml, doc.toString({ lineWidth: 0 }));
  try {
    save?.();
  } catch (e) {
    try { writeAtomic(yaml, before); } catch (undo) {
      throw new Error(`${errorLine(e)} Couldn’t restore the previous filing. ${errorLine(undo)}`);
    }
    throw e;
  }
  return back;
}

// A collection's name as saved; a collection named Other would show as a second Other (collection-name.ts).
// `others`: the collections the other skills are in. A name that differs from one of them only in its
// capitals is refused (Tyler, 2026-11-25): saved as a second collection, "work" beside "Work" made the
// sidebar's layout one arrangeSkills would not take again. Collections saved that way before still read.
function collectionName(name: string, others: (string | undefined)[] = []): string {
  const c = tidyCollection(name);
  if (isOther(c)) throw new Error(`"${c}" is the name of the skills in no collection`);
  const near = others.find((o) => o && o !== c && o.toLowerCase() === c.toLowerCase());
  if (near && !others.includes(c)) throw new Error(`There is already a collection named "${near}". Use that name, or one that differs by more than its capitals.`);
  return c;
}

// The sidebar's layout: collections in order, each with its skills in order ("" holds the skills in
// no collection). Every skill appears at most once: one the layout leaves out (added on the other device since
// it was drawn) keeps its place, and one it names that is gone is passed over (arrangeSkills).
export const SkillLayoutSchema = z.array(z.object({ collection: z.string(), skills: z.array(z.string()) }));
export type SkillLayout = z.infer<typeof SkillLayoutSchema>;

// Lay out the sidebar in one write: sorts skills.yaml into the given order (each collection's skills
// contiguous, since a collection's place is where its first skill appears) and sets or clears each
// skill's collection. Moving a skill, reordering, renaming or removing a collection, and undoing any
// of them are all this call. Comments on each skill's entry move with it. A layout drawn before the other device
// added or deleted a skill still saves.
export async function arrangeSkills(lib: Library, layout: SkillLayout): Promise<Skill[]> {
  return withLock(paths.lock(lib), () => {
    const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
    const list = doc.get("skills") as YAMLLib.YAMLSeq<YAMLLib.YAMLMap>;
    const byId = new Map(list.items.map((m) => [String(m.get("id")), m]));
    const seen = new Set<string>();
    const names = new Set<string>();
    const order: YAMLLib.YAMLMap[] = [];
    for (const g of layout) {
      const c = collectionName(g.collection);
      if (c && names.has(c.toLowerCase())) throw new Error(`collection "${c}" is listed twice`);
      names.add(c.toLowerCase());
      for (const id of g.skills) {
        const node = byId.get(id);
        // Deleted on the other device since this layout was drawn: nothing to place.
        if (!node) continue;
        if (seen.has(id)) throw new Error(`skill "${id}" is listed twice`);
        seen.add(id);
        if (c) node.set("collection", c);
        else node.delete("collection");
        order.push(node);
      }
    }
    // Added on the other device since this layout was drawn (the iPhone and the Mac share skills.yaml, D222): it
    // keeps its collection, after the skills laid out there, rather than the whole move failing (F766).
    // A collection the layout spells otherwise ("work" for "Work") is the same one: it takes the layout's spelling,
    // or the next save would find two that differ only by capitals.
    for (const [id, node] of byId) {
      if (seen.has(id)) continue;
      const c = String(node.get("collection") ?? "").toLowerCase();
      const last = order.findLastIndex((n) => String(n.get("collection") ?? "").toLowerCase() === c);
      if (last >= 0) {
        const spelled = order[last]!.get("collection");
        if (spelled) node.set("collection", spelled);
      }
      order.splice(last < 0 ? order.length : last + 1, 0, node);
    }
    list.items = order;
    const skills = parseSkillsFile(doc.toJSON()).file.skills;
    writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    return skills;
  });
}

// Create a skill Tyler named (D25), Light (D173), optionally in a sidebar collection.
export async function addSkill(lib: Library, name: string, collection = ""): Promise<Skill> {
  return withLock(paths.lock(lib), () => {
    const n = name.normalize("NFC").trim().replace(/\s+/g, " ");
    if (!n) throw new Error("a skill needs a name");
    const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
    const skills = parseSkillsFile(doc.toJSON()).file.skills;
    const existing = skills.find((s) => sameName(s.name, n));
    if (existing) throw new Error(`skill "${existing.name}" already exists`);
    const id = newSkillId(lib, skills, n);
    const c = collectionName(collection, skills.map((s) => s.collection));
    const skill: Skill = { id, name: n, priority: NEW_SKILL_PRIORITY, ...(c ? { collection: c } : {}) };
    (doc.get("skills") as YAMLLib.YAMLSeq).add(doc.createNode(skill));
    writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    return skill;
  });
}

// Accept an item's suggested skill: create it in skills.yaml, Light (D173), unless it already exists
// (an archived one comes back), then file the item, its cards and its topics under it. Tyler creates skills; AI only suggests (D25).
export async function acceptSuggestedSkill(lib: Library, ref: string): Promise<{ skill: Skill; created: boolean; item: ItemMeta; undo: SuggestionUndo }> {
  return withLock(paths.lock(lib), () => {
    const item = findItem(lib, ref);
    const s = item.meta.suggested_skill;
    if (!s) throw new Error(`${item.meta.id} has no suggested skill`);
    const exercises = listCards(lib, item.meta.id);
    const skills = loadSkills(lib).skills;
    let skill = matchSkill(skills, s.name);
    const created = !skill;
    if (!skill) {
      skill = { id: newSkillId(lib, skills, s.name), name: s.name, priority: NEW_SKILL_PRIORITY, ...(s.hook ? { hook: s.hook } : {}) };
      const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
      (doc.get("skills") as YAMLLib.YAMLSeq).add(doc.createNode(skill));
      writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    }
    const id = skill.id;
    const archived = !!skill.archived;
    if (skill.archived) skill = { ...skill, archived: undefined };
    unarchiveFiled(lib, [id]);
    const cards: string[] = [], topics: string[] = [];
    const undo = { suggestion: s, skill: id, created, archived, filed: !item.meta.skills.includes(id), cards, topics };
    const meta = parseItemMeta({ ...item.meta, skills: [...new Set([...item.meta.skills, id])], suggested_skill: undefined });
    writeAtomic(item.docPath, stringifyFrontmatter(meta, item.body));
    for (const c of exercises.filter((c) => !c.meta.skills.includes(id))) {
      writeCardMeta(c, { ...c.meta, skills: [...c.meta.skills, id] });
      cards.push(c.meta.id);
    }
    for (const t of meta.topics.map((slug) => readTopic(lib, slug)))
      if (t && !t.meta.skills.includes(id)) {
        writeTopic({ ...t, meta: { ...t.meta, skills: [...t.meta.skills, id] } });
        topics.push(t.slug);
      }
    return { skill, created, item: meta, undo };
  });
}

/** What an accept changed, so Undo takes back exactly that (or, with only `suggestion`, a dismiss). */
export const SuggestionUndoSchema = z.object({
  suggestion: SuggestedSkill,
  skill: z.string().optional(),
  created: z.boolean().default(false),
  archived: z.boolean().default(false),
  filed: z.boolean().default(false),
  cards: z.array(z.string()).default([]),
  topics: z.array(z.string()).default([]),
});
export type SuggestionUndo = z.input<typeof SuggestionUndoSchema>;

function undoExercises(lib: Library, ids: Iterable<string>) {
  const exercises = listCards(lib);
  checkReceiptExercises(lib, ids, exercises);
  return exercises;
}

/** Removing a skill needs every topic. Undo needs the slugs in its receipt,
 *  or, for an import, just the topic ids it changed among the source's slugs. */
function topicsForChange(lib: Library, needed?: string[], ids?: string[]) {
  if (needed?.length === 0 || ids?.length === 0) return [];
  if (needed) localStat(paths.topics(lib));
  const slugs = needed ?? localMarkdownNames(paths.topics(lib)).map((name) => name.slice(0, -3));
  const missing = ids && new Set(ids);
  let blocked: unknown;
  const topics = slugs.flatMap((slug) => {
    try {
      if (needed) requireLocal(paths.topic(lib, slug));
      const topic = readTopic(lib, slug);
      if (!topic || (missing && !missing.delete(topic.meta.id))) return [];
      return [topic];
    } catch (e) {
      if (!missing) throw e;
      blocked ??= e;
      return [];
    }
  });
  if (blocked && missing?.size) throw blocked;
  return topics;
}

/** Undoes an accept or a dismiss in one locked step: the skill comes off what the accept filed under it
 *  (a skill it made goes too, unless something has been filed under it since), and the suggestion
 *  returns, so the chip shows again and Accept works. */
export async function undoSuggestedSkill(lib: Library, ref: string, input: SuggestionUndo): Promise<ItemMeta> {
  const r = SuggestionUndoSchema.parse(input);
  if (!r.suggestion.name.trim()) throw new Error("a suggested skill needs a name");
  return withLock(paths.lock(lib), () => {
    const item = findItem(lib, ref);
    const id = r.skill;
    const cards = new Set(r.cards);
    const created = id && r.created;
    const exercises = created ? cardsForChange(lib) : id && cards.size ? undoExercises(lib, cards) : [];
    const sources = created ? itemsForChange(lib) : [];
    const topics = id ? topicsForChange(lib, created ? undefined : r.topics) : [];
    const off = (skills: string[]) => skills.filter((x) => x !== id);
    const meta = parseItemMeta({ ...item.meta, skills: id && r.filed ? off(item.meta.skills) : item.meta.skills, suggested_skill: r.suggestion });
    // Check what will still use this skill after Undo and prepare the YAML before any writes.
    const remove = id && created
      && !sources.some((i) => (i.meta.id === item.meta.id ? meta : i.meta).skills.includes(id))
      && !exercises.some((c) => !cards.has(c.meta.id) && c.meta.skills.includes(id))
      && !topics.some((t) => !r.topics.includes(t.slug) && t.meta.skills.includes(id));
    let yaml: string | undefined;
    if (id && (remove || r.archived)) {
      requireLocal(paths.skills(lib));
      const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
      if (remove) {
        const list = doc.get("skills") as YAMLLib.YAMLSeq<YAMLLib.YAMLMap>;
        const i = list.items.findIndex((m) => m.get("id") === id);
        if (i >= 0) {
          list.items.splice(i, 1);
          yaml = doc.toString({ lineWidth: 0 });
        }
      } else if (setArchived(doc, id, true)) yaml = doc.toString({ lineWidth: 0 });
    }
    writeAtomic(item.docPath, stringifyFrontmatter(meta, item.body));
    if (!id) return meta;
    for (const c of exercises) if (cards.has(c.meta.id) && c.meta.skills.includes(id)) writeCardMeta(c, { ...c.meta, skills: off(c.meta.skills) });
    for (const t of topics)
      if (r.topics.includes(t.slug) && t.meta.skills.includes(id)) writeTopic({ ...t, meta: { ...t.meta, skills: off(t.meta.skills) } });
    if (yaml !== undefined) writeAtomic(paths.skills(lib), yaml);
    return meta;
  });
}

// File a source under exactly `ids`. Its cards follow (a skill taken off the source comes off its
// cards, a new one goes on) and its topics gain the new ones; topics are shared, so none are dropped.
/** Throws on the first id that isn't a skill (archived ones count), before anything is written. */
export function checkSkills(lib: Library, ids: string[]): void {
  const known = new Set(loadSkills(lib).skills.map((s) => s.id));
  const unknown = ids.find((id) => !known.has(id));
  if (unknown !== undefined) throw new Error(`unknown skill "${unknown}"`);
}

/** Validate a filing's explicit assignments before any metadata or exercise is saved. */
export function checkItemSkills(lib: Library, ids: string[], cards?: Record<string, string[]>): void {
  if (cards !== undefined && (cards === null || typeof cards !== "object" || Array.isArray(cards)
    || Object.values(cards).some((skills) => !Array.isArray(skills) || skills.some((id) => typeof id !== "string")))) {
    throw new Error("--cards must be an object mapping exercise IDs to arrays of skill IDs (for example, {\"exercise-id\":[\"learning\"]})");
  }
  checkSkills(lib, [...ids, ...Object.values(cards ?? {}).flat()]);
}

/** Each of a source's cards and its skills: what `setItemSkills` takes back to put them as they were (Undo). */
export function itemCardSkills(lib: Library, itemId: string): Record<string, string[]> {
  return Object.fromEntries(listCards(lib, itemId).map((c) => [c.meta.id, c.meta.skills]));
}

/** Caller holds the library lock. Save the peak before a change discards the
 * membership needed to replay it. YAML is canonical and syncs; the index is not. */
function keepSkillPeaks(lib: Library, ids: string[]): void {
  if (!ids.length) return;
  const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
  const list = doc.get("skills") as YAMLLib.YAMLSeq<YAMLLib.YAMLMap>;
  let changed = false;
  for (const id of new Set(ids)) {
    const node = list.items.find((m) => m.get("id") === id);
    if (!node) continue;
    const peak = skillStrength(lib, id).peak;
    if (peak > Number(node.get("earned_peak") ?? 0)) {
      node.set("earned_peak", peak);
      changed = true;
    }
  }
  if (changed) writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
}

/** Files a source under exactly `ids`; its cards and topics follow (a card gains each added skill and
 *  loses each removed one). `cards` (an Undo, from `itemCardSkills` taken before) puts each card listed
 *  back to exactly its skills instead, so a card that never had an added skill doesn't gain it. */
export async function setItemSkills(lib: Library, ref: string, ids: string[], cards?: Record<string, string[]>): Promise<ItemMeta> {
  return (await fileItemSkills(lib, ref, ids, cards)).meta;
}

/** The filing and position changes on one existing source or lesson. */
export const ImportFilingSchema = z.object({
  filed: z.array(SkillId),
  preserved: z.record(z.string(), z.array(SkillId)).optional(),
  topicSkills: z.record(z.string(), z.array(SkillId)).optional(),
  move: z.object({ course: z.string(), from: z.number().int().positive(), to: z.number().int().positive() }).strict().optional(),
}).strict();
export type ImportFiling = z.infer<typeof ImportFilingSchema>;
type Filing = ImportFiling & { undo?: boolean; restore?: boolean; coursePart?: number; keepPreview?: boolean };

/** The filing and its Undo snapshot share one exercise collection under the same lock. */
export async function fileItemSkills(lib: Library, ref: string, to: string[] | Filing, cards?: Record<string, string[]>) {
  return withLock(paths.lock(lib), () => fileItemsUnderLock(lib, [findItem(lib, ref)], to, cards)[0]!);
}

/** The caller holds the lock. Read every lesson's exercises and preserve the affected
 * skills' peaks before saving the first lesson. A later lesson may need history. */
export function fileItemsUnderLock(lib: Library, items: Item[], to: string[] | Filing, cards?: Record<string, string[]>) {
  const peaks = new Set<string>();
  const changes = items.map((item) => {
    // A re-add and its inverses own only the skills they added. Compute the change against
    // the source under this lock, so another filing during the import cannot be lost.
    const delta = Array.isArray(to) ? undefined : to;
    const ids = Array.isArray(to) ? to : to.undo
      ? item.meta.skills.filter((id) => !to.filed.includes(id))
      : [...item.meta.skills, ...to.filed];
    checkItemSkills(lib, ids, cards);
    const next = [...new Set(ids)];
    const added = next.filter((id) => !item.meta.skills.includes(id));
    const removed = item.meta.skills.filter((id) => !next.includes(id));
    const filed = delta?.undo ? removed : added;
    const restored = !!(delta?.restore && item.meta.archived_at);
    // Exactly one concurrent add owns the preview, and only after the filing succeeds.
    const fromFeed = !!(delta?.keepPreview && item.meta.preview);
    let previewVersion: string | undefined;
    // A reordered playlist and its filing are one save for this lesson.
    const course = item.meta.course;
    const prior = delta?.move;
    const part = prior && course?.id === prior.course && course.part === (delta?.undo ? prior.to : prior.from)
      ? (delta?.undo ? prior.from : prior.to) : delta?.coursePart;
    const move = course && part !== undefined && course.part !== part ? { course: course.id, from: course.part, to: part } : undefined;
    const meta = parseItemMeta({
      ...item.meta, skills: next,
      ...(fromFeed && { preview: undefined }),
      ...(restored && { archived_at: undefined }),
      ...(move && { course: { ...course, part } }),
    });
    // Adding an existing source can explicitly select a skill it already
    // has. Bring that skill back too, before the inbox attachment is removed.
    // Replays handle the original skill restorations separately in importHistory.
    const revive = delta?.undo !== undefined ? [] : delta?.keepPreview ? delta.filed : added;
    const save = (write: boolean) => unarchiveFiled(lib, revive, () => {
      if (!write) return;
      const saved = stringifyFrontmatter(meta, item.body);
      if (fromFeed) previewVersion = saveKeptPost(lib, item, saved);
      // The import's own filing runs while its post is an unsaved preview.
      else if (delta?.undo !== undefined && item.meta.preview) saveAutomaticUpdate(lib, item, saved);
      else writeAtomic(item.docPath, saved);
    });
    if (delta && !filed.length) return () => {
      const revived = save(restored || !!move || fromFeed);
      return { meta, cards_before: {}, filed: [], preserved: undefined, topicSkills: undefined, move, fromFeed, previewVersion, restored, revived };
    };
    const exercises = listCards(lib, item.meta.id);
    const before = Object.fromEntries(exercises.map((c) => [c.meta.id, c.meta.skills]));
    if (delta?.preserved) {
      const changed = Object.entries(delta.preserved).filter(([, skip]) => filed.some((s) => !skip.includes(s)));
      checkReceiptExercises(lib, changed.map(([id]) => id), exercises);
    }
    const receipt = delta?.topicSkills;
    const topics = receipt && topicsForChange(lib, meta.topics,
      Object.keys(receipt).filter((topic) => filed.some((id) => receipt[topic]!.includes(id))));
    // Not on an Undo (`cards`): a filing taken back gave its skill nothing to keep (code review of #538).
    if (!cards && !delta?.undo) {
      for (const id of removed) if (exercises.some((c) => c.meta.skills.includes(id))) peaks.add(id);
    }
    return () => {
      // If the last save fails, a retry must not mistake an exercise we just
      // filed for one he had filed himself. Restore the bytes under the same lock.
      const rollback: [string, string][] = [];
      const preserved: Record<string, string[]> = Object.create(null);
      const topicSkills: Record<string, string[]> = Object.create(null);
      try {
        for (const c of exercises) {
          // Include every exercise considered, even with no skills to preserve.
          // An exercise missing from that receipt was unavailable or added later.
          if (delta?.preserved && !Object.hasOwn(delta.preserved, c.meta.id)) continue;
          const keep = delta?.preserved?.[c.meta.id];
          const skills = cards?.[c.meta.id] ?? [...new Set([
            ...c.meta.skills.filter((s) => !removed.includes(s) || keep?.includes(s)),
            ...added.filter((s) => !keep?.includes(s)),
          ])];
          const untouched = delta && filed.filter((id) => c.meta.skills.includes(id) === skills.includes(id));
          if (untouched) preserved[c.meta.id] = untouched;
          if (skills.join() !== c.meta.skills.join()) rollback.push([c.path, writeCardMeta(c, { ...c.meta, skills })]);
        }
        for (const t of topics ?? meta.topics.map((slug) => readTopic(lib, slug))) {
          if (!t) continue;
          const take = receipt ? filed.filter((id) => receipt[t.meta.id]!.includes(id)) : added;
          const changed = take.filter((id) => t.meta.skills.includes(id) === !!delta?.undo);
          if (!changed.length) continue;
          const skills = delta?.undo ? t.meta.skills.filter((id) => !changed.includes(id)) : [...t.meta.skills, ...changed];
          topicSkills[t.meta.id] = changed;
          const text = readFileSync(t.path, "utf8");
          writeTopic({ ...t, meta: { ...t.meta, skills } });
          rollback.push([t.path, text]);
        }
        const revived = save(true);
        return {
          meta, cards_before: before, filed, move, fromFeed, previewVersion, restored, revived,
          preserved: delta ? preserved : undefined,
          topicSkills: Object.keys(topicSkills).length ? topicSkills : undefined,
        };
      } catch (e) {
        let failed: string | undefined;
        for (const [path, text] of rollback.reverse()) {
          try { writeAtomic(path, text); } catch (undo) { failed ??= errorLine(undo); }
        }
        if (failed) throw new Error(`${errorLine(e)} Couldn’t restore the previous filing. ${failed}`);
        throw e;
      }
    };
  });
  keepSkillPeaks(lib, [...peaks]);
  return changes.map((save) => save());
}

// Delete a skill: drop it from skills.yaml and untag its sources, cards and topics. Nothing else
// goes: cards keep reviewing and the skill note stays on disk. `archive` also archives the sources
// filed only under this skill.
/** What deleting a skill changed, so `restoreSkill` can put it all back (Undo): the skill and its place
 *  in skills.yaml, the sources, cards and topics it was taken off and its place in each one's skills
 *  (the first is the primary one), and which sources it archived. A bare id (printed before places
 *  were kept) goes back at the end. */
const Place = z.number().int().min(0).optional();
const Untagged = z.union([z.string().transform((id) => ({ id, at: undefined })), z.object({ id: z.string(), at: Place })]);
export const RemovedSkillSchema = z.object({
  skill: SkillSchema,
  yaml: z.string().optional(), // the skill as skills.yaml had it, with keys and comments he wrote by hand
  at: z.number().int().min(0),
  items: z.array(z.object({ id: z.string(), archived: z.boolean(), at: Place })),
  cards: z.array(Untagged),
  topics: z.array(Untagged),
});
export type RemovedSkill = z.input<typeof RemovedSkillSchema>;
/** `skills` with `id` put back at `at` (the end when it isn't known). */
const putBack = (skills: string[], id: string, at?: number) => [...skills.slice(0, at ?? skills.length), id, ...skills.slice(at ?? skills.length)];

export async function removeSkill(lib: Library, id: string, opts: { archive?: boolean } = {}): Promise<{ skill: Skill; untagged: number; archived: number; removed: RemovedSkill }> {
  return withLock(paths.lock(lib), () => {
    const sources = itemsForChange(lib);
    const exercises = cardsForChange(lib);
    const topics = topicsForChange(lib);
    keepSkillPeaks(lib, [id]);
    const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
    const list = doc.get("skills") as YAMLLib.YAMLSeq<YAMLLib.YAMLMap>;
    const i = list.items.findIndex((m) => m.get("id") === id);
    if (i < 0) throw new Error(`unknown skill "${id}"`);
    const skill = parseSkillsFile(doc.toJSON()).file.skills[i]!;
    const one = new (loadYaml().Document)([]);
    (one.contents as YAMLLib.YAMLSeq).items.push(list.items[i]!);
    const removed: RemovedSkill = { skill, yaml: one.toString({ lineWidth: 0 }), at: i, items: [], cards: [], topics: [] };
    for (const item of sources) {
      if (!item.meta.skills.includes(id)) continue;
      const skills = item.meta.skills.filter((s) => s !== id);
      const archive = !!opts.archive && !skills.length && !item.meta.archived_at;
      const meta = parseItemMeta({ ...item.meta, skills, ...(archive ? { archived_at: nowIso() } : {}) });
      writeAtomic(item.docPath, stringifyFrontmatter(meta, item.body));
      removed.items.push({ id: item.meta.id, archived: archive, at: item.meta.skills.indexOf(id) });
    }
    for (const c of exercises.filter((c) => c.meta.skills.includes(id))) {
      writeCardMeta(c, { ...c.meta, skills: c.meta.skills.filter((s) => s !== id) });
      removed.cards.push({ id: c.meta.id, at: c.meta.skills.indexOf(id) });
    }
    for (const t of topics.filter((t) => t.meta.skills.includes(id))) {
      writeTopic({ ...t, meta: { ...t.meta, skills: t.meta.skills.filter((s) => s !== id) } });
      removed.topics.push({ id: t.slug, at: t.meta.skills.indexOf(id) });
    }
    // Last, so a run cut off midway leaves the skill still there: running it again finishes the job.
    list.items.splice(i, 1);
    writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    return { skill, untagged: removed.items.length, archived: removed.items.filter((x) => x.archived).length, removed };
  });
}

/** Undoes `removeSkill`: the skill goes back where it was, filed again under everything it was taken
 *  off, and the sources it archived come back. Anything deleted since is skipped. */
export async function restoreSkill(lib: Library, input: RemovedSkill): Promise<Skill> {
  const r = RemovedSkillSchema.parse(input);
  const id = r.skill.id;
  return withLock(paths.lock(lib), () => {
    const doc = loadYaml().parseDocument(readFileSync(paths.skills(lib), "utf8"));
    const list = doc.get("skills") as YAMLLib.YAMLSeq<YAMLLib.YAMLMap>;
    if (list.items.some((m) => m.get("id") === id)) throw new Error(`a skill "${id}" already exists`);
    const cards = new Map(r.cards.map((c) => [c.id, c.at]));
    const exercises = cards.size ? undoExercises(lib, cards.keys()) : [];
    const back = new Map(r.items.map((x) => [x.id, x]));
    const sources = itemsForChange(lib, new Set(back.keys()));
    const order = new Map(r.topics.map((t) => [t.id, t.at]));
    const topics = topicsForChange(lib, [...order.keys()]);
    const kept = r.yaml === undefined ? undefined : (loadYaml().parseDocument(r.yaml).contents as YAMLLib.YAMLSeq<YAMLLib.YAMLMap> | null)?.items?.[0];
    const node = kept && typeof kept.get === "function" && kept.get("id") === id ? kept : (doc.createNode(r.skill) as YAMLLib.YAMLMap);
    if (!list.items.length) list.flow = false; // a list the delete emptied was written `[]`; it goes back as lines
    list.items.splice(Math.min(r.at, list.items.length), 0, node);
    writeAtomic(paths.skills(lib), doc.toString({ lineWidth: 0 }));
    for (const item of sources) {
      const was = back.get(item.meta.id);
      if (!was || item.meta.skills.includes(id)) continue;
      const { archived_at, ...rest } = item.meta;
      const meta = parseItemMeta({ ...rest, skills: putBack(item.meta.skills, id, was.at), ...(was.archived ? {} : archived_at ? { archived_at } : {}) });
      writeAtomic(item.docPath, stringifyFrontmatter(meta, item.body));
    }
    for (const c of exercises) if (cards.has(c.meta.id) && !c.meta.skills.includes(id)) writeCardMeta(c, { ...c.meta, skills: putBack(c.meta.skills, id, cards.get(c.meta.id)) });
    for (const t of topics) if (!t.meta.skills.includes(id)) writeTopic({ ...t, meta: { ...t.meta, skills: putBack(t.meta.skills, id, order.get(t.slug)) } });
    return r.skill;
  });
}

export async function dismissSuggestedSkill(lib: Library, ref: string): Promise<ItemMeta> {
  return updateItemMeta(lib, ref, (m) => ({ ...m, suggested_skill: undefined }));
}
