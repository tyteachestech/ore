import { NoteIcon, PageIcon, CollectedIcon } from "./icons";
import { resizeDrag } from "./drag";
import { clampSide } from "./split";
import * as Tabs from "@radix-ui/react-tabs";
import { toOpenTab } from "./HeadTabs";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { NoteEditor, type LinkTarget, type NoteEditorHandle } from "./editor/NoteEditor";
import { Hint } from "./Hint";
import { usePeek } from "./Peek";
import { change } from "./change";
import { noteOut } from "./cite";
import { onHisScroll } from "./follow";
import { ore, opt, oreWith, PHONE, type Backlink, type Notes } from "./ore";
import { openNotes } from "./open-notes";
import { errorText, kept as keptStore, LIBRARY_BACK, load, onLeave, save, useLibraryChanges, type Notify } from "./util";
import { partText } from "../../../packages/core/src/note-parts";

/** Which note: a source note (D31) or a skill note (D41). */
type NoteRef = { item: string } | { skill: string };
const args = (ref: NoteRef) => ("item" in ref ? [ref.item] : [opt("skill", ref.skill)]);

type MyNotes = {
  /** notes.md as edited here; null until loaded (or when loading failed). */
  text: string | null;
  /** The note's folder (for images); null until loaded. */
  dir: string | null;
  /** Why the note didn't load; null while loading or once loaded. */
  error: string | null;
  /** Loads the note again after `error`. */
  retry: () => void;
  /** Bumps when text comes from outside the editor (load, recall, append), so it reloads. */
  version: number;
  /** `from`: the version of the editor reporting. */
  edit: (text: string, from?: number) => void;
  /** Writes a pending edit now; false when the save failed (already reported). Every other write
   *  to notes.md waits for it. */
  flush: () => Promise<boolean>;
  /** `ore notes --append` under `heading`, or before the first one with none given (`at`: the note's part of that place, from 0, D441); resolves
   *  false when it failed (already reported). */
  append: (text: string, heading?: string, at?: number,
    /** Part of a larger change, whose own step takes it back (`strike`): resolves true only when this put it there. */
    stepless?: boolean, written?: (on: boolean) => void) => Promise<boolean>;
  /** Takes one whole line back out, if it still stands as it was written; nothing if he has changed it since. */
  strike: (line: string) => Promise<void>;
  /** Picks an image and copies it into images/ beside the note; its relative path, or null. */
  attach: (from?: string | { ext: string; data: string }) => Promise<string | null>;
  /** Reads the open editor's text now; NoteEditor sets it. */
  pull: { current: (() => string | null) | null };
  /** The editor closed (its pane, the view): what he typed in it since it opened goes on the app's
   *  history as one step, since its own ⌘Z history closed with it (F157). */
  close: () => void;
  /** The CLI arguments that name this note (`<item>` or `--skill=<s>`), for `ore diagram`. */
  args: string[];
  notify: Notify;
};

/** Drafts whose save failed, by note, with the text they were edited from: leaving the note keeps
 *  them here, and opening it again shows the draft and saves it, instead of the older text on disk. */
/** Kept through a reload or a quit too, for a month (F1013: held in the page alone, words written
 *  while the disk was full were gone once the app was opened again). */
const unsaved = keptStore<{ text: string; base: string }>("ore.notes-unsaved", 30 * 24 * 3600_000);

/** The queue belongs to the note, not its mounted editor. Reopening waits for the last
 * editor's writes, and preview cleanup waits before deciding whether it is empty. */
const writes = new Map<string, Promise<unknown>>();
function queueNote<T>(key: string, run: () => Promise<T>): Promise<T> {
  const next = (writes.get(key) ?? Promise.resolve()).then(run, run);
  const settled = next.catch(() => {});
  writes.set(key, settled);
  void settled.then(() => { if (writes.get(key) === settled) writes.delete(key); });
  return next;
}
export async function settleNote(key: string): Promise<boolean> {
  while (writes.has(key)) await writes.get(key);
  return !unsaved.get(key);
}

/** One note: loaded with `ore notes`, autosaved with `--set` ~800ms after the last edit, on blur,
 *  and when the view closes. */
