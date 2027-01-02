import { onlyThisOne } from "../../../packages/core/src/ai/only-this-one";
import { MARKS, hasMark, marksOf, markText, withMarks, withMarkText, type Mark } from "../../../packages/core/src/marks";
import { Stale } from "./history";
import { opt, whileOut, type Annotation, type Intent } from "./ore";
import { errorText, inOrder, wakeOnLanding, type Notify, onLeave } from "./util";

/** A source's highlights read again from the library (a wake after a write elsewhere), merged with what is on
 *  screen: the library's list, but for what he did here that it doesn't know yet.
 *  - A highlight still being made (a `pending-` stand-in) stays; `saved` maps a stand-in whose save has landed to
 *    its id, so it isn't listed twice.
 *  - A highlight with a write of his in flight (`busy`) is as he has it: his copy wins over the library's older
 *    one, one he removed stays gone, one he brought back with ⌘Z stays.
 *  - A highlight with a save or a change of his that landed after this read was asked for (`recent`) is as he has
 *    it too, there or gone: the read is older than what he did, so it doesn't have the highlight, or has the
 *    passage it held before it grew, its old type, or one he has removed. */
export function mergeAnns(server: Annotation[], local: Annotation[], busy: ReadonlySet<string>, saved: ReadonlyMap<string, string> = new Map(), recent: ReadonlySet<string> = new Set()): Annotation[] {
  const mine = new Map(local.map((a) => [a.id, a]));
  const his = (id: string) => busy.has(id) || recent.has(id);
  const out = server.flatMap((a) => (!his(a.id) ? [a] : mine.has(a.id) ? [mine.get(a.id)!] : []));
  const have = new Set(server.map((a) => a.id));
  for (const a of local) if (a.id.startsWith("pending-") ? !have.has(saved.get(a.id) ?? "") : !have.has(a.id) && his(a.id)) out.push(a);
  return out;
}

export const FIELDS = ["keep", "question", "apply"] as const;
export type Field = typeof FIELDS[number];
export const draftKey = (id: string, field: Field) => field === "keep" ? id : `${id}:${field}`;

function marked(a: Annotation, mark: Mark, enabled: boolean) {
  const before = marksOf(a);
  return withMarks(a, enabled ? [...before, mark] : before.filter((m) => m !== mark));
}

/** The one colour a highlight's passage takes: its mark's, or the plain one's when it has none or several. */
export const tintOf = (marks: readonly Mark[]): Intent => (marks.length === 1 ? marks[0]! : "keep");
/** Its marks once `intent` is turned on or off, as `setIntent` leaves them. */
export const marksAfter = (a: Annotation, intent: Intent, on: boolean): Mark[] => (intent !== "keep" ? marksOf(marked(a, intent, on)) : on ? [] : marksOf(a));

/** Apply only what changed during the first save. A selection that extends an older passage
 *  inherits its other marks, writing and history even if he typed before its id came back. */
function pendingEdits(saved: Annotation, draft: Annotation, row: Annotation) {
  const resized = draft.start !== row.start || draft.exact !== row.exact;
  let a = resized ? { ...saved, exact: row.exact, start: row.start, end: row.end } : saved;
  for (const mark of MARKS) {
    if (hasMark(draft, mark) || hasMark(row, mark)) a = marked(a, mark, hasMark(row, mark));
  }
  for (const field of FIELDS) {
    if (markText(draft, field) !== markText(row, field)) a = withMarkText(a, field, markText(row, field));
  }
  return a;
}

/** A passage's words and where they start; `anchor`, as the library read it, goes with that place alone. */
type Place = Pick<Annotation, "exact" | "start"> & Partial<Pick<Annotation, "anchor">>;
const placed = (a: Annotation, { exact, start, anchor }: Place): Annotation => ({ ...a, exact, start, end: start + exact.length, anchor });

export type Highlights = ReturnType<typeof highlights>;

