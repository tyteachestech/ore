import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { join, relative } from "node:path";
import { writeAtomic } from "./fsutil.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { getNotes, type NoteRef, type NotesResult } from "./notes.ts";

// Diagrams in a note (D40): diagrams/<name>.excalidraw beside My notes or a skill note,
// Excalidraw JSON, linked from notes.md as ![Diagram](diagrams/<name>.excalidraw).
// The app writes them only through `ore diagram` (D30).
export const diagramPath = (noteDir: string, name: string) => join(noteDir, "diagrams", `${name}.excalidraw`);

export type Scene = { type: "excalidraw"; elements: unknown[]; [k: string]: unknown };

export interface DiagramResult {
  item?: string;
  skill?: string;
  name: string;
  path: string; // relative to the library root
  scene: Scene | null; // null until first saved
  /** The file as it reads now, as a short mark (null with no file): a write that names the mark it was made on
   *  is refused once the file has changed since, so one window never replaces another's drawing unseen. */
  rev: string | null;
}

const revOf = (path: string): string | null => (existsSync(path) ? createHash("sha256").update(readFileSync(path, "utf8")).digest("hex").slice(0, 16) : null);

function checkName(name: string): string {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 60) throw new Error(`diagram name must be a kebab-case slug: ${name}`);
  return name;
}

// Minimal schema check: an Excalidraw scene object with an elements array.
export function parseScene(text: string): Scene {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    throw new Error(`diagram is not JSON: ${(e as Error).message}`);
  }
  const s = v as Record<string, unknown> | null;
  if (!s || typeof s !== "object" || s.type !== "excalidraw" || !Array.isArray(s.elements))
    throw new Error('diagram must be an Excalidraw scene ({"type":"excalidraw","elements":[…]})');
  return s as Scene;
}

// Compact JSON with one element per line, so a git diff shows only the elements that changed.
export function formatScene(scene: Scene): string {
  const { elements, ...rest } = scene;
  const list = elements.length ? `[\n${elements.map((e) => JSON.stringify(e)).join(",\n")}\n]` : "[]";
  return `${JSON.stringify(rest).slice(0, -1)},"elements":${list}}\n`;
}

const result = (lib: Library, note: NotesResult, name: string, scene: Scene | null): DiagramResult => ({
  ...(note.item ? { item: note.item } : { skill: note.skill }),
  name,
  path: relative(lib.root, diagramPath(note.dir, name)),
  scene,
  rev: revOf(diagramPath(note.dir, name)),
});

export function getDiagram(lib: Library, ref: NoteRef, name: string): DiagramResult {
  const note = getNotes(lib, ref);
  const p = diagramPath(note.dir, checkName(name));
  return result(lib, note, name, existsSync(p) ? parseScene(readFileSync(p, "utf8")) : null);
}

// The first `diagram-N` with no file and no link in the note. Writes nothing.
export function newDiagram(lib: Library, ref: NoteRef): DiagramResult {
  const note = getNotes(lib, ref);
  let n = 1;
  while (existsSync(diagramPath(note.dir, `diagram-${n}`)) || note.text.includes(`diagrams/diagram-${n}.excalidraw`)) n++;
  return result(lib, note, `diagram-${n}`, null);
}

/** `was`: the mark of the file this scene was drawn on (null: no file yet). Given, the write is refused when the
 *  file is no longer that one: a whole scene from one window replaced what another had saved since (real-use
 *  round 10). Left out (the CLI, an agent), it writes whatever is there, as before. */
export async function setDiagram(lib: Library, ref: NoteRef, name: string, text: string, was?: string | null): Promise<DiagramResult> {
  const scene = parseScene(text);
  checkName(name);
  return withLock(paths.lock(lib), () => {
    const note = getNotes(lib, ref);
    if (was !== undefined && revOf(diagramPath(note.dir, name)) !== was) throw new Error(`diagram ${name} changed elsewhere since it was opened`);
    writeAtomic(diagramPath(note.dir, name), formatScene(scene));
    return result(lib, note, name, scene);
  });
}

/** The diagram of this note whose file reads as `rev`: where a drawing went when it was renamed elsewhere while
 *  open here (a rename keeps the file's words). Null when none does: renamed and changed since, or removed. */