export function useNotes(ref: NoteRef, notify: Notify, onKept?: () => void): MyNotes {
  const kept = useRef(onKept);
  kept.current = onKept;
  const key = args(ref).join(" ");
  const [text, setText] = useState<string | null>(null);
  const [dir, setDir] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const newest = useRef(0);
  const [error, setError] = useState<string | null>(null);
  /** Bumped by Try again: reruns the load below. */
  const [tries, setTries] = useState(0);
  const retry = useCallback(() => (setError(null), setTries((n) => n + 1)), []);
  const draft = useRef<string | null>(null);
  const saved = useRef<string | null>(null);
  /** The text on disk each note's draft was edited from, by note; sent as --base so the CLI merges
   *  outside changes. Kept per note: a save still in flight after he switched notes moves its own
   *  note's base on, so the save queued behind it is based on what it wrote. */
  const bases = useRef(new Map<string, string>());
  const timer = useRef(0);
  /** The note the refs above belong to: a write or load for another note never touches them. */
  const owner = useRef(key);
  /** Reads the open editor's text (NoteEditor sets it). */
  const pull = useRef<(() => string | null) | null>(null);
  /** By note: the file as it was when this run of his typing began, and as his last save left it. Leaving
   *  makes the run one step on the app's history (`checkpoint`). */
  const opened = useRef(new Map<string, string>());
  const wrote = useRef(new Map<string, string>());
  const checkpoint = useCallback((k: string, now?: string) => {
    const from = opened.current.get(k);
    const to = now ?? wrote.current.get(k);
    wrote.current.delete(k);
    if (from === undefined || to === undefined || from === to) return;
    opened.current.set(k, to);
    notify("Edited the note", "quiet", put(k, from, to), put(k, to, from));
  }, [notify]);

  /** Runs CLI writes one at a time, in order. */
  const queue = useCallback(<T,>(run: () => Promise<T>): Promise<T> => {
    return queueNote(key, run);
  }, [key]);

  const apply = useCallback((t: string) => {
    pull.current = null; // the editor showing the old text is about to be replaced
    draft.current = t;
    saved.current = t;
    bases.current.set(owner.current, t);
    // Text from outside the editor starts a new run of typing.
    opened.current.set(owner.current, t);
    wrote.current.delete(owner.current);
    setText(t);
    setVersion(++newest.current);
  }, []);

  const saveAgain = useRef<() => unknown>(() => {});
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    // The editor reports edits 200 ms after typing stops: read what it shows now, or a switch to
    // another source right after typing drops the last words (or a first line, all of it).
    const now = owner.current === key ? pull.current?.() : null;
    if (now != null && (draft.current !== null || now !== saved.current)) draft.current = now;
    const t = draft.current;
    if (t === null || t === saved.current) return settleNote(key);
    saved.current = t;
    // --base is read when the write runs, after the previous write's result has moved it on (else
    // two saves in flight merge his own first save back in as an outside change and duplicate
    // lines), also when he has switched to another note meanwhile.
    const at = () => bases.current.get(key) ?? "";
    return queue(() => oreWith<Notes & { merged: boolean }>(saving(t, at()), "notes", ...key.split(" "), "--stdin")).then(
      (r) => {
        // The toast of an earlier failure goes once his words are in the file.
        if (unsaved.get(key) && (unsaved.delete(key), true)) notify("Notes saved", "quiet", undefined, undefined, undefined, undefined, `note-save ${key}`);
        wrote.current.set(key, r.merged ? t : r.text); // his run ends in his own words, never in what was merged in
        if (r.kept_from_feed) kept.current?.();
        // What the editor shows now, as above: a key pressed in its last 200 ms is not in the draft yet, and
        // showing the merged text over it would drop those words.
        const shown = owner.current === key ? pull.current?.() : null;
        if (shown != null && shown !== t) draft.current = shown;
        // An agent or a recall changed the file meanwhile and the CLI merged it in. With no newer
        // typing, show the merged text; otherwise keep his draft and merge again on the next save.
        // A drawing open over the note stays open: showing the merged text replaces the editor under it, which
        // closed the sheet mid-stroke (real-use round 11). His draft is kept and merged again once it closes.
        if (owner.current === key && r.merged && draft.current === t && !document.querySelector(".diagram")) {
          // His typing up to here is one step, and what he types over the merged text the next: one step across
          // both would take the other writer's words back with his.
          checkpoint(key, t);
          apply(r.text);
          return true;
        }
        bases.current.set(key, r.merged ? t : r.text);
        if (owner.current === key && r.merged) saved.current = null;
        return true;
      },
      (e) => {
        if (owner.current === key && saved.current === t) saved.current = null; // retry with the next flush
        unsaved.set(key, { text: t, base: at() });
        // Try again saves what the note holds now (F999: the only way to retry was to leave the
        // note and come back, which nothing said). One toast for the note, however often it fails as he types on.
        const again = () => (owner.current === key ? void saveAgain.current() : void notify("Your words are kept. They are saved when you open that note again.", "info"));
        notify(`Notes not saved: ${errorText(e)}`, "error", undefined, undefined, again, true, `note-save ${key}`);
        return false;
      },
    );
  }, [apply, checkpoint, key, notify, queue]);
  saveAgain.current = flush;

  // Capture the editor before its passive cleanup clears pull and destroys it. This applies
  // to every source and skill note; NoteEditor also flushes when just its pane closes.
  // The step goes on the history as the editor closes, before the save lands, so it sits under anything he does next.
  const close = useCallback(() => {
    const k = key;
    const now = (owner.current === k ? pull.current?.() : null) ?? draft.current ?? undefined;
    void flush();
    if (owner.current === k) checkpoint(k, now);
  }, [key, flush, checkpoint]);
  useLayoutEffect(() => close, [close]);
  // A change about to go on the history that takes this note's home away (its skill deleted) settles it first.
  useEffect(() => {
    const settle = () => {
      const k = key;
      const now = (owner.current === k ? pull.current?.() : null) ?? draft.current ?? undefined;
      const saved = flush();
      if (owner.current === k) checkpoint(k, now);
      return saved;
    };
    openNotes.add(settle);
    return () => void openNotes.delete(settle);
  }, [key, flush, checkpoint]);

  const edit = useCallback(
    (t: string, from?: number) => {
      // Text from outside is in, and the editor it replaces reports once more before it is taken down (Milkdown waits
      // 200 ms after his last key): saved, that took the other writer's words back out of the file.
      if (from !== undefined && from !== newest.current) return;
      draft.current = t;
      setText(t);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 800);
    },
    [flush],
  );

  const append = useCallback(
    async (t: string, heading?: string, at?: number, stepless = false, written?: (on: boolean) => void) => {
      // An append returns the file's text; over a draft that isn't on disk it would replace his words.
      if (!(await flush())) return false;
      const mine = saved.current;
      try {
        const add = async () => {
          const r = await queue(() => ore<Notes>("notes", ...key.split(" "), opt("append", t), ...(heading === undefined ? [] : [opt("heading", heading)]), ...(at === undefined ? [] : [opt("at", String(at + 1))])));
          if (r.kept_from_feed) kept.current?.();
          // Typed in while it was on its way (a Dig closed over the note): his words stay, and their save merges it in.
          if (owner.current === key && (pull.current?.() ?? draft.current) === mine) apply(r.text);
          else opened.current.set(key, r.text);
          return r;
        };
        if (stepless) return !!(await add()).added;
        // The file as it is now (not what this editor last based a save on, which a merge can leave behind).
        const before = (await queue(() => ore<Notes>("notes", ...key.split(" "))).catch(() => undefined))?.text;
        // Only when the text it was added to is known is it a step: an undo from a guess would take more than it added.
        if (before === undefined) return (await add(), written?.(true), true);
        // His typing before it is a step of its own, under this one: so it goes on first, and stays (it is saved)
        // if the append then fails.
        checkpoint(key, before);
        // The step writes the file itself (--base keeps what he has typed since).
        let after: string | undefined;
        return await change(notify, {
          message: heading ? `Added “${heading}” to the note` : "Added to the note",
          kind: "quiet",
          write: async (on) => {
            if (after === undefined) after = (await add()).text;
            else await put(key, on ? after : before, on ? before : after)();
            written?.(on);
          },
        });
      } catch (e) {
        notify(errorText(e), "error");
        return false;
      }
    },
    [apply, checkpoint, flush, key, notify, queue],
  );

  const strike = useCallback(async (line: string) => {
    if (!(await flush())) return;
    const mine = saved.current;
    const before = (await queue(() => ore<Notes>("notes", ...key.split(" ")))).text;
    const lines = before.split("\n");
    const i = lines.lastIndexOf(line);
    if (i < 0) return;
    const after = lines.toSpliced(i, 1).join("\n");
    await put(key, after, before)();
    // Typed in while it was on its way: his words stay, and their save merges it in, as an append's do.
    if (owner.current === key && (pull.current?.() ?? draft.current) === mine) apply(after);
    else opened.current.set(key, after);
  }, [apply, flush, key, queue]);

  /** Copies an image beside the note: a file's path, a pasted one's bytes (base64), or one he picks. */
  const attach = useCallback(async (from?: string | { ext: string; data: string }) => {
    const picked = from ?? (await openDialog({ multiple: false, directory: false, filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg"] }] }));
    if (!picked || Array.isArray(picked)) return null;
    try {
      const args = ["notes", ...key.split(" ")];
      return (typeof picked === "string" ? await ore<{ attached: string }>(...args, opt("attach", picked)) : await oreWith<{ attached: string }>(picked.data, ...args, "--attach", "-", opt("ext", picked.ext))).attached;
    } catch (e) {
      notify(errorText(e), "error");
      return null;
    }
  }, [key, notify]);

  useEffect(() => {
    let live = true;
    // Another note: drop the last one's draft (its cleanup already saved it), or it would show
    // here, never load this one's text, and be written into this note on the next edit.
    if (owner.current !== key) {
      owner.current = key;
      draft.current = saved.current = null;
      setText(null);
      setDir(null);
      setError(null);
    }
    // Loaded behind the writes still queued (his last saves of this note, made before he switched
    // away and back), or it shows the text from before them and his next save drops them.
    queue(() => ore<Notes>("notes", ...key.split(" "))).then(
      (r) => {
        if (!live) return;
        setDir(r.dir);
        const kept = unsaved.get(key);
        if (draft.current !== null) return;
        if (!kept) return apply(r.text);
        // His last save of this note failed: show that draft and try it again.
        apply(kept.text);
        bases.current.set(key, kept.base);
        saved.current = null;
        void flush();
      },
      (e) => live && setError(`Couldn’t open this note: ${errorText(e)}`),
    );
    // A diagram linked into this note's file after its editor closed (Diagram.tsx), a chapter's recall: show the file as it
    // is now, unless he has typed since his last save, or one began while it was read (that save merges it in).
    const reread = () => {
      let was: string | null;
      return queue(() => ((was = saved.current), ore<Notes>("notes", ...key.split(" ")))).then((r) => live && saved.current === was && (pull.current?.() ?? draft.current) === was && r.text !== was && apply(r.text), () => {});
    };
    const written = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== key) return;
      void flush().then((ok) => ok && reread());
    };
    window.addEventListener("ore:note-written", written);
    // Back after time away: the note as the file has it now (the phone, `/ore`), unless he has typed since his last save.
    const outside = () => void reread();
    window.addEventListener(LIBRARY_BACK, outside);
    // Leaving (or quitting) writes what is pending; the CLI call outlives this view.
    const left = onLeave(flush);
    return () => {
      live = false;
      window.removeEventListener("ore:note-written", written);
      window.removeEventListener(LIBRARY_BACK, outside);
      left();
    };
  }, [key, tries, apply, flush, notify, queue]);

  return useMemo(
    () => ({ text, dir, error, retry, version, edit, flush, append, strike, attach, pull, close, args: key.split(" "), notify }),
    [text, dir, error, retry, version, edit, flush, append, strike, attach, close, key, notify],
  );
}

