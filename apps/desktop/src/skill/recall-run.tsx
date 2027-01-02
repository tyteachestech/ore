import { markHabit } from "../try-progress";
// What takes the note's place on a skill's page, Mac and iPhone (D440, D442): writing one part of the note from memory,
// the recap after it, and Ten minutes. The page says where it is drawn; the steps, and where focus goes after them, are here.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { askDig, DigPopup, digResult, useDigAsked } from "../Dig";
import { Formulas } from "../ExerciseText";
import { Did, planOf, TryLine, whenSaid, type Tries } from "../Forge";
import type { useNotes } from "../Notes";
import { ore, type Item, type PartRecall as Recalled, type Skill, type Try } from "../ore";
import { dropHeld, newRun, PartRecall, RecallRecap, useHeld, type RecallRun } from "../PartRecall";
import { SkillRecall, TenStrip, tenStep } from "../SkillPage";
import { afterStep, pickPart, planTen, type Ten, type TenStep } from "../ten-minutes";
import { passageText } from "../text";
import { askable, markAsked, resting, useAskable, useAsksPlans } from "../try-asked";
import type { Notify } from "../util";
import type { noteParts } from "../../../../packages/core/src/note-parts";

export function useSkillRecall({ skill, notes, parts, tries, blocked, place, readNext, notify, host, home, toPart, onStart, onNote, tenButton, onOpenSource, onOpenAt, onPassage, onReviewSkill, onRehearse }: {
  skill: Skill;
  notes: ReturnType<typeof useNotes>;
  parts: ReturnType<typeof noteParts>;
  tries: Tries;
  blocked: boolean;
  /** The skill page or sheet he is on while Ten minutes is picking a part. */
  place?: string | null;
  readNext?: Item;
  notify: Notify;
  /** The note, where each part's Recall is. */
  host: RefObject<HTMLElement | null>;
  /** The page, while its overview is what a recall covers: one started there ends there, on its part of the note. */
  home?: RefObject<HTMLElement | null>;
  toPart: (i: number) => void;
  /** Before one starts from the note: the page shows its note. */
  onStart?: () => void;
  /** After a recap closes, on a page with a keyboard: the caret back in the note. */
  onNote?: () => void;
  /** Where Ten minutes is started, for focus after Stop. */
  tenButton: () => HTMLElement | null;
  onOpenSource: (id: string) => void;
  onOpenAt?: (id: string, at: string) => void;
  onPassage: (t: Pick<Try, "item" | "id">) => void;
  onReviewSkill?: () => void;
  /** Opens the rehearsal of a try. */
  onRehearse: (id: string) => void;
}) {
  // The closed-book popup: the D41 warm-up, or the Dig at his goal (D325).
  const [recalling, setRecalling] = useState<"warm" | "goal" | null>(() => (digResult(skill.id) ? "goal" : null));
  /** The part of the note he is writing from memory (D440), by its place among the parts. */
  const [partAt, setPartAt] = useHeld<number | null>(`${skill.id} part`, null);
  /** One run of recalls, part after part, and whether its recap shows. */
  const [run, setRun] = useHeld<RecallRun>(`${skill.id} run`, newRun);
  const [recap, setRecap] = useHeld(`${skill.id} recap`, false);
  /** Ten minutes on this skill, while it runs (D442), and whether its recall is at Read what you missed. */
  const [planned, setTen] = useHeld<Ten | null>(`${skill.id} ten`, null);
  const [reading, setReading] = useState(false);
  /** Bumped when the strip goes back to Recall: the recall starts again from its field, not where it was. */
  const [round, setRound] = useState(0);
  // A session that ended by offering this skill's dig opens it here.
  const digAsked = useDigAsked();
  useEffect(() => {
    if (!digAsked) return;
    askDig(null);
    if (digAsked === skill.id && skill.goal) setRecalling("goal");
  }, [digAsked, skill.id, skill.goal]);
  // The warm-up stays while he writes his first lines (it would vanish at the first keystroke, as if
  // typing had closed something); it goes once a recall is saved, or on the next visit.
  const [warmUp, setWarmUp] = useState<boolean | null>(null);
  useEffect(() => {
    if (warmUp === null && notes.text !== null) setWarmUp(notes.text === "");
  }, [warmUp, notes.text]);
  const append = useCallback(
    async (t: string, heading: string) => {
      const ok = await notes.append(t, heading);
      if (ok) setWarmUp(false);
      return ok;
    },
    [notes],
  );

  /** The part after `i` with lines under it, for "Next: recall …". */
  const nextPart = (i: number) => parts.findIndex((p, j) => j > i && p.lines.length > 0);
  /** He is done with part `i`: what it showed goes (a recall started there again starts fresh). */
  const leavePart = (i: number) => dropHeld(`${skill.id} ${i} `);
  // Leaving, even briefly, cancels a pending start. A running session still survives a trip to the Reader.
  const launch = useRef(0);
  useLayoutEffect(() => () => { launch.current++; }, [skill.id, place, blocked, recalling]);
  /** Whatever was on ends, and a new run starts. */
  const fresh = () => {
    launch.current++;
    dropHeld(`${skill.id} `);
    setTen(null);
    setReading(false);
    setPartAt(null);
    setRecap(false);
    setRun(newRun());
    onStart?.();
  };
  const start = (i: number) => (fresh(), setPartAt(i));
  /** On the overview: the part itself, else the thing to do next. */
  const homeSpot = (i?: number) => (i === undefined ? null : home?.current?.querySelector<HTMLElement>(`.sh-part[data-part="${i}"]`)) ?? home?.current?.querySelector<HTMLElement>(".sh-ask");
  const endRecall = (i: number) => {
    leavePart(i);
    setPartAt(null);
    backTo(i);
  };
  /** Back beside the part he recalled, once the note is drawn again (its editor is made over some frames): its Recall
   *  knows which drawn heading is that part. */
  const backTo = (i: number) => {
    let n = 0;
    const since = performance.now();
    const back = () => {
      const mark = home ? homeSpot(i) : host.current?.querySelector<HTMLElement>(`.part-recall-mark[data-part="${i}"]`);
      mark?.scrollIntoView({ block: "center" });
      mark?.focus({ preventScroll: true });
      // Asked again while the page behind the iPhone's sheet is still out of reach: that drops the focus (F2366).
      if (mark && document.activeElement === mark) return;
      if (++n < 120 || performance.now() - since < 2000) requestAnimationFrame(back);
      else if (!mark && !home) toPart(i);
    };
    requestAnimationFrame(back);
  };
  const nowTry = tries.ts?.find((t) => t.active);
  /** The plan a recap sends him on to: the one he is trying, else his first with a When. */
  const toRehearse = skill.archived ? undefined : nowTry?.when ? nowTry : tries.ts?.find((t) => t.status === "open" && t.when);
  /** Its try is asked about only if not asked today (Review's check-in) and not just written up (F2301). */
  const asksPlans = useAsksPlans(), askTry = useAskable(nowTry) && asksPlans;
  // Asked in this run and not written up yet: he can go back to it, though it counts as asked for today.
  const tryStays = !!nowTry && planned?.opened === nowTry.id && !resting(nowTry) && asksPlans;
  // Review may have asked while he recalled the note. Keep an open form when it marks itself asked.
  const ten = planned && planned.at !== "try" && !askTry && !tryStays
    ? { ...planned, steps: planned.steps.filter(s => s !== "try") }
    : planned;
  // Asked here, so Review's check-in leaves it for today.
  useEffect(() => {
    if (ten?.at !== "try" || !nowTry) return;
    markAsked(nowTry.id);
    setTen((t) => t && { ...t, opened: nowTry.id });
  }, [ten?.at, nowTry?.id]);
  /** Once run on this visit, the button stays where Stop puts focus back, even when its try was just asked (F2255). */
  const [tenRan, setTenRan] = useState(false);
  /** Something to do in it: a part to recall or a try to check in on. */
  const canTen = !skill.archived && (pickPart(parts, []) !== null || askTry || !!ten || tenRan);
  /** Starts Ten minutes on the part he has gone longest without recalling. */
  const startTen = async () => {
    const request = ++launch.current;
    const recalls = await ore<Recalled[]>("recall-part", skill.id, "--list").catch(() => []);
    if (request !== launch.current) return;
    const plan = planTen(pickPart(parts, recalls), !!nowTry && asksPlans && askable(nowTry)); // read now: asked since the last draw
    if (!plan) return notify("Nothing for Ten minutes yet: your try was asked about lately, and the note has no part to recall.", "info");
    setTenRan(true);
    // A recall or recap he started it from ends: Stop comes back to the note, not to that.
    fresh();
    setTen(plan);
  };
  /** Stop or Esc: back on the note, at the button that started it. What he wrote in a recall stays a draft. */
  const stopTen = () => {
    if (ten?.part != null) leavePart(ten.part);
    setTen(null);
    setReading(false);
    tenBack.current = true;
  };
  // After the commit that closed it: on the iPhone the page stays inert until its sheet has gone, and a focus
  // asked for in the next frame could land before that and be dropped (F2255).
  const tenBack = useRef(false);
  useEffect(() => {
    if (ten || !tenBack.current) return;
    tenBack.current = false;
    tenButton()?.focus();
  }, [ten]);
  const tenTo = (at: TenStep) => {
    if (at === "try" && (!asksPlans || !nowTry || !(tryStays || askable(nowTry)))) at = "recap";
    if (ten?.part != null && at !== "read") leavePart(ten.part);
    setReading(false);
    if (at === "recall") setRound((r) => r + 1);
    setTen((t) => t && { ...t, at });
  };

  const openAt = onOpenAt ?? ((id: string) => onOpenSource(id));
  /** Leaves the recap (of Ten minutes, or of a recall) for the Dig, Review or a source. */
  const recapOf = (leave: () => void) => ({
    skill, run, readNext, overview: !!home,
    onDig: skill.goal ? () => (leave(), setRecalling("goal")) : undefined,
    rehearse: toRehearse && { t: toRehearse, go: () => (leave(), onRehearse(toRehearse.id)) },
    onReview: onReviewSkill && (() => (leave(), onReviewSkill())),
    onOpenSource: (id: string) => (leave(), onOpenSource(id)),
  });
  const recallOf = (i: number) => ({
    skill, part: parts[i]!.heading, lines: parts[i]!.lines, at: i, blocked, overview: !!home,
    added: run.added,
    add: (r: Recalled) => {
      // Two parts can share a heading. Take back only this append, and only in this run.
      const step = { attempt: r.id, part: r.part };
      return notes.append(r.text, r.part, i, false, on => setRun(current => current.id !== run.id ? current : {
        ...current, added: on ? [...current.added, step] : current.added.filter(a => a !== step),
      }));
    },
    onRun: setRun, onOpenAt: openAt,
  });
  const closeRecap = () => {
    setRecap(false);
    if (home) requestAnimationFrame(() => homeSpot()?.focus({ preventScroll: true }));
    else onNote?.();
  };
  const view = ten ? (
    <>
      <TenStrip skill={skill} ten={ten} at={ten.at === "recall" && reading ? "read" : ten.at} onStep={tenTo} onStop={stopTen} />
      {ten.at === "recall" && ten.part !== null && parts[ten.part] ? (
        <PartRecall
          key={`ten ${ten.part} ${round}`}
          {...recallOf(ten.part)}
          onNext={() => {}}
          onRecap={() => tenTo("recap")}
          onClose={stopTen}
          ten={{
            step: (s) => `${tenStep(ten, s)} · `,
            onward: afterStep(ten, "recall") === "try" ? "Next: your try" : "Next: the recap",
            go: () => tenTo(afterStep(ten, "recall")),
            onPhase: setReading,
          }}
        />
      ) : ten.at === "try" && nowTry ? (
        <section className="part-recall ten-try" aria-labelledby="part-recall-title">
          <p className="eyebrow">{tenStep(ten, "try")} · Your try</p>
          <h2 id="part-recall-title"><TryLine t={nowTry} /></h2>
          {nowTry.when && <p className="quiet">{whenSaid(nowTry.when)}</p>}
          {!nowTry.point && planOf(nowTry) && <p className="quiet">“<Formulas text={passageText(nowTry.exact, true)} />”</p>}
          <p className="part-ask">Did it come up?</p>
          <Did
            key={nowTry.id}
            t={nowTry}
            skip="Not yet"
            onSkip={() => { markHabit(nowTry.id, { notYet: new Date().toISOString() }); tenTo("recap"); }}
            onward="Next: the recap"
            onSave={(text, mine, next) => {
              const use = Symbol();
              return tries.did(nowTry, text, mine, next, on => setRun(r => {
                // Undo only this use. Redo only over the same recap it originally changed.
                if (r.use !== (on ? run.use : use)) return r;
                return { ...r, use: on ? use : run.use, tried: on ? text : run.tried };
              }));
            }}
            onClose={() => tenTo("recap")}
            onEscape={stopTen}
          />
        </section>
      ) : (
        <RecallRecap ten {...recapOf(() => setTen(null))} onClose={stopTen} />
      )}
    </>
  ) : recap ? (
    <RecallRecap {...recapOf(() => setRecap(false))} onClose={closeRecap} />
  ) : partAt !== null && parts[partAt] ? (
    <PartRecall
      key={partAt}
      {...recallOf(partAt)}
      next={nextPart(partAt) >= 0 ? parts[nextPart(partAt)]!.heading : undefined}
      onRecap={() => (leavePart(partAt), setPartAt(null), setRecap(true))}
      onNext={() => (leavePart(partAt), setPartAt(nextPart(partAt)))}
      onClose={() => endRecall(partAt)}
    />
  ) : null;

  return {
    /** What stands in the note's place, or nothing. */
    view,
    ten: !!ten,
    /** One of these has the page or its keys. */
    busy: !!recalling || partAt !== null || recap || !!ten,
    warmUp,
    start,
    whole: setRecalling,
    onTen: canTen ? () => void startTen() : undefined,
    /** The iPhone's close (its X, a pull down): what each view's own Back does. */
    close: () => (ten ? stopTen() : recap ? closeRecap() : partAt !== null && endRecall(partAt)),
    popup: recalling === "warm" ? (
      <SkillRecall skill={skill} blocked={blocked} append={append} onClose={() => setRecalling(null)} />
    ) : recalling === "goal" && skill.goal ? (
      <DigPopup skill={skill} blocked={blocked} append={append} notify={notify} onPassage={onPassage} onClose={() => setRecalling(null)} />
    ) : null,
  };
}
