import { cloneElement, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { PICK_CHANGED, PLAN_CHANGED, triedText } from "../../../packages/core/src/marks";
import { Grow } from "./Grow";
import { Stale } from "./history";
import { Hint } from "./Hint";
import { SkillIcon } from "./IconPicker";
import { keepKeysIn } from "./keys";
import { facets } from "./Gem";
import { change, valueChange, type Change } from "./change";
import { ore, opt, removeEntry, rereadLocal, PHONE, type SavedTry, type Try, type TryList } from "./ore";
import { useLate, Working } from "./Working";
import { spokenPassage } from "./math-md";
import { passageText } from "./text";
import { Formulas } from "./ExerciseText";
import { errorText, kept, useFocusWhileMounted, useLibraryChanges, wakeOnLanding, type Notify } from "./util";

// The apply half of a skill (D322). An idea he marked to try is a stone: it waits, then it is the one
// he is trying now, and each use swells its dots; once it is his it is a tool, a pickaxe beside the skill's
// goal. One try at a time per skill, picked by him; nothing is dated, counted or owed (D23).

/** Where the skill page is: itself, its Forge, or one try's page. */
export type Sub = null | "forge" | `try:${string}`;

/** What he'll do, in his words (core's `triedText`; a listed try's `note` is its plan). */
export const planOf = (t: Try): string => triedText({ intent: "apply", marks: t.marks ?? ["apply"], note: t.passage_note, plan: t.note, when: t.when });
/** A try in a line: what he'll do, else the passage he marked, its formulas drawn. */
export const TryLine = ({ t }: { t: Try }) => <>{planOf(t) || <Formulas text={passageText(t.exact, true)} />}</>;
/** The same where it is said and not drawn (a button's name). */
export const tryLabel = (t: Try): string => planOf(t) || spokenPassage(t.exact);
/** Times he has used it: the rounds he closed, and the last one once it is his. */
export const usesOf = (t: Try): number => (t.uses?.length ?? 0) + (t.status === "done" ? 1 : 0);
/** Uses before "It's mine" is offered on its own pages: this one would be the third. */
const MINE_FROM = 2;

/** Where a struck stone's sparks land, from its centre. */
const SPARKS = [[-10, -8], [0, -11], [10, -8], [13, 1]] as const;

/** A stone's facets from left to right, the way it fills. */
const ACROSS = [0, 5, 1, 2, 6, 3, 7, 4];
/** How many of its facets that many uses have filled. */
export const filled = (uses: number) => Math.round(8 * Math.min(1, uses / MINE_FROM));

/** A try's stone, a rough one (Gem.tsx) until it is his. Waiting it is grey; picked, a pale green that fills from the
 *  left with each use. A use that lands while it is on screen strikes it (the moment of the apply half): it jolts,
 *  throws sparks, and the facets it earned light one after another. */
export function Stone({ uses = 0, waiting = false, size = 14 }: { uses?: number; waiting?: boolean; size?: number }) {
  const [{ hits, from }, setHit] = useState({ hits: 0, from: 0 });
  const before = useRef(uses);
  useLayoutEffect(() => {
    const was = before.current;
    if (uses > was) setHit((h) => ({ hits: h.hits + 1, from: filled(was) }));
    before.current = uses;
  }, [uses]);
  const on = filled(uses), faces = facets(0, undefined, 100);
  return (
    <svg className="stone" data-waiting={waiting || undefined} width={size * 1.2} height={size} viewBox="2.4 4 19 15.8" aria-hidden="true">
      <g key={hits} className={hits ? "struck" : undefined} strokeLinejoin="round" strokeWidth={0.5}>
        {waiting ? facets(0, undefined, 0) : (
          <>
            {/* One layer, so the seams between them don't show through. */}
            <g className="unlit">{faces.filter((_, i) => ACROSS.indexOf(i) >= on)}</g>
            {faces.map((f, i) => ACROSS.indexOf(i) < on && cloneElement(f, hits && ACROSS.indexOf(i) >= from ? { className: "lit", style: { "--at": ACROSS.indexOf(i) - from } } : {}))}
          </>
        )}
      </g>
      {hits > 0 && SPARKS.map(([dx, dy], i) => <circle key={`${hits}-${i}`} className="spark" fill="currentColor" cx={12} cy={11.8} r={0.8} style={{ "--dx": `${dx}px`, "--dy": `${dy}px` } as CSSProperties} />)}
    </svg>
  );
}

/** A try that is his: a tool. */
export const Pick = ({ fresh = false }: { fresh?: boolean }) => <SkillIcon icon="mc:pickax" className={`tool${fresh ? " forged" : ""}`} />;

/** Tries the mole is writing a line for, so their page shows him thinking. */
const thinking = new Set<string>();
const watching = new Set<() => void>();
let thinkingNow: readonly string[] = [];
const think = (id: string, on: boolean) => {
  if (on) thinking.add(id);
  else thinking.delete(id);
  thinkingNow = [...thinking];
  for (const f of watching) f();
};
const useThinking = (id: string) =>
  useSyncExternalStore(
    (f) => (watching.add(f), () => void watching.delete(f)),
    () => thinkingNow,
  ).includes(id);

/** The mole's one line on the use he just wrote up (D324), asked for in the background: it lands on the
 *  try's page when it is ready. The Mac's AI writes it, so the phone asks for none; a line that fails is left out. */
export function askMole(id: string, then?: () => void) {
  if (PHONE || thinking.has(id)) return;
  moleSaid.delete(id); // the last use's line is not this one's
  think(id, true);
  void ore<{ line: { text: string } } | null>("tried", id, "--line")
    .then((r) => r?.line && moleSaid.set(id, r.line.text))
    .catch(() => {})
    .finally(() => (think(id, false), then?.()));
}
/** What he just said back, by try, until the library's own copy is read (the last use's line). */
const moleSaid = new Map<string, string>();
/** Uses (their try, and when) whose missing line was asked for as the try's page opened. */
const owed = new Set<string>();

/** Writes a use of a try: how it went, and whether it is his now or stays in the works. With its way back. */
export const writeUse = (t: Pick<Try, "id">, text: string, mine: boolean) => ({
  msg: `${mine ? "Yours now" : "Used"}${text ? " · reflection saved" : ""}`,
  run: () => ore("tried", t.id, ...(text ? [opt("text", text)] : []), ...(mine ? [] : ["--again"])),
  undo: async () => {
    await ore("tried", t.id, "--undo");
    if (!mine) await ore("tried", t.id, "--undo");
  },
});

const flags = (p: { plan?: string; when?: string; obstacle?: string }) => [...(p.plan !== undefined ? [opt("plan", p.plan)] : []), ...(p.when !== undefined ? [opt("when", p.when)] : []), ...(p.obstacle !== undefined ? [opt("if", p.obstacle)] : [])];

// The write returns the saved plan. Publish it to the page open now, even
// if the one that started the save closed before its reply. A later edit
// and its Undo need this value before the list refresh can finish.
const planSaved = new Set<(saved: SavedTry) => void>();

/** A skill's tries, read again when the library changes, and every change to one: written, read back, and on
 *  the history with its way back (⌘Z). */
export function useTries(skill: string, notify: Notify, openId?: string) {
  const [ts, setTs] = useState<Try[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  // A partial list cannot say that the open plan was removed. Keep just
  // its editor mounted, including the caret, until a complete read decides.
  const [last, setLast] = useState<Try>();
  const open = ts?.find(t => t.id === openId) ?? (error && last?.id === openId ? last : undefined);
  if (last !== open) setLast(open);
  const changes = useLibraryChanges();
  const version = useRef(0);
  const mounted = useRef(false);
  const reload = useCallback(async (retry = false) => {
    if (!mounted.current) return;
    const read = ++version.current;
    if (retry) setRetrying(true);
    try {
      if (retry) await rereadLocal();
      if (read !== version.current) return;
      const { tries, warning } = await ore<TryList>("tries", opt("skill", skill), "--with-status");
      if (read !== version.current) return;
      setTs(tries);
      setError(warning);
    } catch (e) {
      if (read === version.current) setError(errorText(e));
    } finally {
      if (read === version.current) setRetrying(false);
    }
  }, [skill]);
  useEffect(() => {
    mounted.current = true;
    const update = (saved: SavedTry) => {
      const apply = (t: Try) => t.id === saved.id && t.rev <= saved.rev
        ? { ...saved, active: t.active, activeSkill: t.activeSkill } : t;
      setTs(list => list && list.map(apply));
      setLast(t => t && apply(t)); // A save can beat the plan's return to the list.
    };
    planSaved.add(update);
    const at = version.current;
    queueMicrotask(() => { if (at === version.current) void reload(); });
    return () => {
      mounted.current = false;
      planSaved.delete(update);
      version.current++;
    };
  }, [reload, changes]);

  const save = async (edit: Change, waitForList = true) => {
    let read: Promise<unknown> | undefined;
    // The write stands even if the re-read fails: he can undo it, and a second Enter must not write it twice.
    const ok = await change(notify, {
      ...edit, settled: () => void (read = reload()),
      out: write => wakeOnLanding()(write), // A plan reopened before this write ran has its own list.
    });
    if (waitForList) await read;
    return ok;
  };
  const step = (message: string, run: () => Promise<unknown>, undo: () => Promise<unknown>, kind: "quiet" | "info" = "quiet") =>
    save({ message, kind, write: (on) => (on ? run() : undo()) });
  return {
    ts, open, error, retrying, retry: () => reload(true),
    pick: (t: Try) => {
      let undo = "";
      return step(ts?.some((x) => x.active) ? "Trying this now. The one before waits" : "Trying this now", async () => {
        undo = (await ore<SavedTry>("try", t.id, "--pick")).undoPick ?? "";
      }, () => ore("try", t.id, opt("undo-pick", undo)).catch(e => {
        // A later pick cannot be undone by this step. A failed read or save can be retried.
        const message = errorText(e);
        throw message.includes(PICK_CHANGED) ? new Stale(message) : e;
      }));
    },
    /** He used it: how it went, and whether it is his now or stays in the works. */
    did: async (t: Try, text: string, mine: boolean) => {
      const use = writeUse(t, text, mine);
      const ok = await step(use.msg, use.run, use.undo, mine ? "info" : "quiet");
      if (ok && text) askMole(t.id, () => void reload());
      return ok;
    },
    plan: async (t: Try, p: { plan?: string; when?: string; obstacle?: string }, rehearsal = false) => {
      // Every write checks the lines it replaces, including the actual
      // predecessor of a queued edit.
      const write = async (patch: typeof p, inverse: typeof p) => {
        const saved = await ore<SavedTry>("try", t.id, ...flags(patch), opt("if-fields", JSON.stringify({ ...inverse, status: t.status }))).catch(e => {
          const message = errorText(e);
          throw message.includes(PLAN_CHANGED) ? new Stale(message) : e;
        });
        for (const update of planSaved) update(saved);
      };
      const before = { ...(p.plan !== undefined ? { plan: t.note ?? "" } : {}), ...(p.when !== undefined ? { when: t.when ?? "" } : {}), ...(p.obstacle !== undefined ? { obstacle: t.obstacle ?? "" } : {}) };
      const key = `plan ${t.id}`;
      const ok = await save(valueChange({
        message: "Plan saved", kind: "quiet", key, field: `${key} ${Object.keys(p).join(" ")}`,
        before, after: p, write,
      }), false);
      if (!ok && rehearsal) await reload(); // so it can show the line that changed beside his
      return ok;
    },
    /** A tool goes back to being tried. */
    reopen: (t: Try) => step("Back to trying it", () => ore("tried", t.id, "--undo"), () => ore("tried", t.id, ...(t.reflection ? [opt("text", t.reflection)] : []))),
    remove: (t: Try) => {
      const write = removeEntry(t.id, "apply");
      return step("Removed", () => write(true), () => write(false), "info");
    },
    add: async (plan: string, when: string) => {
      let id = "";
      return step(
        "Added to your tries",
        async () => {
          if (id) return ore("annotate", id, "--status", "open");
          id = (await ore<Try>("try", opt("skill", skill), opt("plan", plan), ...(when ? [opt("when", when)] : []))).id;
        },
        () => ore("annotate", id, "--status", "deleted"),
      );
    },
  };
}
export type Tries = ReturnType<typeof useTries>;

/** Let the learner check missing plans in place, keeping the last successful list. */
export function TechniqueStatus({ tries }: { tries: Tries }) {
  const waiting = !tries.ts && !tries.error;
  const late = useLate(waiting, 300);
  if (tries.error) return (
    <div className="empty-state err" role="alert">
      <p>{tries.error}</p>
      <button className="pill-btn" disabled={tries.retrying} onClick={tries.retry}
        onPointerDown={e => {
          // Retry is part of recovering this edit. Don't blur and submit it.
          if (document.activeElement?.closest(".desk-one .plan-line")) e.preventDefault();
        }}>
        {tries.retrying ? <Working label="Checking…" /> : "Try again"}
      </button>
    </div>
  );
  return waiting && late ? <p className="quiet"><Working label="Loading techniques…" /></p> : null;
}

/** The mole's line under each use (D324). One written up on the iPhone, whose AI asks for no line, or whose ask failed,
 *  is asked for as he opens the try on the Mac, once a run. */
export function useMoleLine(t: Try, rounds: { ts: string; reflection?: string; line?: { text: string } }[]) {
  const thinks = useThinking(t.id);
  const last = rounds.at(-1);
  const use = `${t.id} ${last?.ts}`;
  useEffect(() => {
    if (!last?.reflection || last.line || thinks || owed.has(use)) return;
    owed.add(use);
    askMole(t.id);
  }, [use]);
  // He nods as a line lands while this page is open; the ones already there stand still.
  const thought = useRef(false);
  thought.current ||= thinks;
  return {
    thinks,
    spoke: thought.current && !thinks,
    of: (u: { reflection?: string; line?: { text: string } }, i: number) => u.line?.text ?? (i === rounds.length - 1 && u.reflection && !thinks ? moleSaid.get(t.id) : undefined),
  };
}

/** Unsent "How did it go?" boxes, per try, kept when the box closes. */
/** A write-up he was typing, by try: kept through a closed panel and an app opened again (real-use round 7). */
export const drafts = kept<string>("ore.try-use-drafts", 30 * 24 * 3600_000);

/** "How did it go?" after a use (Linear's inline edit): Enter keeps it in the works, and from the third use, or when
 *  Ore asked, "It's mine" makes it a tool. Esc closes and keeps the draft. */
export function Did({ t, onSave, onClose, onAgain, skip, onEscape }: { t: Try; onSave: (text: string, mine: boolean) => Promise<boolean>; onClose: () => void; onAgain?: () => void; /** The check-in: a way on without answering, with its words ("Not yet"); the use is saved with Save. */ skip?: string; /** Esc, when it means more than closing the box (Ten minutes: it ends the session). */ onEscape?: () => void }) {
  const [v, setV] = useState(() => drafts.get(t.id) ?? "");
  const field = useRef<HTMLTextAreaElement>(null);
  const home = useRef<HTMLElement | null>(null);
  useEffect(() => void (home.current = field.current?.closest<HTMLElement>("[data-try]") ?? null), []);
  useFocusWhileMounted(field, () => (home.current?.isConnected ? home.current.querySelector<HTMLElement>("button") : null));
  // A save that fails leaves the box open with every word.
  // Announce and dim both actions while the write is out. Keep focus on the one he pressed if it fails.
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const save = (mine: boolean) => {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    void onSave(v.trim(), mine).then((ok) => {
      saving.current = false;
      setPending(false);
      if (!ok || (drafts.get(t.id) ?? "") !== v) return;
      drafts.delete(t.id);
      if (!field.current) return;
      onClose();
      if (!mine) onAgain?.();
    });
  };
  // Asked "Did you try it?", a thing done once can end there too, and what he wrote last time is in front of him (D465).
  const canMine = !!skip || usesOf(t) >= MINE_FROM;
  const last = skip && t.uses?.findLast((u) => u.reflection)?.reflection;
  return (
    <div className="try-did">
      {last && <p className="try-last"><small>Last time</small> {last}</p>}
      <Grow
        ref={field}
        className="field"
        aria-label="How did it go?"
        placeholder={skip ? "How did it go?" : "What happened? What would you change?"}
        value={v}
        onChange={(e) => {
          setV(e.target.value);
          drafts.set(t.id, e.target.value);
        }}
        onKeyDown={(e) => {
          keepKeysIn(e); // ⌘Z still reaches the app history
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            save(false);
          } else if (e.key === "Escape") {
            e.preventDefault();
            (onEscape ?? onClose)();
          }
        }}
      />
      <div className="try-did-actions">
        {/* Save, not "Again": he looked for Save, and Again is Review's lowest rating (F2312). */}
        <Hint text={<>{skip ? "Save how it went" : "Save: it stays the one you’re trying"} <kbd>↵</kbd></>}>
          <button className="settings-btn" aria-disabled={pending || undefined} onClick={() => save(false)}>Save</button>
        </Hint>
        {canMine && (
          <Hint text="You can do this now: it becomes a tool beside your goal">
            <button className="settings-btn" aria-disabled={pending || undefined} onClick={() => save(true)}>It’s mine</button>
          </Hint>
        )}
        {skip && (
          <Hint text={onEscape ? skip : <>{skip} <kbd>Esc</kbd></>}>
            <button className="settings-btn" onClick={onClose}>{skip}</button>
          </Hint>
        )}
      </div>
    </div>
  );
}

/** A try typed here, with no passage behind it: what he'll do, and when. Enter or Add adds it, Esc closes. */
/** A try being typed and left (Back, Esc, or another screen), by skill: the form opens on it again, as the Add box
 *  keeps his words (D342; Codex UX sweep 5). */
const addDrafts = kept<{ plan: string; when: string }>("ore.try-add-drafts", 30 * 24 * 3600_000);

export function AddTry({ skill, onAdd, onClose }: { skill: string; onAdd: (plan: string, when: string) => Promise<boolean>; onClose: () => void }) {
  const [plan, setPlanState] = useState(() => addDrafts.get(skill)?.plan ?? "");
  const [when, setWhenState] = useState(() => addDrafts.get(skill)?.when ?? "");
  const keep = (p: string, w: string) => (p.trim() || w.trim() ? addDrafts.set(skill, { plan: p, when: w }) : addDrafts.delete(skill));
  const setPlan = (p: string) => (setPlanState(p), keep(p, when));
  const setWhen = (w: string) => (setWhenState(w), keep(plan, w));
  const first = useRef<HTMLTextAreaElement>(null);
  useFocusWhileMounted(first, () => document.querySelector<HTMLElement>(".forge-head .icon-btn"));
  // One add at a time: a double-click or a second Enter while it is out would make the try twice.
  const adding = useRef(false);
  const add = () => {
    if (!plan.trim() || adding.current) return;
    adding.current = true;
    // Out of the drafts while it is being added, so a + opened meanwhile can't add it twice; back if it fails.
    const draft = addDrafts.get(skill);
    addDrafts.delete(skill);
    void onAdd(plan.trim(), when.trim()).then((ok) => (ok ? onClose() : ((adding.current = false), draft && addDrafts.set(skill, draft))));
  };
  const keys = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    keepKeysIn(e);
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      add();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };
  return (
    <div className="forge-add">
      <Grow ref={first} className="field" aria-label="I’ll…" placeholder="I’ll…" value={plan} onChange={(e) => setPlan(e.target.value)} onKeyDown={keys} />
      <Grow className="field" aria-label="When…" placeholder="when…" value={when} onChange={(e) => setWhen(e.target.value)} onKeyDown={keys} />
      {/* The pointer's way to add it, as the Add box's ↵ Add is (F306). */}
      <Hint text={<>Add <kbd>↵</kbd></>}>
        <button className="settings-btn" disabled={!plan.trim()} onClick={add}>Add</button>
      </Hint>
    </div>
  );
}