/** His note, as Markdown for another app. Read from the file, so a menu can copy one that isn't open. */
export const copyNote = (ref: NoteRef, notify: Notify) =>
  ore<Notes>("notes", ...args(ref)).then(async ({ text }) => {
    const out = noteOut(text);
    if (!out) return notify("This note is empty");
    await navigator.clipboard.writeText(out);
    notify("Note copied as Markdown");
  }).catch((e) => notify(errorText(e), "error"));

/** One part of a skill note, its heading with it. */
export const copyPart = (text: string, i: number, notify: Notify) =>
  void navigator.clipboard.writeText(noteOut(partText(text, i))).then(() => notify("Copied as Markdown"), (e) => notify(errorText(e), "error"));

/** The source note (D31) for one source. */
export const useSourceNote = (id: string, notify: Notify, onKept?: () => void) => useNotes(useMemo(() => ({ item: id }), [id]), notify, onKept);

/** A save's text and base for `ore notes --stdin`: as arguments, a long note's save failed (Linux takes none over 128 KB,
 *  macOS 1 MB in all: F929). */
const saving = (set: string, base: string) => JSON.stringify({ set, base });

/** The note's file was written outside its editor: the open copy saves what he has typed since, then shows the file. */
export const noteWritten = (key: string) => void window.dispatchEvent(new CustomEvent("ore:note-written", { detail: key }));