/** One source's highlights as the Reader holds them: the list on screen, which of them are still being written,
 *  and every change he makes to one (made, typed, noted, removed, brought back), each shown at once, on the history
 *  before its write, written in his order and put back if the write fails. A new highlight shows under a stand-in
 *  id (`pending-…`) and takes the library's id when its save lands, so until the page has drawn that swap either
 *  id may name it: every lookup here answers to both. The Reader keeps only what is the page's (where each
 *  highlight sits, its popup), and is told when one leaves or returns (`page`). */
export function highlights(io: {
  /** An `ore` command. */
  run: <T>(...args: string[]) => Promise<T>;
  /** The list changed: draw it. */
  show: (list: Annotation[]) => void;
  /** A write to a highlight has settled, saved or not. */
  landed: () => void;
  notify: Notify;
  /** A mark's name, for the history ("Added Key point"). */
  label: (intent: Intent) => string;
  /** Where highlight `id` sits on the page, the Reader's: `off` as it leaves the list (its place is kept aside and
   *  its popup closes), `on` as it comes back; `moved` when it covers other words than when it left. */
  page: (id: string) => { off: () => void; on: (moved: boolean) => void };
  /** A note he typed whose save failed, kept for the next time its highlight opens. */
  unsaved: { get: (id: string) => { note: string } | undefined; set: (id: string, v: { note: string; was: string }) => void; delete: (id: string) => void };
}) {
  let list: Annotation[] = [];
  /** A stand-in → the save that will give its id. */
  const making = new Map<string, Promise<Annotation>>();
  /** Highlights he already had that he selected words of again. */
  const there = new Set<string>();
  /** Selections made only to point, on their way out: a new highlight waits for them, so the library never gives one
   *  of them back as its own. */
  const leaving = new Set<Promise<unknown>>();
  /** A note refused while its highlight was off the list: what the library still holds there. */
  const refused = new Map<string, string>();
  /** A stand-in → the id its save came back with, from the moment it lands. */
  const saved = new Map<string, string>();
  /** Highlights with a write of his still saving: a read again keeps his copy of them. */
  const busy = new Map<string, number>();
  /** His changes still saving, from his action (a type or note waits for its highlight's save first). */
  const writing = new Set<Promise<unknown>>();
  /** Each new highlight's step on the history, to take off when he drops a fresh one before it counts. */
  const steps = new Map<string, () => void>();
  /** Saves of new highlights that have landed, counted, and each one's number: a read of the library asked for
   *  before a save landed is older than that highlight. */
  let landings = 0;
  const landedAt = new Map<string, number>();

  const idOf = (id: string) => saved.get(id) ?? id;
  let editNumber = 0;
  type Edit = "span" | Mark | `text:${Field}`;
  const edits = new Map<string, Partial<Record<Edit, number>>>();
  const editing = (id: string, field: Edit) => {
    const n = ++editNumber;
    const key = idOf(id);
    edits.set(key, { ...edits.get(key), [field]: n });
    return () => edits.get(idOf(id))?.[field] === n;
  };
  /** What each mark and text with an edit out holds in the library, as far as this screen knows. A refused edit goes
   *  back to it, and so does the Undo of the one after it, never to words or a mark that were not saved. */
  type Base<T> = { saved: T; seen?: T; out: number };
  const bases = new Map<string, Base<unknown>>();
  const baseOf = <T,>(id: string, field: Edit, shown: T): Base<T> => {
    const key = `${idOf(id)} ${field}`;
    const b = (bases.get(key) ?? { saved: shown, out: 0 }) as Base<T>;
    b.out++;
    bases.set(key, b);
    return b;
  };
  const settledBase = (b: Base<unknown>) => {
    if (--b.out) return;
    for (const [key, x] of bases) if (x === b) bases.delete(key);
  };
  const savedAs = (tmp: string, id: string) => {
    const a = edits.get(tmp), b = edits.get(id);
    if (a) {
      const merged = { ...b };
      for (const key of Object.keys(a) as (keyof typeof a)[]) merged[key] = Math.max(a[key]!, b?.[key] ?? 0);
      edits.set(id, merged);
    }
    if (tmp !== id) edits.delete(tmp);
    // His edits still out go on from the same last saved values under the new id.
    for (const [key, b] of bases) if (tmp !== id && key.startsWith(`${tmp} `)) {
      bases.delete(key);
      const as = `${id} ${key.slice(tmp.length + 1)}`;
      if (!bases.has(as)) bases.set(as, b);
    }
    saved.set(tmp, id);
  };
  const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && idOf(a) === idOf(b);
  const find = (id: string | null | undefined) => (id ? list.find((a) => same(a.id, id)) : undefined);
  const set = (next: Annotation[] | ((list: Annotation[]) => Annotation[])) => {
    list = typeof next === "function" ? next(list) : next;
    io.show(list);
  };
  const realId = async (id: string) => {
    const wait = making.get(id);
    return wait ? (await wait).id : id;
  };
  const track = <T,>(p: Promise<T>) => {
    const settled = p.then(() => {}, () => {});
    writing.add(settled);
    void settled.then(() => writing.delete(settled));
    return p;
  };
  /** `ore annotate`, one write at a time per highlight: quick changes and their ⌘Z land in the order he made
   *  them, never an older one last. A screen opened while it saves (he closes the popup and goes to the skill page
   *  at once) has read the library without it: once it lands, those screens read again (`wake`, taken at his
   *  action, before any wait). */
  const annotateWaking = <T = unknown,>(wake: (write: Promise<unknown>) => void, id: string, args: string[] | (() => string[])) => {
    busy.set(id, (busy.get(id) ?? 0) + 1);
    const write = inOrder(`annotate ${id}`, () => io.run<T>("annotate", id, ...(typeof args === "function" ? args() : args))); // read at its turn: what the one before left
    void track(write).catch(() => {});
    const landed = () => {
      const n = (busy.get(id) ?? 1) - 1;
      if (n) busy.set(id, n);
      else busy.delete(id);
      io.landed();
    };
    write.then(landed, landed);
    void write.then(() => landedAt.set(id, ++landings), () => {}); // an older read still out doesn't know it
    wake(write);
    return write;
  };
  const annotate = <T = unknown,>(id: string, ...args: string[]) => annotateWaking<T>(wakeOnLanding(), id, args);

  /** Takes a saved highlight away and brings it back, as one step of the history (⌘Z, ⇧⌘Z); what comes back is the
   *  highlight as the library had it when it went, its marks and note included, changed on another screen or not. */
  function step(rid: string, seed?: Annotation) {
    let ann: Annotation | undefined = seed;
    let moved = false;
    const page = io.page(rid);
    const drop = () => {
      ann = list.find((a) => a.id === rid) ?? ann;
      page.off();
      set((l) => l.filter((a) => a.id !== rid));
    };
    const restore = () => {
      page.on(moved);
      moved = false;
      if (ann) set((l) => (l.some((a) => a.id === rid) ? l : [...l, ann!]));
    };
    // Brought back whole, type and note too: a note changed while it was gone (an older step of the history
    // run meanwhile) comes back as it was when it went.
    const whole = () => (ann ? ["--status", ann.status, opt("marks", marksOf(ann).join(",")), "--field", "keep", opt("note", markText(ann, "keep"))] : ["--status", "open"]);
    const erase = () => annotate<Annotation>(rid, "--status", "deleted").then((r) => {
      if (!r?.had) return;
      const { had } = r, on = ann;
      moved = !!on && (on.exact !== had.exact || on.start !== had.start);
      // Removed on another screen first, it comes back as it was here, never as removed. Its place in the text is this screen's to know.
      ann = { ...had, status: had.status === "deleted" ? on?.status ?? "open" : had.status, ...(!moved && on?.anchor && { anchor: on.anchor }) };
    });
    return {
      drop,
      restore,
      erase,
      // Both return the write: one that fails rolls back here, and the history says why (history.ts).
      remove: () => {
        drop();
        return erase().catch((e) => {
          restore();
          throw e;
        });
      },
      bring: () => {
        restore();
        return annotate(rid, ...whole()).catch((e) => {
          drop();
          throw e;
        });
      },
    };
  }

  /** Toggle just one mark. Only the plain-highlight shortcut replaces the whole set. */
  function setIntent(id: string, intent: Intent, enabled = true, taken?: (back: () => void) => void): Promise<void> {
    const before = find(id);
    if (!before) return Promise.resolve();
    // Before this change: as he saw it, then as saved once its turn comes (an edit before it may have been refused).
    let was = hasMark(before, intent), prior = marksOf(before);
    const change = (want: () => boolean, undoable = false): Promise<void> => track((async () => {
      let on = want();
      const wake = wakeOnLanding();
      const old = find(id);
      if (!old) return;
      const affected: readonly Mark[] = intent === "keep" ? MARKS : [intent];
      const checks = affected.map((mark) => ({ mark, current: editing(id, mark), base: baseOf(id, mark, hasMark(old, mark)) }));
      const apply = (a: Annotation) => intent === "keep" ? withMarks(a, on ? [] : prior) : marked(a, intent, on);
      set((l) => l.map((a) => same(a.id, id) ? apply(a) : a));
      const args = () => {
        if (undoable) {
          prior = [...prior.filter((m) => !affected.includes(m)), ...checks.filter((c) => c.base.saved).map((c) => c.mark)];
          was = intent === "keep" ? !prior.length : prior.includes(intent);
          if (was === on) forget?.();
        }
        on = want();
        return intent === "keep" ? [opt("marks", on ? "" : prior.join(","))] : ["--mark", intent, "--enabled", String(on)];
      };
      const undo = () => change(() => was);
      // A step even when it shows no change, if the edit before it may yet be refused: its turn takes a needless one off.
      const forget = undoable && (was !== on || checks.some(({ base }) => base.saved !== (intent === "keep" ? !on : on) && base.out > 1)) ? io.notify(intent === "keep" ? "Cleared highlight marks" : `${on ? "Added" : "Removed"} ${io.label(intent)}`, "quiet", undo, () => change(() => enabled)) : undefined;
      if (forget) taken?.(() => { forget(); void undo().catch((e) => io.notify(errorText(e), "error")); });
      try {
        await annotateWaking(wake, await realId(id), args);
        for (const { mark, base } of checks) base.saved = intent === "keep" ? !on && prior.includes(mark) : on;
        // What was sent, read at its turn, can differ from what this showed when he pressed: an edit before it was refused.
        set((l) => l.map((a) => (same(a.id, id) ? checks.reduce((m, { mark, current, base }) => (current() ? marked(m, mark, base.saved) : m), a) : a)));
      } catch (e) {
        forget?.();
        set((l) => l.map((a) => {
          if (!same(a.id, id)) return a;
          for (const { mark, current, base } of checks) if (current()) a = marked(a, mark, base.saved);
          return a;
        }));
        if (!undoable) throw e;
        io.notify(errorText(e), "error");
      } finally {
        for (const { base } of checks) settledBase(base);
      }
    })());
    return change(() => enabled, true);
  }

  /** `expect`: from the history, the note the step left; one changed since (a restore from the library's history,
   *  read in) is left as it is and the step says so (history recovery pass, app-01). */
  function setNote(id: string, note: string, field: Field = "keep", undoable = true, expect?: string): Promise<void> {
    return track((async () => {
      const wake = wakeOnLanding();
      const current = editing(id, `text:${field}`);
      const before = find(id);
      let was = before ? markText(before, field) : "";
      const typed = io.unsaved.get(draftKey(id, field))?.note;
      /** What he has typed in the field since this save went out (the popup opened again). */
      const newer = (of: string) => {
        const now = io.unsaved.get(draftKey(of, field))?.note;
        return now === typed ? undefined : now;
      };
      const name = field === "keep" ? "note" : field === "question" ? "question" : "plan";
      if (expect !== undefined && was !== expect) throw new Stale(`Left as it is: the ${name} was changed since`);
      const base = baseOf(id, `text:${field}`, was);
      set((l) => l.map((a) => (same(a.id, id) ? withMarkText(a, field, note) : a)));
      let rid = id;
      const write = whileOut((async () => {
        rid = await realId(id);
        // What this screen last read goes with it: a note changed in another window since is kept above his words,
        // never written over (the library is read again only after a while away; real-use round 9).
        const r = await annotateWaking<Annotation & { merged?: boolean }>(wake, rid, () => {
          was = base.saved;
          return ["--field", field, opt("note", note), opt("note-was", base.seen ?? was)];
        });
        base.saved = r?.merged ? markText(r, field) : note;
        // Words from elsewhere kept above his: an edit already typed over his own hasn't seen them, so they stay again.
        base.seen = r?.merged ? note : undefined;
        if (!r?.merged) return;
        if (current()) set((l) => l.map((a) => (same(a.id, id) ? withMarkText(a, field, markText(r, field)) : a)));
        if (note) io.notify(`The ${name} changed elsewhere while you typed. Both are kept.`, "info");
      })());
      // Register when he types, before a later Remove or edit can overtake this step.
      const forget = undoable ? io.notify(note ? `Highlight ${name} saved` : `Removed the highlight ${name}`, "quiet", () => setNote(rid, was, field, false, note), () => setNote(rid, note, field, false, was)) : undefined;
      forget?.hold(write);
      try {
        await write;
        if (current() && newer(rid) === undefined) io.unsaved.delete(draftKey(rid, field));
      } catch (e) {
        forget?.();
        if (current()) set((l) => l.map((a) => (same(a.id, id) ? withMarkText(a, field, base.saved) : a)));
        if (current() && !find(id)) refused.set(draftKey(rid, field), base.saved);
        // From the history (undo or redo): it puts the step back and says why.
        if (!undoable) throw e;
        if (current()) io.unsaved.set(draftKey(rid, field), { note: newer(rid) ?? note, was: base.saved });
        io.notify(`${errorText(e)}${current() ? ` Your ${name} is kept: open the highlight to save it again.` : ""}`, "error");
      } finally {
        settledBase(base);
      }
    })());
  }

  /** One history step for a resized passage and any mark added by the same shortcut, or the question asked with it.
   * Only those change, so later edits to other marks survive both directions. */
  function spanStep(id: string, from: Place, to: Place, moved?: (on: boolean) => void, added?: Mark, asked?: { from: string; to: string }) {
    const resized = from.start !== to.start || from.exact !== to.exact;
    const show = (on: boolean) => {
      set((l) => l.map((a) => {
        if (a.id !== id) return a;
        if (added) a = marked(a, added, on);
        if (asked) a = withMarkText(a, "question", on ? asked.to : asked.from);
        return resized ? placed(a, on ? to : from) : a;
      }));
      if (resized) moved?.(on);
    };
    const go = async (on: boolean) => {
      const now = asked && find(id);
      if (now && markText(now, "question") !== (on ? asked.from : asked.to)) throw new Stale("Left as it is: the question was changed since");
      show(on);
      const { start, exact } = on ? to : from;
      const args = resized ? [opt("exact", exact), "--start", String(start)] : [];
      if (added) args.push("--mark", added, "--enabled", String(on));
      if (asked) args.push("--field", "question", opt("note", on ? asked.to : asked.from), opt("if-note", on ? asked.from : asked.to));
      const r = await annotate<Annotation & { stands?: true }>(id, ...args).catch((e) => { show(!on); throw e; });
      if (!r?.stands) return r;
      // Reworded on another screen, which this one hadn't read: that question stands, and shows here too.
      show(!on);
      // Just the question: an edit of his may be on its way, and the next read brings whatever else changed.
      set((l) => l.map((a) => (a.id === id ? withMarkText(marked(a, "question", hasMark(r, "question")), "question", markText(r, "question")) : a)));
      throw new Stale("Left as it is: the question was changed since");
    };
    return { remove: () => go(false), bring: () => go(true) };
  }

  async function remove(rid: string, undoable: boolean) {
    const made = making.get(rid);
    // Words he marked over a pointed selection, still saving, may come back as that one: then it is his to keep.
    const others = undoable ? [] : [...making].filter(([tmp]) => !saved.has(tmp) && tmp !== rid).map(([, save]) => save);
    if (made) {
      try {
        rid = (await made).id; // still saving: removed under its saved id, once it has one
      } catch {
        return; // never saved: its draft is already off the list
      }
      if (!list.some((a) => a.id === rid)) return; // gone meanwhile: a second Remove, or ⌘Z took it back
    }
    if (!undoable) {
      if (others.length) {
        await Promise.allSettled(others);
        const now = find(rid);
        if (!now || marksOf(now).length || FIELDS.some((f) => markText(now, f)?.trim())) return; // gone, or his by now
      }
      if (there.has(rid)) return; // the words were part of a highlight he has: that one stays, its note too
      steps.get(rid)?.();
    }
    for (const field of FIELDS) refused.delete(draftKey(rid, field));
    const s = step(rid);
    s.drop();
    const write = s.erase();
    if (undoable) io.notify("Highlight removed", "info", s.bring, s.remove).hold(write);
    try {
      await write;
    } catch (e) {
      io.notify(errorText(e), "error");
      s.restore();
      for (const field of FIELDS) {
        const was = refused.get(draftKey(rid, field));
        if (was !== undefined) set((l) => l.map((a) => (a.id === rid ? withMarkText(a, field, was) : a)));
      }
    }
  }

  return {
    spanStep,
    /** An edge he let go: shown and on the history at once, even while a stand-in waits for its id; Undo waits for
     *  the write. `moved` paints a span on the page: the one Undo or Redo brings, or with `failed` the last one saved,
     *  which a refused move goes back to, never to an edge that was itself refused. */
    async resize<S extends Place>(id: string, from: S, to: S, moved: (at: S, failed?: true) => void) {
      from = { ...from, anchor: find(id)?.anchor };
      const current = editing(id, "span"), base = baseOf<S>(id, "span", from);
      let before = from;
      const show = (at: S) => set((l) => l.map((a) => same(a.id, id) ? placed(a, at) : a));
      show(to);
      const wake = wakeOnLanding();
      const write = track(realId(id).then((rid) => annotateWaking(wake, rid, [opt("exact", to.exact), "--start", String(to.start)])));
      const step = () => spanStep(idOf(id), before, to, (on) => moved(on ? to : before));
      const forget = io.notify("Moved the highlight’s edge", "quiet", () => step().remove(), () => step().bring());
      forget.hold(write);
      try {
        await write;
        before = base.saved;
        base.saved = to;
      } catch (e) {
        forget();
        if (current()) {
          show(base.saved);
          moved(base.saved, true);
        }
        throw e;
      } finally {
        settledBase(base);
      }
    },
    /** The highlights on screen. */
    list: () => list,
    set,
    /** A highlight's id as the library knows it: a stand-in whose save has landed is its saved id. */
    idOf,
    /** Whether two ids name one highlight. */
    same,
    /** The highlight on screen under either of its ids. */
    find,
    /** The library's id for a highlight, once its save has landed; rejects when the save failed. */
    realId,
    /** Once every change of his has been written, the ones started meanwhile too. */
    async allSaved() {
      while (writing.size) await Promise.all([...writing]);
    },
    annotate,
    step,
    /** A stand-in id for a highlight about to be made. */
    standIn: () => `pending-${Date.now()}`,
    /** A new highlight (D15): `draft` shows at once under its stand-in id while `args` (`ore highlight …`) saves
     *  it, and its step is on the history from the start, so a ⌘Z right after the drag takes this highlight back,
     *  not the step before it; the step acts on the saved highlight once the write is back. The core gives back
     *  the highlight already on that passage when there is one (`was`): then nothing new was made, and that one
     *  takes the passage it now has. `saved` runs before the list takes the saved highlight (the page moves its
     *  place to the new id), `shown` after; `failed` once the draft is off the list. */
    create(args: string[], draft: Annotation, on: { moved?: (on: boolean) => void; saved: (ann: Annotation, was: Annotation | undefined) => void; shown: (ann: Annotation, existing: boolean) => void; failed: (e: unknown) => void }) {
      const tmp = draft.id;
      const waits = leaving.size > 0;
      const save = track(waits ? Promise.all(leaving).then(() => io.run<Annotation>(...args)) : io.run<Annotation>(...args));
      if (waits) { // not even sent yet: quitting waits for it
        const off = onLeave(() => save.catch(() => {}));
        save.then(off, off);
      }
      wakeOnLanding()(save); // a skill page opened while it is made (4 on the focus is a try) reads it once it lands
      making.set(tmp, save);
      set((l) => [...l, draft]);
      // The save decides what the original step does. Even an immediate ⌘Z waits
      // to find out whether to remove a new highlight or resize an existing one.
      let savedStep: { remove: () => Promise<unknown>; bring: () => Promise<unknown> } | undefined;
      const act = (f: "remove" | "bring") => () => track(save.then(() => savedStep?.[f](), () => {}));
      const forget = io.notify("Highlighted", "quiet", act("remove"), act("bring"));
      save.then(
        ({ had: was, ...ann }) => {
          savedAs(tmp, ann.id);
          landedAt.set(ann.id, ++landings);
          // The library says whether it was there (`was`). The list can't: another window may have made it since the last
          // read, or a read since the save may hold this very one.
          const shown = list.find((a) => a.id === ann.id);
          on.saved(ann, was);
          if (was) {
            const added = draft.intent !== "keep" && !hasMark(was, draft.intent) && hasMark(ann, draft.intent) ? draft.intent : undefined;
            if (added || was.start !== ann.start || was.end !== ann.end) savedStep = spanStep(ann.id, was, ann, on.moved, added);
            else forget();
            there.add(ann.id);
          } else savedStep = step(ann.id, ann);
          const row = list.find((a) => a.id === tmp);
          // A type or note he gave the stand-in meanwhile is being written to the one already there: shown on it too.
          // One read again since the save is newer than its answer.
          const base = shown && shown.rev > ann.rev ? shown : shown && busy.has(ann.id) ? { ...shown, exact: ann.exact, prefix: ann.prefix, suffix: ann.suffix, start: ann.start, end: ann.end, rev: ann.rev }
            : { ...ann, ...(shown?.anchor && shown.exact === ann.exact && shown.start === ann.start && { anchor: shown.anchor }) }; // where the passage is now: the save says only where it was
          const next = row ? pendingEdits(base, draft, row) : base;
          set((l) => (shown ? l.filter((a) => a.id !== tmp) : l).map((a) => a.id === (shown ? ann.id : tmp) ? next : a));
          if (!was) steps.set(ann.id, forget);
          on.shown(ann, !!was);
        },
        (e) => {
          forget();
          set((l) => l.filter((a) => a.id !== tmp));
          on.failed(e);
        },
      );
    },
    /** A key point typed with nothing selected: `draft` shows at once and `args` saves it. Resolves with the saved
     *  highlight, its step on the history; a save that fails takes the draft off and rejects. */
    async point(args: string[], draft: Annotation): Promise<Annotation> {
      set((l) => [...l, draft]);
      const wake = wakeOnLanding();
      try {
        const save = track(io.run<Annotation>(...args));
        making.set(draft.id, save); // a change to it meanwhile waits for its id
        wake(save);
        // Swapped as the save lands, before anything waiting on it (a removal) goes on.
        const shown = save.then((ann) => {
          landedAt.set(ann.id, ++landings);
          savedAs(draft.id, ann.id); // so a read again landing before the swap doesn't list it twice
          // A type or note he changed meanwhile stays; otherwise it is as the library saved it.
          set((l) => l.filter((a) => a.id !== ann.id).map((a) => (a.id === draft.id ? pendingEdits(ann, draft, a) : a)));
          return ann;
        });
        const ann = await whileOut(shown); // ⌘Z meanwhile waits for its step (F481)
        if (!find(ann.id)) return ann; // removed while it saved: that removal is its step
        const s = step(ann.id);
        io.notify("Key point added", "quiet", s.remove, s.bring);
        return ann;
      } catch (e) {
        set((l) => l.filter((a) => a.id !== draft.id));
        throw e;
      }
    },
    /** The popup's marks are switches on one highlight (D118). `taken` is handed how to take this change back
     *  without a step left behind (a digit that turned out to start "1." in the note, D133). */
    setIntent,
    setNote,
    /** Takes a saved highlight away as one step of the history, put on it at once, as the highlight goes: a ⌘Z
     *  while the write is out takes back this step, not the one before it (a note, which it then cleared). The
     *  history holds its Undo and Redo until the removal has landed (history.ts `hold`), so they never land first.
     *  `undoable` false: a selection he dropped (Esc, or one made only to point) leaves no step behind. */
    remove(rid: string, undoable = true) {
      const gone = track(remove(rid, undoable));
      if (undoable) return gone;
      leaving.add(gone);
      return gone.finally(() => leaving.delete(gone));
    },
    /** Whether words he selected turned out to be this highlight, already in the library: never one to drop unasked. */
    existed: (id: string) => there.has(id),
    /** Takes a fresh highlight's step off the history: it goes with something else (the text it marked is cut). */
    forget: (rid: string) => steps.get(rid)?.(),
    /** Marks a highlight looked up; quiet, since the Explain popover is what he is looking at. */
    async lookedUp(id: string) {
      set((l) => l.map((a) => (same(a.id, id) ? { ...a, looked_up: true } : a)));
      try {
        await annotate(id, "--looked-up");
      } catch {
        // Not saved: the highlight is still his, only the plan won't know he looked it up.
      }
    },
    /** A highlight made by ear takes the whole point, back and forward, once the AI has read round it. Quiet: one it
     *  can't read round stays as he made it. Gives back the highlight when its place here changed. `held`: while he has
     *  hold of its edge it waits, and an edge he moved stands. Rejects when the AI can't answer at all, so the ones after it aren't tried. */
    async fullPoint(id: string, held = () => false): Promise<Annotation | undefined> {
      const moved = () => edits.get(idOf(id))?.span, was = moved();
      try {
        const rid = await realId(id);
        const a = await io.run<Annotation>("full-point", rid);
        while (held()) await new Promise((r) => setTimeout(r, 100));
        const mine = find(rid);
        // He let go of an edge, or took it away, while the AI read: his stands.
        if (!a.widened || !mine || moved() !== was) return;
        landedAt.set(rid, ++landings);
        set((l) => l.map((x) => (x.id === rid ? { ...x, exact: a.exact, prefix: a.prefix, suffix: a.suffix, start: a.start, end: a.end, rev: Math.max(x.rev, a.rev), heard: a.heard, widened: a.widened, anchor: undefined } : x)));
        return a.exact !== mine.exact || a.start !== mine.start ? a : undefined;
      } catch (e) {
        // Tried again when he next opens the source, and before exercises are written from it.
        if (!onlyThisOne(e)) throw e;
      }
    },
    /** Taken as a read of the library is asked for, and handed to `read` with its answer. */
    reading: () => landings,
    /** The library's highlights, read as the source opens (`again` false) or again while it is open: then what he
     *  made or changed here that the read doesn't know yet stays as he has it (`mergeAnns`). */
    read(server: Annotation[], again: boolean, since = landings) {
      const recent = new Set([...landedAt].filter(([, n]) => n > since).map(([id]) => id));
      set(again ? (l) => mergeAnns(server, l, new Set(busy.keys()), saved, recent) : server);
    },
  };
}
