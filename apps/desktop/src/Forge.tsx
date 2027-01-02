import { cloneElement, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { PICK_CHANGED, PLAN_CHANGED, USE_CHANGED, triedText } from "../../../packages/core/src/marks";
import { Grow } from "./Grow";
import { Stale } from "./history";
import { Hint } from "./Hint";
import { keepKeysIn } from "./keys";
import { facets } from "./Gem";
import { firstUse } from "./try-progress";
import { showTryMoment, clearTryMoment } from "./TryMoment";
import { change, valueChange, type Change } from "./change";
import { ore, opt, removeEntry, rereadLocal, PHONE, type SavedTry, type Try, type TryList } from "./ore";
import { useLate, Working } from "./Working";
import { spokenPassage } from "./math-md";
import { Mole } from "./Mole";
import { passageText } from "./text";
import { Formulas } from "./ExerciseText";
import { errorText, kept, useFocusWhileMounted, useLibraryChanges, wakeOnLanding, type Notify } from "./util";

// The apply half of a skill (D322). An idea he marked to try is a stone: it waits, then it is the one
// he is trying now, and each use swells its dots; once it is his it is a tool, a pickaxe beside the skill's
// goal. One try at a time per skill, picked by him; nothing is dated, counted or owed (D23).

/** Where the skill page is: itself, its Forge, or one try's page. */
export type Sub = null | /** The iPhone: its note, over its overview. */ "note" | "forge" | `try:${string}`;

/** What he'll do, in his words (core's `triedText`; a listed try's `note` is its plan). */
export const planOf = (t: Try): string => triedText({ intent: "apply", marks: t.marks ?? ["apply"], note: t.passage_note, plan: t.note, when: t.when });
/** A try in a line: what he'll do, else the passage he marked, its formulas drawn. */
export const TryLine = ({ t }: { t: Try }) => <>{planOf(t) || <Formulas text={passageText(t.exact, true)} />}</>;
/** The same where it is said and not drawn (a button's name). */
export const tryLabel = (t: Try): string => planOf(t) || spokenPassage(t.exact);
/** Times he has used it: the rounds he closed, and the last one once it is his. */
export const usesOf = (t: Try): number => (t.uses?.length ?? 0) + (t.status === "done" ? 1 : 0);
/** Uses before "Part of how I work" is offered on its own pages: this one would be the third. */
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

const ARMS = [
  { all: "M11.9 6.4 6 8.6 1 16 7 12.9 11.9 12.2Z", lit: "M11.9 6.4 6 8.6 1 16 6.6 11 11.9 9.4Z" },
  { all: "M12.1 6.4 18 8.6 23 16 17 12.9 12.1 12.2Z", lit: "M12.1 6.4 18 8.6 23 16 17.4 11 12.1 9.4Z" },
] as const;
const HAFT = "M10.6 8.6H13.4L13.7 27H10.3Z";
function PickArt({ n, mine, fresh }: { n: number; mine?: boolean; fresh?: boolean }) {
  return (
    <g transform="rotate(45 12 12) translate(0 -4)" strokeLinejoin="round">
      <path className="pick-rest" d={HAFT} />
      {ARMS.map((a, i) => <path key={i} className="pick-rest" d={a.all} />)}
      {mine && <g className={fresh ? "laid haft-laid" : undefined}><path className="paper-under" d={HAFT} /><path className="haft" d={HAFT} /><path className="haft-lit" d="M10.6 8.6H12L11.9 27H10.3Z" /></g>}
      {ARMS.map((a, i) => (mine || n > i) && (
        <g key={i} className={fresh && !mine && n === i + 1 ? "laid" : undefined} data-arm={i}>
          <path className="paper-under" d={a.all} /><path className="iron-front" d={a.all} /><path className="iron-top" d={a.lit} />
        </g>
      ))}
    </g>
  );
}

export const Pick = ({ fresh = false }: { fresh?: boolean }) => (
  <svg className="tool paper-pick" viewBox="0.5 0.5 23 23" aria-hidden="true"><PickArt n={2} mine fresh={fresh} /></svg>
);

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

const stale = (e: unknown): never => {
  const message = errorText(e);
  throw message.includes(PLAN_CHANGED) || message.includes(USE_CHANGED) ? new Stale(message) : e;
};

/** Changes the use he saved last: its words, the plan from here on, or that it makes the try his. `t`: the try as it
 *  stands, that use included. With its way back. */
export const amendUse = (t: Try, text: string, mine: boolean, next?: string, /** Its skill's, for the moment it earns. */ color?: string) => {
  const was = t.uses?.at(-1)?.reflection ?? "", which = opt("last", t.uses?.at(-1)?.ts ?? "");
  let undone = false;
  return {
    msg: mine ? "Part of how you work now" : text ? "Reflection saved" : "Plan changed",
    run: async () => {
      await ore<Try>("tried", t.id, which, ...(text ? [opt("text", text)] : []), ...(next ? [opt("next", next), opt("if-plan", t.note ?? "")] : []), ...(mine ? ["--mine"] : [])).catch(stale);
      if (mine) showTryMoment(t, "habit", color);
      // Redone: the words Undo put back in their fields are saved again, so they wait there no longer.
      if (undone && drafts.get(t.id)?.trim() === text) drafts.delete(t.id);
      if (undone && nextPlan(t, nexts.get(t.id) ?? "") === next) nexts.delete(t.id);
      if (undone && text) askMole(t.id); // Undo took his line with the words
      for (const heard of useStands) heard(keyOf(t.id, text, next), true);
    },
    undo: async () => {
      undone = true;
      clearTryMoment(t.id);
      // His again to practise: the round closes with the words it had, under the plan it had.
      if (mine) await ore("tried", t.id, ...(was ? [opt("text", was)] : []), ...(next && t.note ? [opt("next", t.note)] : ["--again"]));
      else await ore("tried", t.id, which, opt("text", was), ...(next ? [opt("next", t.note ?? ""), opt("if-plan", next)] : [])).catch(stale);
      for (const heard of useStands) heard(keyOf(t.id, text, next), false);
    },
  };
};

/** Writes a use of a try: how it went, and whether it is his now or stays in the works, with `next` as its plan from
 *  here on (left out: the same plan). With its way back. */
export const writeUse = (t: Try, text: string, mine: boolean, next?: string, color?: string, showFirst = () => true) => {
  /** When it was saved: redone, it is the same use, and what he said about it finds it. */
  let at = "";
  return {
  msg: `${mine ? "Part of how you work now" : "Used"}${text ? " · reflection saved" : ""}`,
  run: async () => {
    const saved = await ore<Try>("tried", t.id, ...(text ? [opt("text", text)] : []), ...(mine ? [] : next ? [opt("next", next), opt("if-plan", t.note ?? "")] : ["--again"]), ...(at ? [opt("at", at)] : [])).catch(stale);
    if (at && text) askMole(t.id); // redone: Undo took the mole's line with the use
    at = (mine ? saved.done_at : saved.uses?.at(-1)?.ts) ?? "";
    if (firstUse(saved)) {
      if (showFirst()) showTryMoment(t, "first", color);
    } else if (mine) showTryMoment(t, "habit", color);
    for (const heard of useStands) heard(keyOf(t.id, text, next), true);
  },
  undo: async () => {
    clearTryMoment(t.id);
    // The use as it was saved, and that one alone: another window or the phone may have written since.
    await ore("tried", t.id, "--undo", opt("last", at), ...(text ? [opt("text", text)] : []), ...(mine ? ["--mine"] : next ? [opt("next", next)] : [])).catch(stale);
    for (const heard of useStands) heard(keyOf(t.id, text, next), false);
  },
  };
};
/** Told when a use is written, and when ⌘Z takes it back: the debrief on screen says which. */
const useStands = new Set<(use: string, stands: boolean) => void>();
const keyOf = (id: string, text: string, next = "") => JSON.stringify([id, text, next]);

const flags = (p: { plan?: string; when?: string; obstacle?: string }) => [...(p.plan !== undefined ? [opt("plan", p.plan)] : []), ...(p.when !== undefined ? [opt("when", p.when)] : []), ...(p.obstacle !== undefined ? [opt("if", p.obstacle)] : [])];

// The write returns the saved plan. Publish it to the page open now, even
// if the one that started the save closed before its reply. A later edit
// and its Undo need this value before the list refresh can finish.
const planSaved = new Set<(saved: SavedTry) => void>();
/** Plan lines on their way to the library, by try and then by line (its latest write): the try as saved, or null when
 *  that failed (and said so). */
const planWrites = new Map<string, Map<string, Promise<Try | null>>>();
/** The plan lines on the page, by draft key: each saves what it shows, or does nothing when that is saved. */
const planFields = new Map<string, (() => void)[]>();
/** The try once every plan line on its page is saved, so a use is kept under the plan he sees. Null when one failed. */
export const planSettled = async (t: Try): Promise<Try | null> => {
  for (const [key, saves] of planFields) if (key.startsWith(`${t.id} `)) saves.at(-1)?.();
  const saved = await Promise.all(planWrites.get(t.id)?.values() ?? []);
  return saved.reduce<Try | null>((last, s) => (last && s ? (s.rev >= last.rev ? s : last) : null), t);
};

/** His plan's lines changed, with their way back. Every write checks the lines it replaces, including the actual
 *  predecessor of a queued edit. `landed`: the try as each write left it. */
export const planChange = (t: Try, p: { plan?: string; when?: string; obstacle?: string }, landed?: (now: Try) => void): Change => {
  const key = `plan ${t.id}`;
  return valueChange({
    message: "Plan saved", kind: "quiet", key, field: `${key} ${Object.keys(p).join(" ")}`, after: p,
    before: { ...(p.plan !== undefined ? { plan: t.note ?? "" } : {}), ...(p.when !== undefined ? { when: t.when ?? "" } : {}), ...(p.obstacle !== undefined ? { obstacle: t.obstacle ?? "" } : {}) } as typeof p,
    write: async (patch, inverse) => {
      const saved = await ore<SavedTry>("try", t.id, ...flags(patch), opt("if-fields", JSON.stringify({ ...inverse, status: t.status }))).catch(e => {
        const message = errorText(e);
        throw message.includes(PLAN_CHANGED) ? new Stale(message) : e;
      });
      landed?.({ ...saved, active: t.active, activeSkill: t.activeSkill });
      for (const update of planSaved) update(saved);
    },
  });
};

/** A skill's tries, read again when the library changes, and every change to one: written, read back, and on
 *  the history with its way back (⌘Z). */
export function useTries(skill: string, notify: Notify, openId?: string, color?: string) {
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
    /** He used it: how it went, and whether it is his now or stays in the works, with the plan he takes from it. */
    did: async (t: Try, text: string, mine: boolean, next?: string, show?: Change["show"]) => {
      const use = writeUse(t, text, mine, next, color);
      const ok = await save({ message: use.msg, kind: mine ? "info" : "quiet", show, write: on => on ? use.run() : use.undo() });
      if (ok && text) askMole(t.id, () => void reload());
      return ok;
    },
    plan: async (t: Try, p: { plan?: string; when?: string; obstacle?: string }, rehearsal = false) => {
      let landed = t;
      const saving = save(planChange(t, p, (now) => (landed = now)), false);
      const settled = saving.then((ok) => (ok ? landed : null));
      const lines = planWrites.get(t.id) ?? new Map<string, typeof settled>(), line = Object.keys(p).join(" ");
      planWrites.set(t.id, lines.set(line, settled));
      void settled.finally(() => lines.get(line) === settled && lines.delete(line));
      const ok = await saving;
      if (!ok && rehearsal) await reload(); // so it can show the line that changed beside his
      return ok;
    },
    /** What happened in the last use, in better words. The mole's line on the old ones goes with them. */
    rewrite: (t: Try, text: string) => {
      const use = t.uses?.at(-1);
      if (!use || (use.reflection ?? "") === text) return Promise.resolve(true);
      const write = (words: string) => ore("tried", t.id, opt("last", use.ts), opt("text", words));
      return step("Changed what happened", () => write(text), () => write(use.reflection ?? ""));
    },
    /** A tool goes back to being tried. The use that made it his stays: it happened, and its gem with it. */
    reopen: (t: Try) => {
      let ts = "";
      return step("Back to trying it", async () => {
        ts = (await ore<Try>("tried", t.id, "--again", ...(t.reflection ? [opt("text", t.reflection)] : []))).uses?.at(-1)?.ts ?? "";
      }, () => ore("tried", t.id, opt("last", ts), "--mine"));
    },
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

/** A write-up he was typing, by try: kept through a closed panel and an app opened again (real-use round 7). */
export const drafts = kept<string>("ore.try-use-drafts", 30 * 24 * 3600_000);
/** "Next time I'll" where he has typed it and not saved it yet, by try. The try's page, Ten minutes and Review share both. */
export const nexts = kept<string>("ore.try-next-drafts", 30 * 24 * 3600_000);
/** A plan's line without the word its label already says ("When I…", "If they…"). */
export const bare = (s: string | undefined, word: string) => (s ?? "").replace(new RegExp(`^${word}\\s+`, "i"), "");

const CUE = /^(when|whenever|if|before|after|at|on|in|during|every|each|once|while|as|next|by|until)\b/i;
/** A plan's moment where no label says When: "When he starts whining". One that opens with its own word for a time keeps it ("On Tuesdays"). */
export const whenSaid = (when?: string): string | undefined => {
  const said = when?.trim();
  if (!said) return undefined;
  return CUE.test(said) ? said[0]!.toUpperCase() + said.slice(1) : `When ${said}`;
};

/** The When of a plan written in one line, up to its I'll: the one after the comma, or the only one ("When I think I'll be late, I'll text her"). */
const leadOf = (t: Try): string | undefined => {
  if (t.when) return undefined;
  const plan = planOf(t), lone = (plan.match(/\bI(?:[’']ll| will)\s/gi) ?? []).length === 1;
  if (!CUE.test(plan)) return undefined;
  return (/^.+?,\s+I(?:[’']ll| will)\s+/is.exec(plan) ?? (lone ? /^.+?\s+I(?:[’']ll| will)\s+/is.exec(plan) : null))?.[0];
};
/** Its moment and what he'll do then, whether he wrote them apart or in one line. */
export const cueOf = (t: Try): { when?: string; does: string } => {
  const lead = leadOf(t);
  return lead ? { when: lead.replace(/,?\s+I(?:[’']ll| will)\s+$/i, ""), does: planOf(t).slice(lead.length) } : { when: whenSaid(t.when), does: planOf(t) };
};
/** His next plan as it is saved: one written in a line keeps its When, as "Next time I'll" asks only for the rest, unless he wrote a whole new one. */
export const nextPlan = (t: Try, said: string): string => {
  const next = said.trim(), lead = leadOf(t);
  const whole = /^when\b/i.test(next) || (CUE.test(next) && /\bI(?:[’']ll| will)\s/i.test(next));
  return next && lead && !whole ? lead + next.replace(/^I(?:[’']ll| will)\s+/i, "") : next;
};

/** What the mole says back on a use: him thinking, then his line; nothing when he has none. */
export const MoleLine = ({ text, thinks, spoke }: { text?: string; thinks: boolean; spoke: boolean }) =>
  text ? (
    <p className="try-mole"><Mole bare size={24} mood={spoke ? "nod" : "idle"} /><span>{text}</span></p>
  ) : thinks ? (
    <p className="try-mole" role="status" aria-label="The mole is thinking"><Mole bare size={24} mood="thinking" /></p>
  ) : null;

/** A press on a form's button leaves the field he is in the focus: on the iPhone the keyboard went with it, the page
 *  moved, and the button was no longer under the finger, so the tap saved nothing. */
export const keepField = (e: { preventDefault: () => void }) => e.preventDefault();

/** What he wrote last time, both when deciding if he used it again and when reflecting (D465). */
export function lastTime(t: Try) {
  const last = t.uses?.findLast(u => u.reflection?.trim())?.reflection;
  return last && <p className="try-last"><small>Last time</small> {last}</p>;
}

/** The debrief after a use, where Ore asked "Did you try it?" (Review's check-in, Ten minutes): what happened, then what
 *  he'll do next time, which is the plan from then on. Enter goes from the first to the second, then saves; "Part of how I work"
 *  makes it a tool. On the Mac the mole's line on it comes back here, and he can go on without waiting for it. Esc
 *  closes and keeps both drafts. */
export function Did({ t, onSave, onClose, skip, onward, onEscape, onSkip, keeps, out }: { t: Try; /** Holds the way on, for an Esc pressed outside the fields. */ out?: { current: (() => void) | null }; /** Going on saves what he wrote, for a use that is already saved ("Start review"). */ keeps?: boolean; onSkip?: () => void; onSave: (text: string, mine: boolean, next?: string) => Promise<boolean>; onClose: () => void; /** The way on without answering, with its words ("Not yet"). */ skip: string; /** The way on once he has answered ("Start review"). */ onward: string; /** Esc, when it means more than closing the box (Ten minutes: it ends the session). */ onEscape?: () => void }) {
  const [v, setV] = useState(() => drafts.get(t.id) ?? "");
  const [next, setNext] = useState(() => nexts.get(t.id) ?? "");
  const live = useRef({ v, next });
  live.current = { v, next };
  /** Saved: the plan from here on, over what the mole says back. */
  const [saved, setSaved] = useState<string | null>(null);
  // ⌘Z puts his two answers back in their fields, and ⇧⌘Z saves them again. Words he changed in between stay.
  const told = useRef<{ use: string; v: string; next: string; plan: string } | null>(null);
  const wrote = nextPlan(t, next), planned = wrote && wrote !== (t.note ?? "") ? wrote : undefined;
  useLayoutEffect(() => { // as it is drawn: a redo landing before a later effect ran was never heard
    const heard = (which: string, stands: boolean) => {
      // A form opened again since (⌘Z took the use itself back too) holds the words from their draft: once they stand, they are said.
      const was = told.current ?? (stands && !saving.current ? { use: keyOf(t.id, v.trim(), planned), v, next, plan: planned ?? planOf(t) } : null);
      if (!was || which !== was.use || v !== was.v || next !== was.next) return;
      if (stands) (drafts.delete(t.id), nexts.delete(t.id));
      else (v && drafts.set(t.id, v), next && nexts.set(t.id, next));
      told.current = was;
      setSaved(stands ? was.plan : null);
    };
    useStands.add(heard);
    return () => void useStands.delete(heard);
  }, [t, v, next, planned]);
  useEffect(() => { if (saved === null && told.current !== null) field.current?.focus(); }, [saved]);
  const field = useRef<HTMLTextAreaElement>(null);
  const nextField = useRef<HTMLTextAreaElement>(null);
  const home = useRef<HTMLElement | null>(null);
  useEffect(() => void (home.current = field.current?.closest<HTMLElement>("[data-try]") ?? null), []);
  useFocusWhileMounted(field, () => (home.current?.isConnected ? home.current.querySelector<HTMLElement>("button") : null));
  // A save that fails leaves the box open with every word.
  // Announce and dim both actions while the write is out. Keep focus on the one he pressed if it fails.
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const save = (mine: boolean, goOn = false) => {
    if (saving.current) return;
    saving.current = true;
    told.current = null;
    setPending(true);
    const text = v.trim();
    void onSave(text, mine, mine ? undefined : planned).then((ok) => {
      saving.current = false;
      setPending(false);
      // What the fields hold now, not their drafts: a redo can clear those under a form just drawn with his words.
      const now = field.current ? live.current : { v: drafts.get(t.id) ?? "", next: nexts.get(t.id) ?? "" };
      if (!ok || now.v !== v || now.next !== next) return;
      drafts.delete(t.id);
      if (!mine) nexts.delete(t.id); // a tool has no next plan: the words wait for "Try it again"
      if (!field.current) return;
      // The mole answers words, and only the Mac's AI writes his line.
      if (text && !mine && !PHONE && !goOn) {
        told.current = { use: keyOf(t.id, text, planned), v, next, plan: planned ?? planOf(t) };
        setSaved(told.current.plan);
      }
      else onClose();
    });
  };
  const leave = () => (keeps && (v.trim() || planned) ? save(false, true) : onClose());
  useEffect(() => {
    if (!out) return;
    out.current = saved === null ? leave : onClose;
    return () => void (out.current = null);
  });
  if (saved !== null) return <Told t={t} plan={saved} onward={onward} onClose={onClose} onEscape={onEscape} />;
  const keys = (enter: () => void) => (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    keepKeysIn(e); // ⌘Z still reaches the app history
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!e.repeat) enter();
    } else if (e.key === "Escape") {
      e.preventDefault();
      (onEscape ?? leave)();
    }
  };
  return (
    <div className="try-did">
      {lastTime(t)}
      <label>
        <span>What happened</span>
        <Grow ref={field} className="field" value={v} placeholder="What you did, and why it went that way"
          onChange={(e) => (setV(e.target.value), e.target.value ? drafts.set(t.id, e.target.value) : drafts.delete(t.id))}
          onKeyDown={keys(() => (v.trim() && !next.trim() ? nextField.current?.focus() : save(false)))} />
      </label>
      <label>
        <span>Next time I’ll</span>
        <Grow ref={nextField} className="field" value={next} placeholder="Leave it empty to keep the same plan"
          onChange={(e) => (setNext(e.target.value), e.target.value ? nexts.set(t.id, e.target.value) : nexts.delete(t.id))}
          onKeyDown={keys(() => save(false))} />
      </label>
      {/* On the iPhone saving and going on are one press: no line from the mole comes back to wait for (D477). */}
      {PHONE && keeps ? <div className="try-did-actions" data-one="" onMouseDown={keepField}>
        <button className="pill-btn" aria-disabled={pending || undefined} onClick={leave}>{v.trim() || planned ? `Save and ${skip.toLowerCase()}` : skip}</button>
        <button className="quiz-ghost" aria-disabled={pending || undefined} onClick={() => save(true)}>Part of how I work</button>
      </div> : <div className="try-did-actions" onMouseDown={keepField}>
        {/* Save, not "Again": he looked for Save, and Again is Review's lowest rating (F2312). */}
        <Hint text={<>Save how it went <kbd>↵</kbd></>}>
          <button className="settings-btn" aria-disabled={pending || undefined} onClick={() => save(false)}>Save</button>
        </Hint>
        <Hint text="You can do this now: it becomes a tool beside your goal">
          <button className="settings-btn" aria-disabled={pending || undefined} onClick={() => save(true)}>Part of how I work</button>
        </Hint>
        <Hint text={onEscape ? skip : <>{skip} <kbd>Esc</kbd></>}>
          <button className="settings-btn" aria-disabled={(keeps && pending) || undefined} onClick={onSkip ?? leave}>{skip}</button>
        </Hint>
      </div>}
    </div>
  );
}

/** After the debrief is saved: the plan he goes on with, and the mole's line on it when it comes. */
function Told({ t, plan, onward, onClose, onEscape }: { t: Try; plan: string; onward: string; onClose: () => void; onEscape?: () => void }) {
  const thinks = useThinking(t.id);
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => go.current?.focus({ preventScroll: true }), []);
  return (
    <div className="try-did" onKeyDown={(e) => {
      if (e.key === "Enter" && e.repeat) e.preventDefault(); // the ↵ that saved, held
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      (onEscape ?? onClose)();
    }}>
      {plan && <p className="try-last"><small>Next time</small> {plan}</p>}
      <MoleLine text={thinks ? undefined : moleSaid.get(t.id)} thinks={thinks} spoke />
      <div className="try-did-actions">
        <Hint text={<>{onward} <kbd>↵</kbd></>}>
          <button ref={go} className="settings-btn" onClick={onClose}>{onward}</button>
        </Hint>
      </div>
    </div>
  );
}

/** A try typed here, with no passage behind it: what he'll do, and when. Enter or Add adds it, Esc closes. */
/** A try being typed and left (Back, Esc, or another screen), by skill: the form opens on it again, as the Add box
 *  keeps his words (D342; Codex UX sweep 5). */
const addDrafts = kept<{ plan: string; when: string }>("ore.try-add-drafts", 30 * 24 * 3600_000);

export function AddTry({ skill, from, onAdd, onClose }: { skill: string; /** An answer to turn into a try: it fills I'll, and When has the caret. Its draft is its own. */ from?: { question: string; plan: string }; onAdd: (plan: string, when: string) => Promise<boolean>; onClose: () => void }) {
  const draftKey = from ? `${skill} ${from.question}` : skill;
  const [plan, setPlanState] = useState(() => addDrafts.get(draftKey)?.plan ?? from?.plan ?? "");
  const [when, setWhenState] = useState(() => addDrafts.get(draftKey)?.when ?? "");
  const keep = (p: string, w: string) => (p.trim() || w.trim() ? addDrafts.set(draftKey, { plan: p, when: w }) : addDrafts.delete(draftKey));
  /** He has typed since the add went out: a failed one leaves what he has now. */
  const typed = useRef(false);
  const setPlan = (p: string) => ((typed.current = true), setPlanState(p), keep(p, when));
  const setWhen = (w: string) => ((typed.current = true), setWhenState(w), keep(plan, w));
  const first = useRef<HTMLTextAreaElement>(null);
  useFocusWhileMounted(first, () => document.querySelector<HTMLElement>(".forge-head :is(.icon-btn, .desk-new)"));
  // One add at a time: a double-click or a second Enter while it is out would make the try twice.
  const adding = useRef(false);
  const add = () => {
    if (!plan.trim() || adding.current) return;
    adding.current = true;
    typed.current = false;
    // Out of the drafts while it is being added, so a + opened meanwhile can't add it twice; back if it fails.
    const draft = addDrafts.get(draftKey);
    addDrafts.delete(draftKey);
    void onAdd(plan.trim(), when.trim()).then((ok) => (ok ? onClose() : ((adding.current = false), draft && !typed.current && !addDrafts.get(draftKey) && addDrafts.set(draftKey, draft))));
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
      <Grow ref={from ? undefined : first} className="field" aria-label="I’ll…" placeholder="I’ll…" value={plan} onChange={(e) => setPlan(e.target.value)} onKeyDown={keys} />
      <Grow ref={from ? first : undefined} className="field" aria-label="When…" placeholder="when…" value={when} onChange={(e) => setWhen(e.target.value)} onKeyDown={keys} />
      {/* The pointer's way to add it, as the Add box's ↵ Add is (F306). */}
      <Hint text={<>Add <kbd>↵</kbd></>}>
        <button className="settings-btn" disabled={!plan.trim()} onMouseDown={keepField} onClick={add}>Add</button>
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

export function PlanField({ label, hint, value, draftKey, onSave, onEmpty }: { /** ↵ with nothing typed. */ onEmpty?: () => void; label: string; hint: string; value: string; draftKey: string; onSave: (v: string) => Promise<boolean> }) {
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
  const saveNow = useRef(save);
  useLayoutEffect(() => void (saveNow.current = save));
  useEffect(() => {
    const go = () => saveNow.current();
    // Two can stand for one line (a session's end over the skill page): the last one on is the one in front.
    planFields.set(draftKey, [...(planFields.get(draftKey) ?? []), go]);
    return () => void planFields.set(draftKey, planFields.get(draftKey)!.filter((g) => g !== go));
  }, [draftKey]);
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
            if (onEmpty && !v.trim()) return void (e.repeat || onEmpty());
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