/** Sets a note's file to `text`, keeping what changed since `base` (an agent, his own typing elsewhere), then
 *  says so, so whichever copy of the note is open then reads it again: a step on the history. */
const put = (key: string, text: string, base: string) => () =>
  queueNote(key, () => oreWith(saving(text, base), "notes", ...key.split(" "), "--stdin")).then(() => noteWritten(key));

type EditorProps = {
  notes: MyNotes;
  editorRef: RefObject<NoteEditorHandle | null>;
  targets: LinkTarget[];
  onOpen: (t: Omit<LinkTarget, "title">) => void;
  placeholder: string;
  /** What VoiceOver calls the note ("Source note", "Skill note"). */
  label: string;
  /** Keeps the caret for when this note opens again (NoteEditor's `place`). */
  place?: string;
  /** Keeps its folds alone (NoteEditor's `folds`). */
  folds?: string;
};

/** The block editor over a loaded note; reloads when text arrives from outside it. */
export function NoteBody({ notes, editorRef, targets, onOpen, placeholder, label, place, folds }: EditorProps) {
  // Its pane closing (Collected, the side panel shut) closes the editor and its own ⌘Z history.
  const close = useRef(notes.close);
  close.current = notes.close;
  useEffect(() => () => close.current(), []);
  if (notes.error)
    return (
      <div className="empty-state err" role="alert">
        <p>{notes.error}</p>
        <button className="pill-btn" onClick={notes.retry}>
          Try again
        </button>
      </div>
    );
  if (notes.text === null || notes.dir === null) return <div className="note-editor" />;
  return (
    <NoteEditor
      key={notes.version}
      ref={editorRef}
      text={notes.text}
      dir={notes.dir}
      onChange={(t) => notes.edit(t, notes.version)}
      onBlur={() => void notes.flush()}
      pull={notes.pull}
      targets={targets}
      onOpen={onOpen}
      onAttach={notes.attach}
      noteArgs={notes.args}
      notify={notes.notify}
      placeholder={placeholder}
      label={label}
      place={place}
      folds={folds}
    />
  );
}