export function movedDiagram(lib: Library, ref: NoteRef, rev: string): DiagramResult | null {
  const note = getNotes(lib, ref);
  const dir = join(note.dir, "diagrams");
  if (!existsSync(dir)) return null;
  const names = readdirSync(dir).filter((f) => f.endsWith(".excalidraw")).map((f) => f.slice(0, -".excalidraw".length)).filter((n) => revOf(diagramPath(note.dir, n)) === rev);
  // Two files that read the same (a pasted copy): which one it became can't be told, so neither is written to.
  return names.length === 1 ? getDiagram(lib, ref, names[0]!) : null;
}

// Links a saved diagram at the end of its note, unless the note links it already. The app does this when
// the note it was drawn in closed before the first save came back; the note's next save merges it in.
// `was`: the name it had before a rename the note's editor was not there to follow: that link now names it.
export async function linkDiagram(lib: Library, ref: NoteRef, name: string, was?: string): Promise<NotesResult> {
  checkName(name);
  return withLock(paths.lock(lib), () => {
    const note = getNotes(lib, ref);
    if (!existsSync(diagramPath(note.dir, name))) throw new Error(`no diagram named ${name}`);
    if (note.text.includes(`diagrams/${name}.excalidraw`)) return note;
    if (was && note.text.includes(`diagrams/${checkName(was)}.excalidraw`)) {
      const text = note.text.split(`diagrams/${was}.excalidraw`).join(`diagrams/${name}.excalidraw`);
      writeAtomic(join(lib.root, note.path), text);
      return { ...note, text };
    }
    const link = `![Diagram](diagrams/${name}.excalidraw)`;
    const text = note.text.trim() ? `${note.text.trimEnd()}\n\n${link}\n` : `${link}\n`;
    writeAtomic(join(lib.root, note.path), text);
    return { ...note, text };
  });
}

// Renames a diagram's file. The link in the note is the caller's to change (the app edits it in the open
// note, which saves through `ore notes`), so two writers never touch the same line. `followLink`: the
// note's link already names `to` (the app's undo or redo of a rename), so only the file must be free.
export async function renameDiagram(lib: Library, ref: NoteRef, from: string, to: string, opts: { followLink?: boolean } = {}): Promise<DiagramResult> {
  checkName(from);
  checkName(to);
  return withLock(paths.lock(lib), () => {
    const note = getNotes(lib, ref);
    const src = diagramPath(note.dir, from);
    const dest = diagramPath(note.dir, to);
    if (!existsSync(src)) throw new Error(`no diagram named ${from}`);
    if (existsSync(dest) || (!opts.followLink && note.text.includes(`diagrams/${to}.excalidraw`))) throw new Error(`a diagram named ${to} already exists`);
    renameSync(src, dest);
    return result(lib, note, to, parseScene(readFileSync(dest, "utf8")));
  });
}

/** A diagram as lines an AI can read: each label or free text, then each arrow as "A → B" (with its
 *  own label), so a map he drew from memory can be read back like his writing. */
export function sceneOutline(scene: Scene): string {
  type E = { id: string; type: string; text?: string; containerId?: string | null; isDeleted?: boolean; startBinding?: { elementId?: string } | null; endBinding?: { elementId?: string } | null };
  const els = (scene.elements as E[]).filter((e) => e && typeof e.id === "string" && !e.isDeleted);
  const clean = (s?: string) => (s ?? "").replace(/\s+/g, " ").trim();
  const label = new Map<string, string>();
  for (const e of els) if (e.type === "text" && clean(e.text)) label.set(e.containerId || e.id, clean(e.text));
  const arrows = els.filter((e) => e.type === "arrow" && e.startBinding?.elementId && e.endBinding?.elementId);
  const lines = [...label].filter(([id]) => !arrows.some((a) => a.id === id)).map(([, t]) => `- ${t}`);
  for (const a of arrows) {
    const from = label.get(a.startBinding!.elementId!), to = label.get(a.endBinding!.elementId!);
    if (from && to) lines.push(`- ${from} → ${to}${label.has(a.id) ? ` (${label.get(a.id)})` : ""}`);
  }
  return lines.join("\n");
}
