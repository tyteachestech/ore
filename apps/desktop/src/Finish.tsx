import { hasMark } from "../../../packages/core/src/marks";
import { passageText, readTo, stopsPartway } from "../../../packages/core/src/text-map";
import { KeyPointIcon, KeyPointOff, CaretDown, CaretUp, Check, Circle, CircleHalf, MagnifyingGlass, X } from "./icons";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Grow } from "./Grow";
import { draftExercises, drafting, isDrafting } from "./drafting";
import { ExerciseText } from "./ExerciseText";
import { spoken } from "./math-md";
import { escTaken, Hint } from "./Hint";
import { inTextField, is } from "./keys";
import { cancelOre, ore, oreJob, opt, PHONE, whileOut, type Annotation, type Doc, type Evidence, type Feedback, type Prequestion, type Skill } from "./ore";
import { leftForMac } from "./home-path";
import { statusArgs } from "./list-actions";
import { stampBefore, VIDEO_END } from "./transcript";
import { errorText, focusPicked, inQuotes, kept, stepLabel, type Notify } from "./util";
import { Spinner, OVER_MS, useLate, Working } from "./Working";

/** What Finish needs from the source note: wait for a pending edit before the CLI appends to notes.md, then show the
 *  file, with what he has typed since (Finish closes while it saves). */
type NotesSync = { flushNotes: () => Promise<boolean>; onNotes: () => void };

/** The source behind the quiz panel: null keeps it blurred (D52); otherwise it shows, stepping
 *  through `quotes` with `at` the current one (D55). */
export type Reveal = { quotes: Evidence[]; at: number } | null;

type Props = NotesSync & {
  doc: Doc;
  /** How far he got (D100): the body offset of the furthest point read or played, if he has been in it. */
  reached?: number;
  /** His source note, null while it loads: it holds what he wrote on where he'd use this at an earlier finish. */
  notes?: string | null;
  blocked: boolean;
  setReveal: (r: Reveal) => void;
  /** The passage the stepper is on: whether it is a key point already, and the one click that marks it. */
  keyPoint?: { on: boolean; toggle: () => void };
  /** `saved`: what this finish wrote before he chose to keep reading. */
  onCancel: (saved?: Partial<Doc>) => void;
  onDone: () => void;
  /** Finish has saved all it has (true), or a save after Done failed and it stays open with his work (false): the
   *  phone keeps Finish open for a relaunch only while something is left to save. */
  onMarked?: (saved: boolean) => void;
  /** The library's skills, for the colour of the finished burst (D153). */
  skills?: Skill[];
  /** In a course (D79): the lesson to read next, which the closing card can open instead of going back. */
  nextLesson?: { title: string; open: () => void };
  notify: Notify;
  /** Resolves once the highlight writes he made in the reader have landed (a type he just picked may still be saving). */
  highlightsSaved?: () => Promise<void>;
};

const SURE = ["Guess", "Think so", "Sure"] as const;

// Typed text survives closing the panel (Esc) and reopening it while the reader stays open (D52).
type Draft = { step: number; recall: string; answers: string[]; conf: (number | undefined)[]; use: string; when?: string; leave: string; qs: Prequestion[]; feedback?: boolean; unsaved?: boolean };
const drafts = new Map<string, Draft>();
/** It survives quitting the app too (for a day, `kept`), once he has typed something: kept without the questions
 *  (they are read from the source again) but with what they were and when it was written, so a draft for questions
 *  since rewritten, or older than a recall recorded since, goes instead of answering something else. */
type KeptDraft = Omit<Draft, "qs"> & { asked: string };
const keptDrafts = kept<KeptDraft>("ore.finish-drafts");
const askedIn = (qs: Prequestion[]) => JSON.stringify(qs.map((q) => q.q));
function keptDraft(doc: Doc): Draft | undefined {
  const k = keptDrafts.get(doc.id);
  if (!k) return undefined;
  const qs = doc.prequestions ?? [];
  if (k.asked !== askedIn(qs) || (doc.recall && Date.parse(doc.recall.at ?? "") > (keptDrafts.at(doc.id) ?? 0))) return void keptDrafts.delete(doc.id);
  const { asked: _asked, ...d } = k;
  return { ...d, qs };
}
const dropDraft = (id: string) => (drafts.delete(id), keptDrafts.delete(id));

/** How far a finish covers (D100), or undefined for all of it: the furthest he read on this device (`here`), marked, or
 *  had read when he finished on the other one, which leaves its questions for the Mac (F738). That finish saves where he
 *  stopped, so his recall with no such place covers the whole source. */
export function finishedTo(doc: Doc, here: number, marks: { exact: string; start: number; end: number }[]): number | undefined {
  if (doc.recall && doc.reached === undefined && doc.prequestions?.length) return undefined;
  return readTo(doc.body, Math.max(here, doc.reached ?? 0) || Infinity, marks);
}

/** The finish step as a quiz panel beside the blurred source (D52 to D56): free recall first, then
 *  each prequestion is answered, rated for confidence and checked against its key points, with the
 *  source shown only after the attempt. */