/** "Linked from" (D39): lines in other notes that link to this source or skill. */
export function LinkedFrom({ target, onOpen }: { target: NoteRef; /** `note`: the row is his writing in that note, so where it goes is the note (the phone opens it; Codex UX sweep 9). */ onOpen: (t: Omit<LinkTarget, "title">, note?: boolean) => void }) {
  const [links, setLinks] = useState<Backlink[]>([]);
  const peek = usePeek(onOpen);
  const key = args(target).join(" ");
  // Read again when the library changes too: a linking skill renamed or deleted from the sidebar (Codex sweep 5).
  const changes = useLibraryChanges();
  useEffect(() => {
    let live = true;
    ore<Backlink[]>("backlinks", ...key.split(" ")).then(
      (r) => live && setLinks(r),
      () => live && setLinks([]),
    );
    return () => {
      live = false;
    };
  }, [key, changes]);
  if (!links.length) return null;
  return (
    <section className="linked-from" aria-label="Linked from">
      <h3>Linked from</h3>
      {links.map((l, i) => (
        <button key={i} className="backlink" onClick={() => (peek.close(), onOpen(l.from, true))} onPointerEnter={(e) => peek.hover(e.currentTarget, l.from)} onPointerLeave={peek.leave}>
          <span className="from">
            {l.from.kind === "skill" ? `${l.from.title} notes` : l.from.title}
            {l.heading && <span className="sub"> › {l.heading}</span>}
          </span>
          <span className="line">{l.line}</span>
        </button>
      ))}
      {peek.view}
    </section>
  );
}