/** One line of the plan, edited in place: Enter or a click away saves, Esc puts back what was there (D211). */
/** Keep each line as he types. A partial refresh can close the page without a blur,
 *  just as a failed save followed by Back or a restart used to lose his words. */
const planDrafts = kept<{ from: string; to: string; pending?: string[] }>("ore.try-plan-unsaved");
// Keep the possible saved values with the draft across a restart. Only this
// window's in-flight writes count when deciding whether Enter has work to do.
const savingPlans = new Map<string, string[]>();

export function PlanField({ label, hint, value, draftKey, onSave }: { label: string; hint: string; value: string; draftKey: string; onSave: (v: string) => Promise<boolean> }) {
  const [v, setV] = useState(() => planDrafts.get(draftKey)?.to ?? value);
  // A change from elsewhere (the phone, ⌘Z) wins. Our own save can arrive
  // while he is already typing the next draft of this line.
  useEffect(() => {
    const d = planDrafts.get(draftKey);
    if (d && (d.from === value || d.pending?.includes(value))) {
      if (d.pending && !savingPlans.has(draftKey)) {
        if (d.to.trim() === value) planDrafts.delete(draftKey);
        else planDrafts.set(draftKey, { from: value, to: d.to });
      }
      return setV(d.to);
    }
    planDrafts.delete(draftKey);
    setV(value);
  }, [value, draftKey]);
  const save = () => {
    const to = v.trim();
    const prior = savingPlans.get(draftKey);
    if (to === (prior?.at(-1) ?? value)) {
      if (!prior) planDrafts.delete(draftKey);
      return;
    }
    const pending = [...(prior ?? []), to];
    savingPlans.set(draftKey, pending);
    planDrafts.set(draftKey, { from: value, to: v, pending });
    void onSave(to).then((ok) => {
      if (savingPlans.get(draftKey) !== pending) return;
      savingPlans.delete(draftKey);
      const draft = planDrafts.get(draftKey);
      if (!ok || !draft?.pending?.includes(to)) return;
      if (draft.to === v) planDrafts.delete(draftKey);
      else planDrafts.set(draftKey, { from: to, to: draft.to });
    });
  };
  return (
    <label className="plan-line">
      <span>{label}</span>
      <Grow
        className="field"
        placeholder={hint}
        value={v}
        onChange={(e) => {
          const to = e.target.value;
          setV(to);
          const pending = savingPlans.get(draftKey);
          if (to === value && !pending) planDrafts.delete(draftKey);
          else planDrafts.set(draftKey, { from: value, to, pending });
        }}
        onBlur={() => document.hasFocus() && save()}
        onKeyDown={(e) => {
          keepKeysIn(e);
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.blur(); // the blur saves, once
          } else if (e.key === "Escape") {
            e.preventDefault();
            planDrafts.delete(draftKey);
            setV(savingPlans.get(draftKey)?.at(-1) ?? value);
          }
        }}
      />
    </label>
  );
}