export function Finish({ doc, reached, notes, blocked, setReveal, keyPoint, onCancel, onDone, onMarked, nextLesson, notify, flushNotes, onNotes, skills, highlightsSaved }: Props) {
  // The finished badge bursts in the colour of the source's first coloured skill (D153).
  const burstColor = doc.skills.map((id) => skills?.find((s) => s.id === id)?.color).find(Boolean);
  const draft = drafts.get(doc.id) ?? keptDraft(doc);
  const [qs, setQs] = useState<Prequestion[]>(draft?.qs ?? doc.prequestions ?? []);
  /** "Skip a part of this source?" (D100): his words, sent to the AI with the recall. */
  const [leave, setLeave] = useState(draft?.leave ?? doc.leave_out?.text ?? "");
  // Stopped before the last few lines: the finish covers what he reached, shown as where he stopped.
  const partway = reached !== undefined && stopsPartway(doc.body, reached);
  const upTo = useMemo(() => partway ? (stampBefore(doc.body, reached) ?? headingBefore(doc.body, reached, doc.title)) : undefined, [partway, doc.body, reached, doc.title]);
  const [step, setStep] = useState(draft?.step ?? 0); // 0 recall, 1..n questions, n + 1 done
  const [recall, setRecall] = useState(draft?.recall ?? doc.recall?.text ?? "");
  /** Marked done without saving it: the receipt leaves it out, and it stays in the panel for an Undo to go back to. */
  const [unsaved, setUnsaved] = useState(draft?.unsaved ?? false);
  const [answers, setAnswers] = useState(() => draft?.answers ?? qs.map((q) => q.after ?? ""));
  const [conf, setConf] = useState<(number | undefined)[]>(() => draft?.conf ?? qs.map((q) => q.confidence));
  /** What he will try, or, for a source in no skill, where he would use it and what it connects to. */
  const [use, setUse] = useState(draft?.use ?? "");
  const [when, setWhen] = useState(draft?.when ?? "");
  const trySkill = doc.skills.find((id) => skills?.some((s) => s.id === id && !s.archived));
  /** Marked done by "Just mark done"; otherwise the closing card asks, Done or Keep reading (2026-10-31). */
  const [marked, setMarked] = useState(false);
  const [checked, setChecked] = useState<boolean[]>(() => qs.map(() => false));
  const [saving, setBusy] = useState(false);
  /** "Just mark done" is saving: its own button says so. */
  const [skipping, setSkipping] = useState(false);
  const busy = saving || skipping;
  const [pointsError, setPointsError] = useState<string | null>(null);
  const [checking, setChecking] = useState<Set<number>>(new Set());
  /** Why a question's check failed, by question: one that fails after he has moved on is not the next one's. */
  const [checkErrors, setCheckErrors] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<Feedback | string | null>(null); // a string is an error
  const feedbackRun = useRef<Promise<unknown> | null>(null);
  /** His recall is saved and wants feedback, which starts on the closing card: it reads the quiz's answers too, and
   *  started before them it was refused as stale once one was saved (simulated learner run, 2026-11-26). */
  const [wantFeedback, setWantFeedback] = useState(draft?.feedback ?? false);
  const [at, setAt] = useState(0);
  const moved = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLElement>(null);
  // The questions in this finish: the ones a partway finish left out are skipped (D100).
  /** iPhone: a question whose key points the Mac hasn't found can't be checked there (AI runs on the Mac, D78.3):
   *  asked anyway, it showed no answer, key point or passage to learn from (F738). It waits for the Mac's Finish,
   *  so the phone's saves the recall and leaves the source in To read. */
  const held = PHONE ? qs.filter((p) => !p.skipped && !p.points).length : 0;
  const shown = qs.map((_, i) => i).filter((i) => !qs[i]!.skipped && !(PHONE && !qs[i]!.points));
  const n = shown.length;
  const qi = step >= 1 && step <= n ? shown[step - 1]! : -1;
  const q = qi >= 0 ? qs[qi]! : null;
  const isChecked = qi >= 0 && checked[qi]!;

  useEffect(() => {
    drafts.set(doc.id, { step, recall, answers, conf, use, when, leave, qs, feedback: wantFeedback, unsaved });
    // Once the source is Done only the closing card's line is his unsaved work.
    const typed = marked ? !!(use.trim() || when.trim()) : wantFeedback || recall !== (doc.recall?.text ?? "") || answers.some((a, i) => a !== (qs[i]?.after ?? "")) || !!use.trim() || !!when.trim() || leave !== (doc.leave_out?.text ?? "");
    if (typed) keptDrafts.set(doc.id, marked ? { step, recall: "", answers: [], conf: [], use, when, leave: "", asked: askedIn(qs) } : { step, recall, answers, conf, use, when, leave, feedback: wantFeedback, unsaved, asked: askedIn(qs) });
    else keptDrafts.delete(doc.id);
  }, [doc.id, step, recall, answers, conf, use, when, leave, qs, marked, wantFeedback, unsaved]);

  // D56: key points for every prequestion, written while he does the free recall.
  const pointsRun = useRef<Promise<unknown> | null>(null);
  /** The key points are being found: what Continue waits for when a part is to be left out. */
  const [finding, setFinding] = useState(false);
  const loadPoints = () => {
    if (PHONE || !qs.length || qs.every((p) => p.points)) return; // the phone can't find them: those questions wait (`held`)
    setPointsError(null);
    setFinding(true);
    pointsRun.current = ore<{ prequestions: Prequestion[] }>("key-points", doc.id).finally(() => setFinding(false)).then(
      (r) => {
        // An empty reply would leave "Finding the key points…" up forever; say it failed instead.
        if (!r?.prequestions?.some((p) => p.points?.length)) return setPointsError("No key points came back.");
        setQs((cur) => cur.map((p, i) => ({ ...p, points: p.points ?? r.prequestions[i]?.points })));
      },
      (e) => setPointsError(errorText(e)),
    );
  };
  useEffect(loadPoints, []);

  // Once a question is checked and its key points exist, the AI marks what the answer covered.
  const runCheck = (i: number) => {
    setCheckErrors(({ [i]: _, ...others }) => others);
    setChecking((s) => new Set(s).add(i));
    ore<Prequestion>("check", doc.id, String(i + 1)).then(
      // The check can leave out a key point the question never asked for, so its points come with its marks.
      (p) => setQs((cur) => cur.map((x, j) => (j === i ? { ...x, points: p.points, check: p.check } : x))),
      (e) => setCheckErrors((all) => ({ ...all, [i]: errorText(e) })),
    ).finally(() => setChecking((s) => (s.delete(i), new Set(s))));
  };
  useEffect(() => {
    if (qi < 0 || !isChecked || !q || !order.length || q.check || q.after === "no idea" || checking.has(qi)) return;
    runCheck(qi);
  }, [qi, isChecked, q?.points, q?.check]);

  /** After a failed AI step: ask again for what's missing (the key points, or the check). */
  const retry = () => {
    if (!q?.points) return loadPoints();
    runCheck(qi);
  };

  // No idea covers nothing, so there is nothing to ask the AI (F2315).
  const noIdea = q?.after === "no idea";
  const cov = q?.check?.covered ?? (noIdea ? q?.points?.map(() => false) : undefined);
  // Passages for the checked question: missed points first once the marks are in (D54, D55). A point found only past
  // where he stopped is no miss of his: it stays in the saved key, for a later finish.
  const order = useMemo(() => {
    if (!q?.points) return [];
    const idx = q.points.map((_, i) => i).filter((i) => !partway || !q.points![i]!.evidence.length || q.points![i]!.evidence.some((e) => e.start < reached!));
    const covered = q.check?.covered;
    return covered ? [...idx.filter((i) => !covered[i]), ...idx.filter((i) => covered[i])] : idx;
  }, [q?.points, q?.check?.covered]);
  const passages = useMemo(() => {
    const byStart = new Map<number, { e: Evidence; points: Set<number> }>();
    for (const i of order) for (const e of q!.points![i]!.evidence) {
      const passage = byStart.get(e.start);
      if (passage) {
        passage.points.add(i);
        // Two points can quote from one start: the longer quote holds the words of both.
        if (e.end > passage.e.end) passage.e = e;
      }
      else byStart.set(e.start, { e, points: new Set([i]) });
    }
    return [...byStart.values()];
  }, [order]);
  useEffect(() => {
    setAt((a) => (moved.current ? Math.min(a, Math.max(0, passages.length - 1)) : 0));
  }, [passages]);
  useEffect(() => {
    setReveal(isChecked || step > n ? { quotes: passages.map((p) => p.e), at: Math.min(at, Math.max(0, passages.length - 1)) } : null);
  }, [isChecked, step, passages, at]);
  useEffect(() => () => setReveal(null), []);

  useEffect(() => {
    moved.current = false;
    setAt(0);
    if (isChecked || step > n) return panel.current?.focus();
    // A field holding what he wrote last time (finishing again) takes the caret at its end, as Notes does.
    const f = field.current;
    f?.focus();
    f?.setSelectionRange(f.value.length, f.value.length);
  }, [step, isChecked]);

  /** Saving the recall failed: offer a way out that doesn't need it. */
  const [recallFailed, setRecallFailed] = useState(false);

  const [moment, setMoment] = useState(false);
  // A source is finished at the status write, even if he leaves the Reader before it lands.
  // Only the explicit Done closes the Reader. Either exit drafts once and reveals the same step.
  const away = useRef(false);
  const complete = useRef<((left: boolean) => void) | null>(null);
  useEffect(() => {
    away.current = false;
    return () => {
      away.current = true;
      complete.current?.(true);
    };
  }, []);

  async function markDone() {
    const message = `Finished ${inQuotes(doc.title)}`;
    let active = true;
    let started = false;
    let gone: (() => void) | undefined;
    // A drafting failure waits until he is back from the panel, in front of “Finished …”.
    const back = new Promise<void>((ok) => (gone = ok));
    const draft = () => {
      if (!active) {
        started = false; // Undo during feedback. A later Redo can still draft.
        return;
      }
      return draftExercises(doc.id, doc.title, ore, notify, back);
    };
    const finishWork = (left: boolean) => {
      if (!active) return;
      if (!started && !PHONE) {
        started = true;
        // Include what he missed in the rubrics. Review counts this wait as drafting (F734).
        const feedback = feedbackRun.current;
        if (feedback) void drafting(doc.id, feedback.then(draft, draft));
        else void draft();
      }
      if (left && gone) {
        forget.show?.(message + (isDrafting(doc.id) ? " · drafting its exercises" : ""));
        gone();
        gone = undefined;
      }
    };
    const restore = async (on: boolean) => {
      if (!on) active = false;
      try {
        await ore("status", doc.id, ...statusArgs(doc, on ? "done" : "reading")); // a source Done before keeps its first date
        active = on;
      } catch (e) {
        active = !on;
        if (away.current) finishWork(true);
        throw e;
      }
      if (!away.current) {
        setMarked(on);
        onMarked?.(on);
      } else if (on) finishWork(true);
    };
    const forget = notify(message, "pending", () => restore(false), () => restore(true));
    const write = ore("status", doc.id, "done");
    forget.hold(write);
    await write;
    // Undo may already be waiting on this write when he leaves the Reader.
    if (forget.live?.() === false) active = false;
    complete.current = finishWork;
    if (away.current) finishWork(true);
    else setMarked(true);
    // The recall and answers he didn't save are left behind with the source Done; only the closing card's line remains.
    dropDraft(doc.id);
  }

  /** Some questions are to be left out before the quiz (D100). */
  const scoped = !!qs.length && (partway || !!leave.trim() || !!doc.leave_out || qs.some((p) => p.skipped));
  /** Continue has waited well past the usual for the AI that says which: he is told, and offered the questions as they are. */
  const goOn = useRef(() => {});
  const stuck = useLate(busy && step === 0 && scoped, OVER_MS);
  /** D100: before the questions, leave out the ones past where he stopped or that his note rules out
   *  (that needs the key points, being found meanwhile). Returns how many questions are left. `quiz` false: none will be
   *  asked, so where he stopped and his words are only saved, for the drafting, and nothing waits for the AI. */
  async function applyScope(quiz = true): Promise<number | null> {
    // With no questions yet, where he stopped is saved for the ones still to come; read to the end since, that place goes.
    if (!scoped && !partway && doc.reached === undefined) return n;
    quiz &&= scoped;
    const args = [doc.id, ...(partway ? [opt("reached", String(reached))] : []), ...(leave.trim() ? [opt("leave-out", leave.trim())] : [])];
    const job = `scope-${doc.id}`;
    // He need not wait for an AI that doesn't answer: past the usual time he may go on, with every question. That stops
    // the run (landing later, it would leave out questions he has answered by then), and saves where he stopped and his
    // words without it: the drafting keeps to them (D100).
    let on = false;
    const goingOn = new Promise<null>((go) => (goOn.current = () => ((on = true), go(null))));
    let r: { prequestions: Prequestion[] };
    try {
      r = (quiz ? await Promise.race([goingOn, (pointsRun.current ?? Promise.resolve()).then(() => (on ? null : oreJob<typeof r>(job, null, "scope", ...args)))]) : null)
        ?? (await cancelOre(job), await ore<typeof r>("scope", ...args, "--no-ai"));
    } catch (e) {
      // His recall and note stay; Continue tries again.
      notify(`Couldn’t leave that out: ${errorText(e)} Try again, or clear “Skip a part of this source?”.`, "error");
      return null;
    }
    const { prequestions } = r;
    setQs((cur) => cur.map((p, i) => ({ ...p, points: p.points ?? prequestions[i]?.points, skipped: prequestions[i]?.skipped })));
    return prequestions.filter((p) => !p.skipped).length;
  }

  async function submitRecall() {
    setBusy(true);
    try {
      // The recall lands in the note and comes back as its text: not over a draft that failed to save.
      if (!(await flushNotes())) return;
      const left = await applyScope();
      if (left === null) return;
      if (recall.trim()) {
        await ore("recall", doc.id, opt("text", recall.trim()));
        setUnsaved(false);
        onNotes();
        // Feedback on the recall is AI, which the phone can't run (D78.3): nothing to wait for or fail.
        if (!PHONE) setWantFeedback(true);
      }
      setStep(1);
    } catch (e) {
      notify(errorText(e, "save your recall"), "error");
      setRecallFailed(true);
    } finally {
      setBusy(false);
    }
  }

  /** One answer write at a time: ⌘⌫ while Check saves would replace his answer with "no idea". */
  const answering = useRef(false);
  async function check(noIdea = false) {
    if (qi < 0 || answering.current) return;
    const text = noIdea ? "no idea" : answers[qi]!.trim();
    if (!text) return field.current?.focus();
    answering.current = true;
    setBusy(true);
    try {
      const args = ["prequestion", doc.id, String(qi + 1), opt("after", text)];
      if (conf[qi] && !noIdea) args.push(opt("confidence", String(conf[qi])));
      const p = await ore<Prequestion>(...args);
      setQs((cur) => cur.map((x, j) => (j === qi ? { ...x, after: p.after, confidence: p.confidence, points: p.points ?? x.points, check: p.check } : x)));
      if (noIdea) {
        setAnswers((v) => v.map((x, j) => (j === qi ? "no idea" : x)));
        setConf((v) => v.map((x, j) => (j === qi ? undefined : x))); // saved with none: he wasn't sure of an answer he didn't give
      }
      setChecked((v) => v.map((x, j) => (j === qi ? true : x)));
    } catch (e) {
      notify(errorText(e), "error");
    } finally {
      answering.current = false;
      setBusy(false);
    }
  }

  const next = () => setStep(step + 1);

  const saveUse = () => trySkill ? ore("try", opt("skill", trySkill), opt("plan", use.trim()), ...(when.trim() ? [opt("when", when.trim())] : [])) : ore("notes", doc.id, opt("append", use.trim()), opt("heading", "Use and connections")).then(onNotes);
  const used = notes?.match(/(?:^|\n)## Use and connections\n([\s\S]*?)(?=\n## |$)/)?.[1]!.trim();

  /** A moment with nothing to do in it is no try yet: Done asks for the rest, and leaving keeps it for the next Finish. */
  const half = !!trySkill && !!when.trim() && !use.trim();
  const askRest = () => panel.current?.querySelector<HTMLElement>("#quiz-use")?.focus();
  const letGo = () => {
    dropDraft(doc.id);
    if (half) keptDrafts.set(doc.id, { step: 0, recall: marked ? "" : recall, answers: qs.map((q) => q.after ?? ""), conf: qs.map((q) => q.confidence), use: "", when, leave: marked ? "" : leave, asked: askedIn(qs) });
  };

  // Keep Undo behind the optional line and the closing moment.
  const finish = (then?: () => void) => whileOut(finishNow(then));
  async function finishNow(then?: () => void) {
    setBusy(true);
    try {
      if (!marked) await markDone();
      if (use.trim()) await saveUse();
    } catch (e) {
      notify(errorText(e), "error");
      if (!away.current) onMarked?.(false);
      setBusy(false);
      return;
    }
    if (!away.current) onMarked?.(true);
    letGo();
    // Drafting starts at once, so a window closed during the moment still drafts the cards.
    complete.current?.(false);
    // Done on "Done with this source?": a second of "Source finished" before going back (D106).
    if (!marked) {
      setMoment(true);
      await new Promise((go) => setTimeout(go, 1100));
    }
    if (!away.current) (then ?? onDone)();
    complete.current?.(true);
  }

  /** Quizzed without finishing: the source stays in To read and nothing is drafted yet; the next
   *  Finish starts a fresh quiz over what he has read by then (D100). */
  async function keepReading() {
    setBusy(true);
    try {
      if (use.trim()) await saveUse();
    } catch (e) {
      notify(errorText(e), "error");
      setBusy(false);
      return;
    }
    letGo();
    if (held && !partway) leftForMac(doc.id);
    onCancel({
      prequestions: qs,
      reached: partway ? reached : undefined,
      leave_out: leave.trim() ? { text: leave.trim() } : undefined,
      ...(recall.trim() && { recall: { at: new Date().toISOString(), text: recall.trim() } }),
    });
  }

  /** "Just mark done": straight to the closing card. Leaving it starts drafting. */
  async function skipQuiz() {
    setSkipping(true);
    try {
      const left = await applyScope(false);
      if (left === null) return;
      await markDone();
      if (away.current) return;
      onMarked?.(true);
      setUnsaved(true);
      setStep(left + 1);
    } catch (e) {
      notify(errorText(e), "error");
    } finally {
      setSkipping(false);
    }
  }

  // The closing card counts what he made from this source, read fresh (highlights made while
  // reading live in the reader, not in `doc`). The cards Done drafts aren't there yet, so cards aren't counted.
  const [made, setMade] = useState<{ highlights: number; questions: number } | null>(null);
  useEffect(() => {
    if (step <= n) return;
    // After his last highlight writes land: a question he marked just before Finish would count as a plain highlight.
    void (highlightsSaved?.() ?? Promise.resolve()).then(() => ore<{ annotations: Annotation[] }>("show", doc.id)).then(
      (d) => {
        const live = d.annotations.filter((a) => a.status !== "deleted");
        setMade({ highlights: live.length, questions: live.filter((a) => hasMark(a, "question")).length });
      },
      () => {},
    );
  }, [step > n]);

  const askFeedback = () => {
    setFeedback(null);
    feedbackRun.current = ore<Feedback>("recall", doc.id, "--feedback").then(setFeedback, (e) => setFeedback(errorText(e)));
  };
  useEffect(() => {
    if (step <= n || !wantFeedback || feedbackRun.current) return;
    askFeedback();
    setWantFeedback(false);
  }, [step > n, wantFeedback]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Leaving the closing card any way (Done, Esc, ×) finishes, so the cards always get drafted.
   *  Not while Done is saving or its moment shows: that would append his note and draft twice. */
  const close = () => (step <= n ? onCancel() : busy ? undefined : marked ? void finish() : void keepReading());

  /** One correction at a time (the marks wait while one saves); a failed one puts the saved marks back. */
  const flipping = useRef(false);
  const [marking, setMarking] = useState(false);
  async function flip(i: number) {
    if (qi < 0 || !q?.check || flipping.current) return;
    const was = q.check;
    const covered = was.covered.map((c, j) => (j === i ? !c : c));
    const k = qi;
    flipping.current = true;
    setMarking(true);
    setQs((cur) => cur.map((x, j) => (j === k ? { ...x, check: { ...x.check!, covered, edited: true } } : x)));
    try {
      await ore("check", doc.id, String(k + 1), opt("covered", covered.map((c) => (c ? "1" : "0")).join(",")));
    } catch (e) {
      setQs((cur) => cur.map((x, j) => (j === k ? { ...x, check: was } : x)));
      notify(errorText(e), "error");
    } finally {
      flipping.current = false;
      setMarking(false);
    }
  }

  const go = (to: number) => {
    if (!passages.length) return;
    moved.current = true;
    setAt((to + passages.length) % passages.length);
  };

  /** Picks how sure he is; picking the same one again clears it. */
  const pickSure = (n: number) => {
    // While Check saves, how sure he was is what it saves.
    if (busy) return;
    setConf((v) => v.map((x, j) => (j === qi ? (x === n ? undefined : n) : x)));
  };

  const primary = () => {
    if (busy) return;
    if (step > n && half) return askRest();
    if (step === 0) void submitRecall();
    else if (qi >= 0 && !isChecked) void check();
    else if (qi >= 0) next();
    else if (held && !marked) void keepReading();
    else void finish();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || e.isComposing || (e.key === "Escape" ? escTaken(e) : e.defaultPrevented)) return;
      const t = e.target as HTMLElement;
      const typing = inTextField(e);
      if (t.closest?.(".tutor") || (typing && !panel.current?.contains(t))) return;
      if (is(e, "finish")) {
        e.preventDefault();
        primary();
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (q && !isChecked && is(e, "no-idea")) {
        // The same keys as Review (D59): ⌘⌫ No idea, 1 to 3 how sure.
        e.preventDefault();
        void check(true);
      } else if (q && !isChecked && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && /^Digit[1-3]$/.test(e.code)) {
        e.preventDefault();
        pickSure(Number(e.code.slice(5)));
      } else if ((isChecked || step > n) && !typing && (is(e, "passage-next") || is(e, "passage-prev"))) {
        e.preventDefault();
        go(at + (is(e, "passage-next") ? 1 : -1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const segments = [0, ...shown.map((_, k) => k + 1)].map((s) => (s < step || (s === step && isChecked) ? "done" : s === step ? "now" : ""));
  const got = order.filter((i) => cov?.[i]).length;
  /** Its key points came after the scope was set (Go on), and all lie past where he stopped: nothing to mark. */
  const ahead = !!q?.points?.length && !order.length;
  const verdict = !cov || ahead ? null : got === order.length ? "yes" : got > 0 ? "part" : "no";
  // The AI step failed (its error shows below): stop saying it is still working.
  const why = q?.points ? checkErrors[qi] : pointsError;
  const failed = !verdict && !!why;
  // Still waiting on the AI: the badge spins, and past 5 s it says how long this takes.
  const waiting = isChecked && !verdict && !failed && !ahead;
  const late = useLate(waiting);
  const over = useLate(waiting, OVER_MS);

  return (
    <QuizPanel segments={step <= n ? segments : segments.map(() => "done")} onClose={close} panelRef={panel}>
      {step === 0 && (
        <>
          <div className="quiz-kicker">Recall</div>
          <h2 className="quiz-q recall">What do you remember from “{doc.title}”?</h2>
          <p className="quiz-sub">{upTo ? `Everything up to ${upTo}, in your own words.` : "Everything, in your own words."}</p>
          <Grow ref={field} className="field quiz-answer tall" aria-label="Free recall" value={recall} onChange={(e) => setRecall(e.target.value)} readOnly={busy} placeholder="In your own words…" />
          {qs.length > 0 && (
            <input
              className="field quiz-leave"
              aria-label="Skip a part of this source?"
              // The iPhone's field is 320pt of 16pt text: the full line would be cut there, so it drops three words.
              placeholder={PHONE ? "Skip a part? Like “the coding part”" : "Skip a part of this source? Like “the coding part”"}
              value={leave}
              onChange={(e) => setLeave(e.target.value)}
              readOnly={busy}
            />
          )}
          <div className="quiz-grow" />
          {stuck && <p className="quiz-sub" role="status">This is taking longer than usual. You can go on with every question.</p>}
          <div className="quiz-foot">
            {stuck ? (
              <button className="quiz-ghost" onClick={() => goOn.current()}>Go on</button>
            ) : (!recall.trim() || recallFailed) && (
              <button className="quiz-ghost" onClick={() => void skipQuiz()} disabled={busy}>
                {skipping ? <Working label="Saving…" /> : recall.trim() ? "Mark done without saving" : "Just mark done"}
              </button>
            )}
            <Hint text={recall.trim() ? "Save to your source note and continue" : "Skip the recall"} keys="finish" side="top">
              <button className={`pill-btn quiz-go${recall.trim() ? "" : " quiet"}`} onClick={primary} disabled={busy}>
                {saving ? <Working label={leave.trim() ? "Leaving that out…" : scoped && finding ? "Finding the key points…" : "Saving…"} /> : recall.trim() ? "Continue" : n ? "Skip to questions" : "Skip"}
              </button>
            </Hint>
          </div>
        </>
      )}

      {q && !isChecked && (
        <>
          <div className="quiz-kicker">
            Question {step} of {n}
          </div>
          <h2 className="quiz-q"><ExerciseText text={q.q} inline /></h2>
          {q.before && (
            <p className="quiz-sub">
              Before reading you wrote: <span className="quiz-before">{q.before}</span>
            </p>
          )}
          <Grow
            ref={field}
            className="field quiz-answer"
            aria-label="Your answer"
            // While Check saves, what's saved is what he typed: no edits that would be dropped.
            readOnly={busy}
            value={answers[qi]}
            onChange={(e) => setAnswers((v) => v.map((x, j) => (j === qi ? e.target.value : x)))}
            placeholder="From memory…"
          />
          <div className="quiz-label" id="quiz-sure">
            How sure are you?
          </div>
          {/* One Tab stop, ← → between the three, as Review's; picking the one picked clears it. */}
          <ToggleGroup.Root type="single" className="quiz-sure" aria-labelledby="quiz-sure" value={conf[qi] ? String(conf[qi]) : ""} onValueChange={(v) => pickSure(v ? Number(v) : conf[qi]!)} onFocus={focusPicked}>
            {SURE.map((label, i) => (
              <Hint key={label} text={<>{label} <kbd>{i + 1}</kbd></>} side="top">
                <ToggleGroup.Item value={String(i + 1)} aria-disabled={busy || undefined} onMouseDown={(e) => e.preventDefault()}>
                  {label}
                </ToggleGroup.Item>
              </Hint>
            ))}
          </ToggleGroup.Root>
          <div className="quiz-grow" />
          <div className="quiz-foot">
            <Hint text="No idea" keys="no-idea" side="top">
              <button className="quiz-ghost" onClick={() => void check(true)} disabled={busy}>
                No idea
              </button>
            </Hint>
            <Hint text="Check your answer" keys="finish" side="top">
              <button className="pill-btn quiz-go" onClick={primary} disabled={busy || !answers[qi]!.trim()}>
                {busy ? "Saving…" : "Check"}
              </button>
            </Hint>
          </div>
        </>
      )}

      {q && isChecked && (
        <>
          <div className={`quiz-verdict ${verdict ?? "wait"}`} role="status">
            <span className="quiz-badge" aria-hidden="true">
              {verdict === "yes" ? <Check size={16} weight="bold" /> : verdict === "part" ? <CircleHalf size={16} weight="fill" /> : waiting ? <Spinner /> /* never the check pattern here: in this badge a check means he got it */ : <MagnifyingGlass size={15} weight="bold" />}
            </span>
            <div>
              <b>{ahead ? "Not in what you read yet" : verdict === "yes" ? "You got it" : verdict === "part" ? "Partly there" : verdict === "no" ? "Not yet. Here’s where it is" : failed ? (PHONE ? "Not checked here" : "Couldn’t check this one") : q.points ? "Checking your answer…" : "Finding the key points…"}</b>
              <span>
                {ahead
                  ? "Its answer is past where you stopped."
                  : verdict === "yes"
                  ? "Every key point is in your answer."
                  : verdict === "part"
                    ? `${order.length - got === 1 ? "One point is" : "A few points are"} worth a second look.`
                    : verdict === "no"
                      ? "Step through the passages below."
                      : failed && PHONE
                        ? // The phone can't run the AI that checks (D78.3); a retry would fail the same way, as Review says it.
                          "Checking answers runs on your Mac for now. Compare your answer with the source when you’re back in it."
                        : failed
                        ? // Why (Codex missing, Claude signed out), so he knows whether a retry can work, as Review says it.
                          `${why}${/[.!?]$/.test(why) ? "" : "."} ${passages.length ? "The source is open; compare your answer with it" : "The source is open where you stopped; find the answer there and compare"}, or `
                        : over
                          ? "This is taking longer than usual. The source is open; have a look meanwhile."
                        : late
                          ? `${q.points ? "This can take about 20 seconds" : "This can take up to a minute"}. The source is open; have a look meanwhile.`
                          : "The source is open; have a look meanwhile."}
                {failed && !PHONE && (
                  <>
                    <button className="link" onClick={retry}>
                      try again
                    </button>
                    .
                  </>
                )}
              </span>
            </div>
          </div>
          {verdict && verdict !== "yes" && conf[qi] === 3 && <p className="quiz-sure-miss">You were sure about this one. Worth a careful look.</p>}
          <div className="quiz-mini"><ExerciseText text={q.q} inline /></div>
          <p className="quiz-yours">{q.after}</p>
          {order.length > 0 && (
            <>
              <div className="quiz-kicker">Key points</div>
              <ul className="quiz-points">
                {order.map((i) => {
                  const p = q.points![i]!;
                  const mark = cov?.[i];
                  const first = passages.findIndex((x) => x.points.has(i));
                  const current = passages[at]?.points.has(i);
                  return (
                    <li key={i} className={`${mark === false ? "missed" : mark ? "got" : ""}${current ? " on" : ""}`}>
                      {q.check ? (
                        <Hint text={mark ? "Mark as missed" : "Mark as got"}>
                          <button className="quiz-mark" aria-pressed={mark} aria-label={mark ? `Got: ${spoken(p.text)}. Mark as missed` : `Missed: ${spoken(p.text)}. Mark as got`} disabled={marking} onClick={() => void flip(i)}>
                            {mark ? <Check size={14} weight="bold" /> : <Circle size={14} weight="bold" />}
                          </button>
                        </Hint>
                      ) : cov ? (
                        <span className="quiz-mark" role="img" aria-label="Missed"><Circle size={14} weight="bold" /></span>
                      ) : (
                        <span className="quiz-mark wait" aria-hidden="true" />
                      )}
                      <button className="quiz-point" disabled={first < 0} onClick={() => go(first)}>
                        <ExerciseText text={p.text} inline />
                        {first < 0 && <span className="quiz-none">No passage found</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {passages.length > 0 && <Stepper at={at} total={passages.length} go={go} keyPoint={keyPoint} />}
          {/* The iPhone's panel covers the source, so the passage is read here. */}
          {PHONE && passages[at] && <p className="quiz-passage"><ExerciseText text={passageText(passages[at].e.exact.replace(/\[[\d:.]+\]\s*/g, ""))} inline /></p>}
          <div className="quiz-grow" />
          <div className="quiz-foot">
            <Hint text={step < n ? "Next question · the source hides again" : "Last step"} keys="finish" side="top">
              <button className="pill-btn quiz-go wide" onClick={primary} disabled={busy}>
                {step < n ? "Next question" : "Next"}
              </button>
            </Hint>
          </div>
        </>
      )}

      {step > n && moment && (
        <div className="quiz-done moment" role="status">
          <span className="quiz-done-badge" data-color={burstColor} aria-hidden="true">
            <Check size={24} weight="bold" />
          </span>
          <h2>Source finished</h2>
          <p>{PHONE ? "AI runs on your Mac for now: it drafts the exercises." : "New exercises start in tomorrow’s review."}</p>
        </div>
      )}

      {step > n && !moment && (
        <>
          <div className="quiz-done">
            {marked && (
              <span className="quiz-done-badge" data-color={burstColor} aria-hidden="true">
                <Check size={24} weight="bold" />
              </span>
            )}
            <h2>{marked ? "Source finished" : held ? `${held === 1 ? "One quiz question waits" : `${held} quiz questions wait`} on your Mac` : "Done with this source?"}</h2>
          </div>
          {marked && (
            <div className="quiz-verdict yes quiz-made">
              <div>
                <b>{PHONE ? "Exercises come from your Mac" : "New exercises tomorrow"}</b>
                <span>{PHONE ? "AI runs on your Mac for now: it drafts them from what you marked and answered." : "Drafted from what you marked and answered. They start in tomorrow’s review."}</span>
              </div>
            </div>
          )}
          {((recall.trim() && !unsaved) || !!(made && (made.highlights || made.questions))) && (
            <ul className="quiz-made-list">
              {recall.trim() && !unsaved && <li>Your recall, saved to the source note</li>}
              {!!made?.highlights && <li>{made.highlights} {made.highlights === 1 ? "highlight" : "highlights"}</li>}
              {!!made?.questions && <li>{made.questions} {made.questions === 1 ? "question" : "questions"}, {doc.skills.length ? "waiting on the skill page" : "in Collected"}</li>}
            </ul>
          )}
          {typeof feedback === "string" && (
            <p className="err">
              Recall feedback failed: {feedback.replace(/; run ore recall --feedback again$/, ".")}{" "}
              <button className="link" disabled={busy} onClick={askFeedback}>
                Try again
              </button>
            </p>
          )}
          {feedbackRun.current && !feedback && (
            <p className="loading">
              <Working label="Reading your recall against the source…" />
            </p>
          )}
          {feedback && typeof feedback !== "string" && (
            <div className="feedback quiz-feedback">
              <div className="quiz-kicker">On your recall</div>
              <p><ExerciseText text={feedback.feedback} inline /></p>
              {feedback.section_lines && <p className="sections">{feedback.section_lines}</p>}
              <Missed items={feedback.missed} />
            </div>
          )}
          {trySkill ? (
            <div className="quiz-try" role="group" aria-labelledby="quiz-try">
              <p className="quiz-label" id="quiz-try">What will you try? <span className="quiz-faint">Optional</span></p>
              <label className="plan-line"><span>When</span><Grow className="field" placeholder="the moment that starts it" value={when} onChange={(e) => setWhen(e.target.value)} readOnly={busy} /></label>
              <label className="plan-line"><span>I’ll</span><Grow id="quiz-use" className="field" placeholder="what you’ll do" value={use} onChange={(e) => setUse(e.target.value)} readOnly={busy} /></label>
            </div>
          ) : <>
          <label className="quiz-label" htmlFor="quiz-use">
            Where would you use this, and what does it connect to? <span className="quiz-faint">Optional</span>
          </label>
          {used && <p className="quiz-sub">You wrote: <span className="quiz-before">{used}</span></p>}
          <Grow ref={field} id="quiz-use" className="field quiz-answer short" value={use} onChange={(e) => setUse(e.target.value)} readOnly={busy} />
          </>}
          <div className="quiz-grow" />
          <div className="quiz-foot">
            {!marked && !held && (
              <Hint text="Keep it in To read · its questions become exercises when you finish" side="top">
                <button className="quiz-ghost" onClick={() => void keepReading()} disabled={busy}>
                  Keep reading
                </button>
              </Hint>
            )}
            {nextLesson && !(held && !marked) && (
              <Hint text={`Draft this lesson’s exercises and open “${nextLesson.title}”`} side="top">
                <button className="quiz-ghost" onClick={() => (half ? askRest() : void finish(nextLesson.open))} disabled={busy}>
                  Next lesson
                </button>
              </Hint>
            )}
            <Hint text={marked ? "Draft its exercises and go back" : "Mark it done · its exercises start tomorrow"} keys="finish" side="top">
              <button className="pill-btn quiz-go wide" onClick={primary} disabled={busy}>
                Done
              </button>
            </Hint>
          </div>
        </>
      )}
    </QuizPanel>
  );
}

/** "In the source · 2 of 3" with previous and next, like find on a page (D55). */
function Stepper({ at, total, go, keyPoint }: { at: number; total: number; go: (to: number) => void; keyPoint?: Props["keyPoint"] }) {
  return (
    <div className="quiz-stepper">
      <MagnifyingGlass size={14} aria-hidden="true" />
      <span className="quiz-stepper-label">In the source</span>
      <span className="quiz-count">
        {at + 1} of {total}
      </span>
      {keyPoint && (
        <Hint text={keyPoint.on ? "Key point · click to unmark" : "Add as a key point"} side="top">
          <button className={`quiz-key${keyPoint.on ? " on" : ""}`} aria-pressed={keyPoint.on} aria-label="Key point" onClick={keyPoint.toggle}>
            {keyPoint.on ? <KeyPointIcon size={12} /> : <KeyPointOff size={12} />}
          </button>
        </Hint>
      )}
      <Hint text="Previous passage" keys="passage-prev" side="top">
        <button aria-label="Previous passage" onClick={() => go(at - 1)}>
          <CaretUp size={14} weight="bold" />
        </button>
      </Hint>
      <Hint text="Next passage" keys="passage-next" side="top">
        <button aria-label="Next passage" onClick={() => go(at + 1)}>
          <CaretDown size={14} weight="bold" />
        </button>
      </Hint>
    </div>
  );
}

/** The floating panel at the right of the reader (D52), with the step bar and a close button. */
function QuizPanel({ segments, onClose, panelRef, children }: { segments: string[]; onClose: () => void; panelRef: React.RefObject<HTMLElement | null>; children: ReactNode }) {
  return (
    <section className="quiz" aria-label="Quiz" ref={panelRef} tabIndex={-1}>
      <div className="quiz-head">
        {/* One step has no way to go: only the close button stands there. */}
        <div className="quiz-steps" role="img" aria-label={stepLabel(segments)} hidden={segments.length < 2}>
          {segments.map((s, i) => (
            <span key={i} className={s} />
          ))}
        </div>
        <Hint text="Close; your answers are kept">
          <button className="quiz-close" aria-label="Close quiz" onClick={onClose}>
            <X size={14} weight="bold" />
          </button>
        </Hint>
      </div>
      {children}
    </section>
  );
}

function Missed({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return (
    <>
      <div className="quiz-kicker">Worth another look</div>
      <ul>
        {items.map((m, i) => (
          <li key={i}><ExerciseText text={m} inline /></li>
        ))}
      </ul>
    </>
  );
}

/** Where a text he stopped partway through got to: the last heading before that point (not the title, one over its first
 *  words, or a chapter of the video above the text). */
function headingBefore(body: string, at: number, title: string): string | undefined {
  const words = Math.max(/^(?!\s*$|#|<!--).+$/m.exec(body)?.index ?? 0, body.lastIndexOf(VIDEO_END, at));
  const all = [...body.slice(words, at).matchAll(/^#{1,4}[ \t]+.+$/gm)].map((m) => passageText(m[0])).filter((h) => h !== title.trim());
  const h = all[all.length - 1];
  return h ? `where you stopped in “${h}”` : undefined;
}