const NOTE_WIDTH = 380;

/** How much wider than its 216 px default the shown sidebar is (0 while hidden). A right-hand panel's max gives
 *  that much back, so the reader column never gets less than it had with the sidebar at 216 (D193). */
let sidebarExtra = 0;
const extraListeners = new Set<() => void>();
const onExtra = (f: () => void) => (extraListeners.add(f), () => void extraListeners.delete(f));
export function setSidebarShown(width: number) {
  const extra = Math.max(0, width - 216);
  if (extra === sidebarExtra) return;
  sidebarExtra = extra;
  for (const f of extraListeners) f();
}

/** A panel's width, dragged on its divider between `min` and `share` of the window (at most `cap`),
 *  remembered under `key`; double-click resets it (D44). A right-hand panel is measured from its right
 *  edge and gives back what a wider sidebar takes; the sidebar (`left`) from the window's left. The width
 *  he chose is kept: a narrow window only clamps what is shown, so it comes back when the window widens. */
/** How far under its narrowest a panel's edge is dragged before letting go folds the panel away (D304):
 *  half its narrowest, as VS Code and Linear fold a sidebar. */
export const foldsAt = (min: number) => min / 2;

export function useSideWidth(key: string, initial: number, min = 280, { left = false, share = 0.6, cap = Infinity, fold }: { left?: boolean; share?: number; cap?: number; /** Dragged past its narrowest and let go: the panel closes, keeping the width it had. */ fold?: () => void } = {}) {
  const [vw, setVw] = useState(() => window.innerWidth);
  const extra = useSyncExternalStore(onExtra, () => (left ? 0 : sidebarExtra));
  // 8px less for a panel on the right: the main panel stands that far in from the window's edge (D448).
  const clamp = (w: number) => clampSide(w, vw, { min, share, cap, less: extra + (left ? 0 : 8) });
  const [width, setWidth] = useState(() => {
    const w = Number(load(key));
    return Number.isFinite(w) && w > 0 ? w : initial;
  });
  const [dragging, setDragging] = useState(false);
  /** The drag is past where letting go folds the panel: it shows dimmed at its narrowest until then. */
  const [folding, setFolding] = useState(false);
  const onFold = useRef(fold);
  onFold.current = fold;

  useEffect(() => {
    const fit = () => setVw(window.innerWidth);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const right = e.currentTarget.parentElement!.getBoundingClientRect().right;
    const before = width;
    let w = width;
    let past = false;
    setDragging(true);
    resizeDrag(e, {
      move: (m) => {
        const raw = left ? m.clientX : right - m.clientX;
        past = !!onFold.current && raw < foldsAt(min);
        setFolding(past);
        setWidth((w = clamp(raw)));
      },
      end: (ev) => {
        setDragging(false);
        setFolding(false);
        if (ev && past) {
          // Folded: it opens again at the width it had before this drag.
          setWidth(before);
          onFold.current?.();
        } else if (ev) save(key, String(w));
        else setWidth(before);
      },
    });
  };
  const onDoubleClick = () => {
    setWidth(initial);
    save(key, String(initial));
  };
  return { width: clamp(width), dragging, folding, divider: { onPointerDown, onDoubleClick } };
}

/** The source note (D31, D44) as the right half of a split screen: the divider drags to resize,
 *  double-click resets it, and the width is remembered. His writing only (D34.2). */
export type SideTab = "note" | "questions" | "original";

/** The panel's empty frame at its remembered width, while the source it belongs to is still being read:
 *  the title beside it then stands where it will stay, instead of sliding left when the panel arrives. */
export function SidePanelFrame() {
  const { width } = useSideWidth("ore.notewidth", NOTE_WIDTH);
  return <aside className="mynotes" aria-hidden="true" style={{ width }} />;
}

/** The reader's right panel: one panel, two tabs (D75), like Notion's side peek. N opens the source
 *  note, C what he collected (Q too, at his questions); the same key again closes the panel. The toggle at the
 *  window's top right (⌥⌘S) shows or hides it. Resizable, width remembered. */
export function SidePanel({ away, tab, onTab, onFold, original, tool, bar, bodyRef, onBodyMouseDown, children }: { /** Its edge dragged past its narrowest: close the panel. */ onFold?: () => void; /** The phone's note page, slid off-screen beside the source: out of reach until it comes back. */ away?: boolean; tab: SideTab; onTab: (t: SideTab) => void; /** The source is a PDF: its own pages get a tab (D202). */ original?: boolean; /** At the right of the tabs: the open tab's own control (Collected's filter, D219). */ tool?: ReactNode; /** A full-width row under the tabs: that control's field. */ bar?: ReactNode; bodyRef?: RefObject<HTMLDivElement | null>; onBodyMouseDown?: (e: ReactMouseEvent) => void; children: ReactNode }) {
  const { width, dragging, folding, divider } = useSideWidth("ore.notewidth", NOTE_WIDTH, undefined, { fold: onFold });
  return (
    <aside className={`mynotes${dragging ? " dragging" : ""}${folding ? " folding" : ""}`} inert={away} aria-label={tab === "note" ? "Source note" : tab === "original" ? "Original" : "Collected"} style={{ width }}>
      <Hint text="Drag to resize or hide · double-click to reset" side="left">
        <div
          className="divider"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize the side panel"
          {...divider}
        />
      </Hint>
      <Tabs.Root value={tab} onValueChange={(v) => onTab(v as SideTab)} className="side-tabs-root">
        <div className="mynotes-head">
          {/* An arrow opens the tab it lands on, as a skill's tabs do (Tyler 2026-12-14). Read here on the way down:
              a Hint stops the focus event Radix would open the tab on. */}
          <Tabs.List className="side-tabs" aria-label="Side panel" onFocus={toOpenTab} onFocusCapture={(e) => { const to = (e.target as HTMLElement).dataset.tab; if (to && to !== tab) onTab(to as SideTab); }}>
            <Hint text="Source note" keys="notes">
              <Tabs.Trigger value="note" data-tab="note" data-tone="note"><NoteIcon className="card-icon" size={12} aria-hidden="true" />Source note</Tabs.Trigger>
            </Hint>
            <Hint text="Your highlights, key points and questions from this source" keys="collected">
              <Tabs.Trigger value="questions" data-tab="questions" data-tone="read"><CollectedIcon className="card-icon" size={12} aria-hidden="true" />Collected</Tabs.Trigger>
            </Hint>
            {original && (
              <Hint text="The original’s own page or slide, beside the text you are reading">
                <Tabs.Trigger value="original" data-tab="original"><PageIcon className="card-icon" size={12} aria-hidden="true" />Original</Tabs.Trigger>
              </Hint>
            )}
          </Tabs.List>
          {tool}
        </div>
        {bar}
        {/* A box for each tab: one shared by them opened Collected where the note was scrolled to. */}
        <Tabs.Content key={tab} ref={bodyRef} value={tab} className="mynotes-text" tabIndex={-1} onMouseDown={onBodyMouseDown}>
          {children}
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  );
}

/** The source note tab: his note on this source, then what links to it. It keeps where it was scrolled and its
 *  caret, by source, for coming back from Collected, the docked tutor or another source (and a relaunch, for the scroll). */
export function SourceNoteBody({ id, notes, editorRef, targets, onOpen, tail, scroller }: Omit<EditorProps, "placeholder" | "label" | "place" | "folds"> & { id: string; tail?: ReactNode; scroller: RefObject<HTMLDivElement | null> }) {
  const target = useMemo(() => ({ item: id }), [id]);
  const key = `ore.sourcenote.scroll.${id}`;
  const loaded = notes.text !== null;
  /** True until the saved place is put back: scrolls before then (the panel changing what it holds) aren't his. */
  const restoring = useRef(true);
  const mark = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const keep = () => !restoring.current && save(key, String(Math.round(el.scrollTop)));
    el.addEventListener("scroll", keep);
    return () => el.removeEventListener("scroll", keep);
  }, [key, scroller]);
  // Text from outside the editor (a saved recall, ⌘Z) draws it anew, empty for a few frames: his place is put back.
  // Feedback standing under the note waits out of sight till then: the note came in above it and pushed its × from
  // under his press (F3254).
  useLayoutEffect(() => {
    restoring.current = true;
    mark.current!.dataset.settling = "";
  }, [notes.version, key]);
  useEffect(() => {
    const el = scroller.current;
    if (!loaded || !el) return;
    const want = Number(load(key) ?? 0) || 0;
    // The editor lays out over a few frames: set it until the panel is tall enough to hold it. The frames count from
    // when it is drawn: on a busy machine that alone took over a second, and the note opened at its top.
    const since = performance.now();
    // 60 frames and a second of trying at least, from when the note is drawn: 60 frames alone is half that at 120 Hz.
    let n = 0, first = 0;
    const trying = () => (first ||= performance.now(), ++n < 60 || performance.now() - first < 1000);
    let raf = 0;
    let stood = -1;
    const stop = () => {
      restoring.current = false;
      // A scroll in the last frame before this was his, and `keep` let it pass as ours.
      if (stood >= 0 && Math.abs(el.scrollTop - stood) > 1) save(key, String(Math.round(el.scrollTop)));
      delete mark.current?.dataset.settling;
    };
    const drawn = () => !notes.text?.trim() || !!el.querySelector(".ProseMirror")?.textContent;
    const put = () => {
      // A chapter's prompts opened with the note: their place wins (NoteEditor's `scaffold`).
      if (el.querySelector(".ghost")) return stop();
      // So does the feedback he asked for on a recall, under the note: it was put out of sight as it came.
      const asked = el.querySelector(".chapter-fb[data-asked]");
      if (asked) {
        asked.scrollIntoView({ block: "nearest" });
        return void (raf = requestAnimationFrame(trying() ? put : stop));
      }
      el.scrollTop = want;
      stood = el.scrollTop;
      if (drawn() ? Math.abs(el.scrollTop - want) > 1 && trying() : performance.now() - since < 15_000) raf = requestAnimationFrame(put);
      else raf = requestAnimationFrame(stop);
    };
    // He scrolls first: his place wins.
    const mine = () => (cancelAnimationFrame(raf), stop());
    const off = onHisScroll(el, mine);
    put();
    return () => (cancelAnimationFrame(raf), off());
  }, [loaded, key, scroller, notes.version]);
  return (
    <>
      {/* First, not round the feedback: the highlight popup measures the panel's last child to stay off his words. */}
      <i ref={mark} hidden />
      <NoteBody notes={notes} editorRef={editorRef} targets={targets} onOpen={onOpen} place={`item:${id}`} label="Source note" placeholder={`The big idea, and what it connects to…${PHONE ? "" : " / for blocks, [[ to link."}`} />
      {tail}
      <LinkedFrom target={target} onOpen={onOpen} />
    </>
  );
}

/** A press on a note's empty space puts the caret there (Notion): below the text on a new line at the end, beside a
 *  line at that line. The whole panel is the note, not just its first line. Presses on the text, a link or a control are left to them. */
export const clickBelow = (editorRef: RefObject<NoteEditorHandle | null>) => (e: ReactMouseEvent) => {
  const t = e.target as HTMLElement;
  if (e.button !== 0 || !(t === e.currentTarget || t.classList.contains("note-editor"))) return;
  e.preventDefault();
  e.stopPropagation(); // the skill note's card sits in its column, and both listen
  editorRef.current?.focusEnd({ x: e.clientX, y: e.clientY });
};
