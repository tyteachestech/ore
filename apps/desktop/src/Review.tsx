import { Archive, ArrowCounterClockwise, ArrowSquareOut, CaretLeft, CaretRight, ChatCircleDots, Check, Circle, Clock, PencilSimple, ThumbsDown, Trash, X } from "./icons";
import { listen } from "@tauri-apps/api/event";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { useEffect, useImperativeHandle, useMemo, useReducer, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Grow } from "./Grow";
import { reviewChecks, suggestedRating } from "./review-checks";
import { ANSWER_RETENTION_MS, askedOf, drafts, type Straight } from "./review-drafts";
import { Ask, type useAskChats } from "./Ask";
import { EndScreen, SURE } from "./EndScreen";
import { Mole } from "./Mole";
import { TutorBubble } from "./Tutor";
import { sfx } from "./sfx";
import { still } from "./still";
import { addsNothing } from "./adds-nothing";
import { Hint } from "./Hint";
import { askFirst, MoreButton, WithMenu, type MenuAction } from "./Menu";
import { citeExercise, citeQuote, copyCited } from "./cite";
import { FigureZoom, type Zoomed } from "./FigureZoom";
import { FigureView } from "./phone/FigureView";
import { inTextField, is, label, reviewDigit, useKeymap, type KeyId } from "./keys";
import { keydownFor } from "./menubar";
import { ownsUndo } from "./history";
import { change } from "./change";
import { nothingDue, ReviewSession, variantOpt, type KeepGoing } from "./review-session";
import { cardQuotes, ore, opt, PHONE, rereadLocal, type Annotation, type CardFull, type Grade, type Skill } from "./ore";
import { tick } from "./phone/haptics";
import { ReviewCheckIn } from "./ReviewCheckIn";
import { MoleSays } from "./MoleSays";
import { minutes, Ring } from "./Ring";
import { SkillChip } from "./Skills";
import { beforeFlushKept, DRAFT_MS, errorText, focusPicked, missedOf, kept, LIBRARY_BACK, useDay, useFocusWhileMounted, useLibraryChanges, type Notify } from "./util";
import { useLate, Working } from "./Working";
import { LAND_MS, RATINGS, RateLine } from "./DayLine";
import { MomentChip, Timeline } from "./Timeline";
import { ExerciseText, Formulas } from "./ExerciseText";
import { spoken } from "./math-md";
import { momentFor, type Moment } from "./moment";
import { Trap } from "./Trap";
import { stampBefore } from "./transcript";
import { codeIn, passagesIn } from "./text";
import { Evidence } from "./Evidence";
import { Occluded } from "./Occluded";
import { cue, cueLevels, cueSource } from "./cue";

const KEY_POINTS_CHANGED = "The key points changed.";
/** How long after the first press of a guarded rating the second one starts to count: past a double click. */
const GUARD_MS = 500;
/** The mole's short session after days away (D365). */
const TWO_MINUTES_MS = 120_000;
type Phase = "answer" | "checked" | "edit";
/** The passage a card came from, shown after the answer (see `passage` in Review). */
type Passage = { item: string; title: string; url?: string; quotes: { text: string; at: string; time?: string; code?: boolean }[] };
const Quote = ({ q }: { q: Passage["quotes"][number] }) => <blockquote>{q.code ? <code>{q.text}</code> : <Formulas text={q.text} />}</blockquote>;
/** An exercise as he had it on screen when he put it off: ⌘Z brings it back so (D192). */
type Shown = {
  card: CardFull; phase: "answer" | "checked"; answer: string; skippedFact?: string; conf?: number; inHead: boolean; cued: number; tried: boolean; firstTry: string; grade: Grade | null; read: Grade | null; marks: (boolean | undefined)[] | null;
  remark: boolean; gradeError: string | null; passage: Passage | null; quoteAt: number; passageGone: string | null; asking: boolean;
};
/** An exercise he checked and has not rated yet, by exercise: the app opened again shows it checked, its ratings
 *  there, with no second Check (F1183). For the question as it was asked; gone once it is rated or he answers again. */
const checkedKept = kept<{ asked: string; shown: Omit<Shown, "card" | "passage" | "passageGone" | "quoteAt" | "asking"> }>("ore.review-checked", DRAFT_MS);
/** The exercises shown since the app opened. A kept check is for the app opened again: in one run an exercise that
 *  comes round again (after Later, a miss, a rating given again) is asked afresh, and ⌘Z has its own copy (D192). */
const shownThisRun = new Set<string>();
/** What a kept check was made against: the question as asked, its answer and its key points. */
const checkedOf = (c: CardFull) => [askedOf(c), c.answer, ...c.rubric].join("\n");
type EditText = { question: string; answer: string; points: string };
/** An exercise edit not saved yet (typed, or its save failed), by exercise: the editor opens on it again, even
 *  after Ore reopens. `was` is the saved text it was typed over; saved text that has changed since wins. */
export const editDrafts = kept<EditText & { was: EditText }>("ore.exercise-edit-drafts", ANSWER_RETENTION_MS);
export const sameText = (a: EditText, b: EditText) => a.question === b.question && a.answer === b.answer && a.points === b.points;

/** Review mode (D59), full window like Raycast's command view: one card at a time, typed answers for
 *  Explain cards (AI marks the rubric and suggests a rating; he decides), and Fact cards typed on one line,
 *  checked by code (D359), rated by him. Every
 *  rating is logged at once, so leaving with Esc loses nothing. `quick` is the quick quiz window (D76):
 *  today's ring instead of the session bar, and leaving closes it with no end screen unless the goal
 *  just closed or nothing is left. */
function Session({ pick, source, short = false, first, straight, skills, onOpenSource, onDig, onClose, onOver, onLogged, notify, asks, quick = false, paused = false, under = false, leave, giveBack }: {
  /** Skills to review, or null for all. */
  pick: string[] | null;
  /** The mole's two minutes after days away (D365): the session ends itself once two minutes are in. */
  short?: boolean;
  /** The exercise it opens with, the one Home asked. */
  first?: string;
  /** He started on that question itself: no check-in comes before it. */
  straight?: Straight;
  /** Review this source: only its exercises, its new ones included. */
  source?: string;
  /** Paused while he reads a passage, its keys off. On the phone the inert screen shows through a swipe back. */
  paused?: boolean;
  /** Under the palette or the shortcuts sheet (controls-08): its keys are theirs until they close. */
  under?: boolean;
  /** Set to what Esc does without the end screen, for a palette action to leave Review first. */
  leave?: MutableRefObject<(() => Promise<void>) | null>;
  skills: Skill[];
  onOpenSource: (item: string, at: string | undefined, exercise: string) => void;
  /** Ends the session and opens that skill's Dig. */
  onDig?: (skill: string) => void;
  onClose: (again?: KeepGoing) => void;
  /** Its end screen is up: a relaunch no longer comes back to it. */
  onOver?: (over: boolean) => void;
  /** A rating taken back (⌘Z) or given again after Review closed: today's numbers changed. */
  onLogged?: () => void;
  notify: Notify;
  asks?: ReturnType<typeof useAskChats>;
  quick?: boolean;
  /** Where focus goes as it closes when what started it is gone (the What to review sheet): the screen's own place. */
  giveBack?: () => HTMLElement | null | undefined;
}) {
  /** The session: what is next, the time and the goal, every step he can take back. This screen draws it. */
  const [s] = useState(() => Object.assign(new ReviewSession<Shown>(quick), { short: short ? TWO_MINUTES_MS : 0, first: first ?? (quick ? undefined : drafts.newest()) }));
  const [, draw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => s.watch(draw), [s]);
  const { queue, done, busy, end, start } = s;
  const over = !!end;
  useEffect(() => (onOver?.(over), () => onOver?.(false)), [over, onOver]);
  // Said only once the save has taken a moment, so a quick end never flashes it.
  const finishing = useLate(s.finishing, 600);
  const [card, setCard] = useState<CardFull | null>(null);
  /** The answer he typed before Review opened, checked as soon as its question is up. */
  const answered = useRef(straight === "check" ? first : undefined);
  const [checkNow, setCheckNow] = useState(false);
  /** The exercise on screen was rated elsewhere after he started on it (another window, the other device): it stays,
   *  with a line that says so and a way on that records nothing (Tyler 2026-12-01, real-use round 19). */
  const [elsewhere, setElsewhere] = useState<{ id: string; turn: number } | null>(null);
  const [phase, setPhase] = useState<Phase>("answer");
  const [answer, setAnswer] = useState("");
  // No idea keeps a partial Fact for comparison only. The review itself still has no answer.
  const [skippedFact, setSkippedFact] = useState<string>();
  const [conf, setConf] = useState<number | undefined>();
  const [grade, setGrade] = useState<Grade | null>(null);
  /** The key point under the pointer, and the one whose mark has focus: its evidence is marked in his answer (D141). */
  const [hoverPoint, setHoverPoint] = useState<number | null>(null);
  const [focusPoint, setFocusPoint] = useState<number | null>(null);
  /** The check of his answer that is out, for a rating given before it lands (F2306). */
  const checking = useRef<Promise<Grade> | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);
  /** One per key point: got, missed, or not marked yet (an in-head answer starts unmarked, D68). */
  const [marks, setMarks] = useState<(boolean | undefined)[] | null>(null);
  /** A key point changed under his marks: nothing is suggested until he marks again. */
  const [remark, setRemark] = useState(false);
  /** Answered in his head (D68): no typing, no AI; he marks the key points himself. */
  const [inHead, setInHead] = useState(false);
  /** Hints he took before answering (D358), 0 to CUE_LEVELS. */
  const [cued, setCued] = useState(0);
  // D372: his first Check of a typed Fact missed, so the box is his again for one more try.
  const [tried, setTried] = useState(false);
  /** A typed Fact that code could not match, as the grader read it (F1025): its rating once it answers, and
   *  `reading` while he waits for it. Never recorded by itself (D21). */
  const [read, setRead] = useState<Grade | null>(null);
  const [reading, setReading] = useState(false);
  const [checks] = useState(() => reviewChecks(setReading));
  /** What answers the card in its source, shown after the answer: the passage it came from, or for a line
   *  he typed (D99) the quotes the AI found, one at a time. `at` opens the source there. A card with no
   *  passage (one the tutor kept, or whose highlight is gone) has no quotes and opens the source at the top. */
  const [passage, setPassage] = useState<Passage | null>(null);
  const [quoteAt, setQuoteAt] = useState(0);
  /** Why the passage can't show (its source deleted since the card was made), in its place. */
  const [passageGone, setPassageGone] = useState<string | null>(null);
  /** The editor's text; `points` is an Explain card's key points, one a line. */
  const [draft, setDraft] = useState({ question: "", answer: "", points: "" });
  const [asking, setAsking] = useState(false);
  /** The rating under the pointer or focus, for where the timeline puts the next review (D149). */
  const [preview, setPreview] = useState<number | undefined>();
  /** A rating two steps over what the marks say waits for a second press (D237); this is the one waiting. */
  const [guard, setGuard] = useState<number | undefined>();
  const guardAt = useRef(0);
  /** What the last rating showed (moment.ts). It sits in the head bar over the next card and never holds it back. */
  /** When the last rating's words left, and the goal's note under them showed. */
  const noteUp = useRef(0);
  const [moment, setMoment] = useState<(Moment & { n: number; color?: string }) | null>(null);
  // The end screen has no chip to time it out: one still up would come back when an Undo reopens the session.
  useEffect(() => void (s.end && setMoment(null)), [s.end]);
  /** Why the exercise could not load; why the session could not start is the session's. */
  const [cardError, setError] = useState<string | null>(null);
  const error = cardError ?? s.error;
  /** Bumped by Try again after a card failed to load: loads the same card again, the session as it was. */
  const [loadTry, setLoadTry] = useState(0);
  /** Bumped by Try again after the session failed to start (`ore` down): starts it again. */
  const [startTry, setStartTry] = useState(0);
  const [rechecking, setRechecking] = useState(false);
  const retryLoad = async () => {
    if (rechecking) return;
    if (PHONE) {
      // A known source can reopen directly in Review while its file is still away.
      // An explicit retry must check the disk even within the normal scan interval.
      const turn = s.turn;
      const current = () => s.turn === turn && s.source === source && s.pick === pick;
      setRechecking(true);
      try {
        await rereadLocal();
        if (!current()) return;
        setError(null);
      } catch (e) {
        if (current()) setError(errorText(e));
        return;
      } finally {
        setRechecking(false);
      }
    }
    (queue ? setLoadTry : setStartTry)((n) => n + 1);
  };
  /** When the answer showed: the same key again right after it is the confidence key pressed twice, not a rating.
   *  Another key is his rating, however fast (F1005: ⌘⌫ then 1 lost the 1). */
  const shownAnswerAt = useRef(0);
  /** The second tap of a double tap or a double click, in the same place, lands on what the first put there: No idea
   *  where Good was showed the next exercise's answer, and Done where Hard was closed the end screen. On the Mac the
   *  click itself says it is a second one (`detail`); keys have their own guard (`shownAnswerAt`). */
  const swappedAt = useRef(-Infinity);
  const lastTap = useRef({ at: -Infinity, x: 0, y: 0 });
  const oneTap = (e: React.MouseEvent) => {
    const was = lastTap.current, now = (lastTap.current = { at: performance.now(), x: e.clientX, y: e.clientY });
    const second = PHONE ? now.at - was.at < 350 && Math.hypot(now.x - was.x, now.y - was.y) < 44 : e.detail > 1;
    if (second && swappedAt.current > was.at) (e.preventDefault(), e.stopPropagation());
  };
  const lastKey = useRef("");
  const field = useRef<HTMLTextAreaElement>(null);
  const line = useRef<HTMLInputElement>(null);
  const sureRef = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  // Closed (Esc, Done, Later on the last one), focus goes back to what started it, else to `giveBack`.
  // The phone's screens move focus their own way as it opens; closed, it still gives focus back, never to the page
  // itself (Codex sweep 3, a11y).
  useFocusWhileMounted(root, giveBack, true, !PHONE);
  const now = useRef({ card, answer, inHead, phase, marks, grade, draft });
  now.current = { card, answer, inHead, phase, marks, grade, draft };
  /** The card's words as the editor last loaded them: an undo refreshes the editor only if he hasn't typed since. */
  const loaded = useRef(draft);
  const entry = queue?.[0];
  /** For a press a Later passes on (`passOn`): the history's own keys, as he has them set. */
  const keymap = useKeymap();

  // What a Later keeps for ⌘Z, and where a waiting ⌘Z or the history's own keys are sent on.
  const shownNowRef = useRef<() => { id: string; shown: Shown; answered?: boolean } | null>(() => null);
  s.screen = {
    notify,
    onClose,
    onLogged,
    shown: () => shownNowRef.current(),
    keepDraftTime: (elapsedMs) => {
      if (!card || !answer.trim()) return;
      const { active, at } = drafts.answers(card);
      // The clock moving does not renew the draft's day.
      if (active?.text === answer) drafts.set(card.id, { ...active, elapsedMs }, at);
    },
    putOff: drafts.putOff,
    unrated: () => setMoment(null),
    press: (key) => document.body.dispatchEvent(typeof key === "string" ? keydownFor(keymap[key]) : new KeyboardEvent("keydown", { ...key, bubbles: true, cancelable: true })),
  };
  s.pick = pick;
  s.source = source;
  useEffect(() => s.begin(), [pick, source, startTry]); // eslint-disable-line react-hooks/exhaustive-deps
  // Try again keeps the session it started.
  useEffect(() => () => s.leave(), [pick, source]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => s.gone(), [s]);
  useEffect(() => beforeFlushKept(s.keepDraftTime), [s]);

  // The quick quiz (D76) rated cards while this window waited: the ones no longer due drop out, so none
  // comes up twice. Past the day's new-card limits, so a draft it didn't rate stays; the card on screen
  // goes only if he hasn't started on it.
  // Back after time away does the same, since the CLI, `/ore` or the phone may have rated, changed or deleted one
  // (F173); the next card loads again, and the one on screen too if he hasn't started on it.
  useEffect(() => {
    const reconcile = (outside: boolean) =>
      s.availableExercises().then((due) => {
        const on = now.current;
        const started = on.phase !== "answer" || !!on.answer.trim();
        s.stillDue(due, outside, started);
        // Only when its history has a rating this screen doesn't: one retired or moved elsewhere has its own words.
        if (started && on.card && !due.has(on.card.id)) {
          const { id } = on.card, had = on.card.history?.reviews.length ?? 0, turn = s.turn;
          s.load(id).then((c) => (c.history?.reviews.length ?? 0) > had && s.turn === turn && now.current.card?.id === id && setElsewhere({ id, turn }), () => {});
        } else setElsewhere(null);
        if (outside && !started && on.card && due.has(on.card.id)) {
          const id = on.card.id;
          s.load(id).then((c) => now.current.card?.id === id && now.current.phase === "answer" && !now.current.answer.trim() && setCard(c), () => {});
        }
      }, () => {});
    const back = () => void reconcile(true);
    addEventListener(LIBRARY_BACK, back);
    const un = quick || PHONE ? null : listen("quiz-closed", () => void reconcile(false));
    return () => (removeEventListener(LIBRARY_BACK, back), void un?.then((f) => f()));
  }, [quick, pick, source]);

  // Midnight with an exercise open: the quick quiz's ring starts the new day at once, not at the next rating.
  const day = useDay();
  useEffect(() => s.dayChanged(), [day]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (card) void s.refreshForecast(card);
  }, [card, day, s, s.turn]);

  // A setting changed while the session is open: its goal and the day's new-exercise limit follow the saved ones.
  const changes = useLibraryChanges();
  useEffect(() => {
    if (changes) s.settingsChanged();
  }, [changes]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => void (swappedAt.current = performance.now()), [card, phase, tried, end]);

  /** A fresh start on a card: no answer, no marks, its clock not yet started. */
  const reset = () => {
    checks.reset();
    setPhase("answer");
    setAnswer("");
    setSkippedFact(undefined);
    setConf(undefined);
    setGrade(null);
    setHoverPoint(null);
    setFocusPoint(null);
    setGradeError(null);
    setMarks(null);
    setRemark(false);
    setInHead(false);
    setCued(0);
    setTried(false);
    setRead(null);
    setPassage(null);
    setPassageGone(null);
    setAsking(false);
    setPreview(undefined);
    setGuard(undefined);
  };

  /** Shows an exercise as Later found it (`Shown`); the session has set its clock where it was. */
  const showAgain = (s: Shown) => {
    setCard(s.card);
    setPhase(s.phase);
    setAnswer(s.answer);
    setSkippedFact(s.skippedFact);
    setConf(s.conf);
    setInHead(s.inHead);
    setCued(s.cued);
    setTried(s.tried);
    checks.restore(s.firstTry);
    setGrade(s.grade);
    setRead(s.read);
    setMarks(s.marks);
    setRemark(s.remark);
    setGradeError(s.gradeError);
    setPassage(s.passage);
    setQuoteAt(s.quoteAt);
    setPassageGone(s.passageGone);
    setAsking(s.asking);
    shownAnswerAt.current = 0;
    // Put off before its passage landed: that reply was dropped as it moved on, so it loads now.
    if (s.phase === "checked" && !s.passage && !s.passageGone) loadPassage(s.card);
  };
  const { dropAhead, load: loadCard } = s;
  // Each card: load the version to review (a remix in its turn, D66), reset the answer, start its clock.
  useEffect(() => {
    if (!entry) return;
    let live = true;
    setCard(null);
    setError(null);
    reset();
    // Each exercise opens at the top of its question, not where the last one's long answer was scrolled to.
    const body = root.current?.querySelector(".review-body");
    if (body) body.scrollTop = 0;
    const back = s.takeRestored(entry.id);
    if (back) return void showAgain(back);
    // The card loaded ahead, if a rating or Later just moved on to it; one whose early load failed loads again.
    const early = s.takeAhead(entry.id);
    (early ? early.catch(() => loadCard(entry.id)) : loadCard(entry.id)).then(
      (c) => {
        if (!live) return;
        setCard(c);
        const lastRating = Math.max(0, ...(c.history?.reviews ?? []).map((r) => Date.parse(r.ts)));
        const draft = drafts.open(c, cueSource(c), lastRating);
        const checked = checkedKept.get(c.id);
        // Asked in other words since he answered, its draft is gone: it is asked, not checked.
        const here = answered.current === c.id && !!draft?.text.trim();
        answered.current = undefined;
        // Rated since it was kept (on the phone, by ⇧⌘Z), or its answer or key points edited: it is asked afresh.
        const ratedSince = lastRating > (checkedKept.at(c.id) ?? 0);
        const reopened = !shownThisRun.has(c.id);
        shownThisRun.add(c.id);
        if (checked && reopened && checked.asked === checkedOf(c) && !ratedSince && !(here && draft?.text !== checked.shown.answer)) {
          s.clock(draft?.elapsedMs);
          return showAgain({ ...checked.shown, card: c, passage: null, passageGone: null, quoteAt: 0, asking: false });
        }
        if (checked) checkedKept.delete(c.id);
        setAnswer(draft?.text ?? "");
        setConf(draft?.conf);
        setCued(draft?.cue?.level ?? 0);
        // A second try he left is still his one second try when the exercise comes back.
        if (draft?.firstTry) {
          setTried(true);
          checks.restore(draft.firstTry);
        }
        s.clock(draft?.elapsedMs);
        if (here) setCheckNow(true);
      },
      (e) => live && setError(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [entry, loadTry, s.turn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Once this card is on screen, the one after it loads.
  const nextUp = queue?.[1]?.id;
  useEffect(() => {
    if (card && card.id === entry?.id && nextUp) s.loadAhead(nextUp);
  }, [card, entry, nextUp]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => s.aside(paused), [s, paused]);
  useEffect(() => {
    if (paused) return;
    if (card && phase === "answer") {
      const at = PHONE ? root.current : card.kind === "prompt" ? field.current : line.current;
      at?.focus({ preventScroll: true });
      // Under a question as tall as the window the box he types in opened half under the bar at the foot. It comes up
      // as far as the question's first line, which he reads first, leaves it.
      if (!PHONE) {
        const q = root.current?.querySelector(".review-q"), body = at?.closest(".review-body");
        at?.scrollIntoView({ block: "nearest" });
        if (q && body && q.getBoundingClientRect().top < body.getBoundingClientRect().top) q.scrollIntoView({ block: "start" });
      }
    }
    if (phase === "checked") root.current?.focus({ preventScroll: true });
  }, [card, phase, paused]);

  /** The passage the card came from, shown only after the answer (D59). */
  const loadPassage = (c: CardFull) => {
    setQuoteAt(0);
    const at = checks.turn;
    ore<{ title: string; url?: string; body: string; annotations: Annotation[] }>("show", c.item).then(
      (s) => {
        if (at !== checks.turn) return;
        const read = passagesIn(s.body, true);
        if (c.evidence?.length)
          return setPassage({ item: c.item, title: s.title, url: s.url, quotes: c.evidence.map((e) => ({ text: read(e.exact, e.start).replace(/\[\d+(:\d\d)+(\.\d+)?\]\s*/g, ""), at: `q:${e.start}:${e.end}`, time: stampBefore(s.body, e.start) })) });
        setPassage({ item: c.item, title: s.title, url: s.url, quotes: cardQuotes(c, s.annotations, read, codeIn(s.body)) });
      },
      (e) => {
        if (at !== checks.turn) return;
        const why = errorText(e);
        setPassageGone(/no item matches/.test(why) ? "Its source is no longer in the library." : `Couldn’t load its source. ${why}`);
      },
    );
  };

  /** ⌥↵ on a card he has passed twice (D68): show the answer and key points for him to mark. */
  const answerInHead = () => {
    if (!card || phase !== "answer" || !card.in_head_ok) return;
    setAnswer("");
    checks.cancelFact();
    setInHead(true);
    setMarks(card.rubric.map(() => undefined));
    setPhase("checked");
    sfx("tap");
    shownAnswerAt.current = Date.now();
    loadPassage(card);
  };

  /** `show`: Show answer on a second try (D372): the answer, with what he typed kept as his. */
  const check = async (noIdea = false, show = false) => {
    if (!card || phase !== "answer") return;
    if (show && !answer.trim()) setAnswer(checks.firstTry);
    // ⌘↵ with nothing typed does what the disabled Check button does: nothing (⌘⌫ is No idea).
    if (!noIdea && !show && !answer.trim()) return;
    if (!noIdea && card.kind === "card") {
      const result = await checks.fact({ typed: answer, expected: card.answer, show, tried },
        PHONE ? undefined : () => ore<Grade | null>("grade", card.id, opt("answer", answer), ...variantOpt(card)));
      if (!result || now.current.phase !== "answer") return;
      if (result.fresh) setRead(result.read);
      if (result.retry) {
        setTried(true);
        drafts.keep(card, answer, conf, answer);
        line.current?.focus({ preventScroll: true });
        line.current?.select();
        return;
      }
    }
    if (noIdea) {
      checks.cancelFact();
      if (answerBar && card.kind === "card") setSkippedFact(answer.trim());
      setAnswer("");
      setConf(1);
    }
    setPhase("checked");
    sfx("tap");
    shownAnswerAt.current = Date.now();
    loadPassage(card);
    if (card.kind !== "prompt") return;
    if (noIdea) {
      setMarks(card.rubric.map(() => false));
      return;
    }
    void runGrade();
  };

  useEffect(() => {
    if (!checkNow) return;
    setCheckNow(false);
    void check();
  }, [checkNow]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Asks the AI to mark his answer. If it can't, he marks the key points himself (as for an
   *  in-head answer, D68) or tries again. */
  const runGrade = async () => {
    if (!card) return;
    setGradeError(null);
    setMarks(null);
    setRemark(false);
    const result = await checks.explain(card.rubric.length, () => (checking.current = ore<Grade>("grade", card.id, opt("answer", answer), ...variantOpt(card))));
    if (!result) return;
    if (result.grade) {
      setGrade(result.grade);
      setMarks(result.grade.covered);
    } else {
      setGradeError(result.error);
      setMarks(card.rubric.map(() => undefined));
    }
  };

  /** His words that earned key point i, as the grader quoted them; none once he marks it missed. A grade
   *  is dropped when the key points change, so its evidence always lines up with them. */
  const quoteFor = (i: number) => (marks?.[i] && grade?.evidence?.[i]) || "";
  const shown = hoverPoint ?? focusPoint;
  const shownQuote = shown === null ? "" : quoteFor(shown);
  /** The passage says only what the answer already says (a Fact cut from one sentence): its words are left out
   *  and its source and Open in source stay (D446). */
  const passageRepeats = !!passage && passage.quotes.length === 1 && addsNothing(passage.quotes[0]!.text, card?.answer ?? "");

  const suggested = card && phase === "checked" ? suggestedRating({
    kind: card.kind, answer, expected: card.answer, read, tried, grade, failed: !!gradeError, inHead, marks, remark, cued,
  }) : undefined;
  // The mole after a miss (D363): one wave, on the session's first miss only, once the answer has
  // settled. After that he sits quiet in his corner; a wave at every miss would be a nag.
  const [wave, setWave] = useState(false);
  const waved = useRef(false);
  const missed = phase === "checked" && suggested === 1;
  useEffect(() => {
    if (!missed || waved.current || quick || PHONE) return;
    // Counted once he has seen it: a rating inside the wait leaves the wave for the next miss.
    const on = window.setTimeout(() => (waved.current = true, setWave(true)), 600);
    const off = window.setTimeout(() => setWave(false), 600 + 1500);
    return () => (clearTimeout(on), clearTimeout(off), setWave(false));
  }, [missed, card?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const askPanel = asking && asks && card && (
    <Ask
      key={card.id}
      mole={!quick}
      missed={suggested === 1}
      card={card}
      answer={answer}
      store={asks}
      onApply={async (p) => {
        try {
          await setText(card, p.question, p.answer, p.rubric, true, card, p.ai);
        } catch (e) {
          notify(errorText(e), "error");
          throw e;
        }
      }}
      onClose={() => {
        setAsking(false);
        root.current?.focus({ preventScroll: true });
      }}
    />
  );
  /** An exercise with something to hint from (D358): an Explain's first key point, a Fact's answer. */
  const hints = card ? cueLevels(cueSource(card)) : 0;
  const hint = () => {
    if (!card || cued >= hints) return;
    drafts.hint(card, cueSource(card), cued + 1);
    setCued(cued + 1);
  };
  const earlier = card && phase === "answer" && !tried && !answer.trim() ? drafts.answers(card).earlier : undefined;
  const earlierLine = card && earlier && (
    <div className="review-draft">
      <span id="review-draft-status">Your earlier answer was set aside.</span>
      <button className="quiz-ghost" aria-label="Restore earlier answer" onClick={() => {
        const asked = askedOf(card);
        const { active, at } = drafts.answers(card);
        const before = { ...active, text: "", conf, asked, earlier };
        const restored = { text: earlier.text, conf: earlier.conf, asked, cue: active?.cue };
        const showingAnswer = () => {
          const current = now.current;
          return root.current && current.phase === "answer" && current.card?.id === card.id && askedOf(current.card) === asked;
        };
        void change(notify, {
          message: "Restore earlier answer",
          kind: "quiet",
          show: (on) => {
            if (!showingAnswer()) return;
            const draft = on ? restored : before;
            setAnswer(draft.text);
            setConf(draft.conf);
            (card.kind === "prompt" ? field.current : line.current)?.focus({ preventScroll: true });
          },
          write: async (on) => {
            drafts.set(card.id, on ? restored : before, on ? undefined : active ? at : earlier.at);
          },
          settled: () => { if (showingAnswer()) draw(); },
        });
      }}>
        Restore
      </button>
    </div>
  );

  const cueLine = card && cued > 0 && (
    <p className="review-cue" aria-label="Hint" aria-live="polite">
      <Formulas text={cue(cueSource(card), cued)} />
    </p>
  );
  // Plain Return checks a typed Fact even after a rebind. On a blank line it reveals the answer.
  const answerBar = !PHONE && !quick;
  // No ⌘Z for a hint: what it showed can't be unseen, so taking it back would only hide that he saw it.
  const hintButton = cued < hints && (
    <Hint text={cued ? "Another hint" : "A hint: the first letters"} keys="hint" side="top">
      {/* The caret stays in his answer, which the hint is for. */}
      <button className="quiz-ghost" onMouseDown={(e) => e.preventDefault()} onClick={hint}>
        {cued ? "More" : "Hint"}
      </button>
    </Hint>
  );

  // A rating waits only for what the marks say now: when they change, it stops waiting.
  useEffect(() => setGuard(undefined), [suggested]);

  // The rating is seen to land on its day while it is saved: the save starts on the press, and only the next exercise
  // waits out the landing, after a click or a tap. A key, or a press anywhere but the line (a second one there is a
  // double click), ends it. A rating by keys waits for its save alone: he may already be typing the next answer.
  const [landed, setLanded] = useState<number>();
  const hurry = useRef<(() => void) | null>(null);
  const land = (rating: number, keys: boolean) => {
    setLanded(rating);
    if (keys || still()) return;
    return new Promise<void>((done) => {
      const id = setTimeout(done, LAND_MS);
      hurry.current = () => (clearTimeout(id), done());
    });
  };
  useEffect(() => {
    if (!landed) return;
    const now = (e: Event) => void (!(e.target instanceof Element && e.target.closest(".review-rate")) && hurry.current?.());
    window.addEventListener("pointerdown", now, true);
    window.addEventListener("keydown", now, true);
    return () => (window.removeEventListener("pointerdown", now, true), window.removeEventListener("keydown", now, true));
  }, [landed]);

  const rate = (rating: number, keys = false, click?: React.MouseEvent) => {
    if (!card || phase !== "checked" || s.busy) return;
    // D237: his rating is the one recorded (D21), but Good or Easy over a miss, by his own marks, takes a second
    // press, so a slip of the finger can't lift a memory he has just missed.
    // The second press is a decision, so one that lands within the first's double click doesn't count. With nothing
    // to go by yet (the check still running, or no mark of his own), there is no guard: that rating is his alone.
    if (card.kind !== "card" && suggested !== undefined && rating >= suggested + 2) {
      if (guard !== rating) {
        guardAt.current = Date.now();
        return void setGuard(rating);
      }
      // Consume the second click of the same press, even when it reached us late.
      if ((click?.detail ?? 0) > 1 || Date.now() - guardAt.current < GUARD_MS) return click?.preventDefault();
    }
    const after = momentFor(s.forecast(card), rating as 1 | 2 | 3 | 4, { remix: !!card.variant });
    const color = entry ? skillOf(entry.skills[0] ?? "").color : undefined;
    void s.rate({
      card, rating, conf, answer, grade: grade ?? read, late: card.kind === "prompt" && !marks ? checking.current?.then((g) => (checks.fits(g, card.rubric.length) ? g : null)) : null, inHead, cued, retried: tried && answer.trim() !== checks.firstTry.trim(),
      // On screen long enough to read, not only uncovered as he rated (F3253).
      noteSeen: !moment && Date.now() - noteUp.current > NOTE_READ,
      saved: () => {
        tick.rate();
        // A rating with nothing to show takes the last one's down: it would read as this one's.
        setMoment(after && { ...after, n: Date.now(), color });
        drafts.clear(card.id);
        checkedKept.delete(card.id);
      },
      landed: land(rating, keys),
    }).finally(() => setLanded(undefined));
  };

  /** What he has on screen, for ⌘Z after a Later. An Explain answer still being checked comes back to check
   *  again (that grade is dropped as it moves on), with what he typed and how sure he was. */
  const shownNow = (c: CardFull): Shown => {
    const base = { card: c, answer, skippedFact, conf, cued, tried, firstTry: checks.firstTry, read };
    if (phase !== "checked" || (c.kind === "prompt" && !inHead && !marks && !gradeError))
      return { ...base, phase: "answer", inHead: false, grade: null, marks: null, remark: false, gradeError: null, passage: null, quoteAt: 0, passageGone: null, asking: false };
    // Ask open (D192): it comes back open, its chat kept as closing and opening it keeps it.
    return { ...base, phase: "checked", inHead, grade, marks, remark, gradeError, passage, quoteAt, passageGone, asking };
  };

  // Checked and not yet rated: kept as it is on screen (F1183). Back at its answer, nothing is kept.
  useEffect(() => {
    if (!card || card.id !== entry?.id || phase === "edit") return;
    const shown = shownNow(card);
    if (shown.phase !== "checked") return checkedKept.delete(card.id);
    const { card: _c, passage: _p, passageGone: _g, quoteAt: _q, asking: _a, ...rest } = shown;
    checkedKept.set(card.id, { asked: checkedOf(card), shown: rest });
  }, [card, entry, phase, answer, skippedFact, conf, cued, tried, read, inHead, grade, marks, remark, gradeError]); // eslint-disable-line react-hooks/exhaustive-deps

  // Later (D192): the session puts it off; this is the exercise as he has it, kept for ⌘Z. None while it loads or its editor is open.
  // `answered`: he typed an answer or it was checked, so ⌘Z on its rating brings it back as it is (review-session.ts).
  shownNowRef.current = () => (card && card.id === entry?.id && phase !== "edit" ? { id: card.id, shown: shownNow(card), answered: phase === "checked" && (!!answer.trim() || !!grade || !!marks) } : null);
  const later = () => s.later();

  const retire = async () => {
    if (!card) return;
    // What he typed stays in the drafts, for Undo: they drop it after a month.
    if (await s.retire(card, entry?.state === "draft")) checkedKept.delete(card.id);
  };

  /** A figure exercise's picture, open large once its answer is out: a labelled diagram is often too small to read here. */
  const [zoom, setZoom] = useState<Zoomed | null>(null);
  const openPassage = () => passage && onOpenSource(passage.item, passage.quotes[quoteAt]?.at, card!.id);
  const copied = (c: Parameters<typeof copyCited>[0]) => void copyCited(c).then(() => notify("Copied as Markdown"), (e) => notify(errorText(e), "error"));
  const copyExercise = () => card && copied(citeExercise(card.kind === "prompt" ? card : { question: card.question, answer: card.answer }));
  /** What can be done with the exercise on screen: the phone's ⋯, and the Mac's right-click. Nothing that would show
   *  the answer is offered before it is out. */
  const actions = (): MenuAction[] => {
    if (!card || !entry) return [];
    const out = phase !== "answer";
    return [
      { id: "later", label: "Later", hint: label(keymap.later), run: () => void later() },
      ...(out && passage ? [{ id: "source", label: "Open in source", hint: label(keymap["exercise-source"]), run: openPassage }] : []),
      ...(out ? [
        { id: "copy", label: "Copy as Markdown", hint: label(keymap.copy), run: () => void copyExercise() },
        { id: "edit", label: "Edit exercise", hint: label(keymap["edit-card"]), run: edit },
      ] : []),
      ...(out && card.variant ? [{ id: "bad-version", label: "Bad version: show the original", hint: label(keymap["bad-version"]), run: () => void badVersion() }] : []),
      entry.state === "draft"
        ? PHONE ? askFirst({ id: "retire", label: "Delete exercise", danger: true, divider: true, run: () => void retire() }, "Delete this exercise")
          : { id: "retire", label: "Delete exercise", hint: label(keymap["retire-card"]), danger: true, divider: true, run: () => void retire() }
        : { id: "retire", label: "Retire exercise", hint: label(keymap["retire-card"]), danger: true, divider: true, run: () => void retire() },
    ];
  };

  /** B, Bad version (D66): drops the remix without logging a review and shows the original. */
  const badVersion = async () => {
    if (!card?.variant) return;
    const { id, variant } = card;
    await s.hold(async () => {
      dropAhead();
      try {
        await ore("variant", "reject", id, variant);
        const original = await loadCard(id, () => ore<CardFull>("card", "show", id));
        reset();
        setCard(original);
        s.clock();
        notify(
          "Dropped that version. Here’s the original.",
          "info",
          () => (dropAhead(), ore("variant", "restore", id, variant)),
          () => (dropAhead(), ore("variant", "reject", id, variant)),
        );
      } catch (e) {
        notify(errorText(e), "error");
      }
    });
  };

  const edit = () => {
    if (!card) return;
    loaded.current = { question: card.question, answer: card.answer, points: card.rubric.join("\n") };
    const mine = editDrafts.get(card.id);
    if (mine && !sameText(mine.was, loaded.current)) editDrafts.delete(card.id);
    setDraft(mine && sameText(mine.was, loaded.current) ? { question: mine.question, answer: mine.answer, points: mine.points } : loaded.current);
    checks.cancelFact();
    setPhase("edit");
  };

  /** A card's new wording, and an Explain card's key points when given, on the history: undo puts the old
   *  ones back (and on screen, if it still is). */
  /** Only what changed from `from` is written, so a field edited outside meanwhile keeps its edit (F174). */
  const setText = async (c: CardFull, question: string, answer: string, rubric?: string[], undoable = true, from: { question: string; answer: string; rubric?: string[] } = c, ai?: CardFull["ai"] | null) => {
    const was = { question: c.question, answer: c.answer, rubric: rubric && c.rubric, ai: c.ai ?? null };
    const changed = [
      ...(question !== from.question ? [opt("question", question)] : []),
      ...(answer !== from.answer ? [opt("answer", answer)] : []),
      ...(rubric && rubric.join("\n") !== (from.rubric ?? c.rubric).join("\n") ? rubric.map((p) => opt("point", p)) : []),
    ];
    if (!changed.length) return;
    dropAhead();
    const saved = await loadCard(c.id, () => ore<CardFull>("card", "set", c.id, ...changed, ...(ai !== undefined ? [opt("ai", JSON.stringify(ai))] : []), ...variantOpt(c)));
    const s = now.current;
    setCard((cur) => (cur?.id === c.id ? saved : cur));
    // New key points: the AI's grade was for the old ones, so it goes (and one still on its way). A point
    // whose words stayed keeps its mark; a changed one waits for his. "No idea" still missed them all.
    if (rubric && s.card?.id === c.id && s.phase !== "answer" && saved.rubric.join("\n") !== s.card.rubric.join("\n")) {
      const noIdea = !s.answer.trim() && !s.inHead;
      const marked = new Map(s.card.rubric.map((p, i) => [p, s.marks?.[i]]));
      checks.edited();
      setGrade(null);
      setMarks(saved.rubric.map((p) => (noIdea ? false : marked.get(p))));
      // Marks carried over from the AI's grade are its, not his: he marks again before a suggestion.
      if (!noIdea) setRemark(!!s.grade || saved.rubric.some((p) => !marked.has(p)));
      if (!noIdea && !s.inHead) setGradeError(KEY_POINTS_CHANGED);
    }
    // The editor open on this card (an undo landed meanwhile): it shows the card as it now is.
    const d = s.draft, l = loaded.current;
    if (s.card?.id === c.id && s.phase === "edit" && d.question === l.question && d.answer === l.answer && d.points === l.points) {
      loaded.current = { question: saved.question, answer: saved.answer, points: saved.rubric.join("\n") };
      setDraft(loaded.current);
    }
    if (undoable) {
      const put = (w: typeof was, f: typeof was) => () => setText(c, w.question, w.answer, w.rubric, false, f, ai === undefined ? undefined : w.ai);
      notify("Exercise edit", "quiet", put(was, { question, answer, rubric, ai: saved.ai ?? null }), put({ question, answer, rubric, ai: saved.ai ?? null }, was));
    }
  };

  // What he has typed in the editor is kept until it saves or he throws it away (Esc).
  useEffect(() => {
    if (phase !== "edit" || !card) return;
    if (sameText(draft, loaded.current)) editDrafts.delete(card.id);
    else editDrafts.set(card.id, { ...draft, was: loaded.current });
  }, [phase, card, draft]);

  const draftPoints = draft.points.split("\n").map((p) => p.trim()).filter(Boolean);
  const draftOk = !!draft.question.trim() && !!draft.answer.trim() && (card?.kind !== "prompt" || draftPoints.length > 0);

  const saveEdit = async () => {
    if (!card || !draftOk) return;
    await s.hold(async () => {
      try {
        await setText(card, draft.question, draft.answer, card.kind === "prompt" ? draftPoints : undefined);
        editDrafts.delete(card.id);
        setPhase("checked");
      } catch (e) {
        notify(errorText(e), "error");
      }
    });
  };

  /** Esc or Cancel throws the edit away (D211). */
  const cancelEdit = () => {
    if (card) editDrafts.delete(card.id);
    setPhase("checked");
  };

  const pickSure = (n: number) => {
    setConf(n);
    if (card) drafts.sure(card, answer, n);
  };

  // A later check-in has no session to finish. Release the old handler on unmount.
  useImperativeHandle(leave, () => () => s.finish(false), [s]);
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    const was = lastKey.current;
    if (!e.repeat) lastKey.current = e.key;
    // WebKit can clear isComposing on the confirmation key; 229 still belongs to the IME.
    // A figure opened large has the keys: Esc closes it, and a number rates nothing behind it.
    if (paused || under || zoom || e.isComposing || e.keyCode === 229) return;
    // A sheet over Review (its ⋯ on the phone) or a panel with its own keys (the ambience radio) is portaled out of it
    // and takes its keys: Esc closes it only, a number picks a channel instead of rating (F93).
    // Whatever has focus: in the frame before the sheet takes it, the key's target is the page (F61).
    const here = root.current;
    if ([...document.querySelectorAll('[aria-modal="true"], [data-own-keys], [role="menu"]')].some((m) => !here?.contains(m) && !m.contains(here))) return;
    if ((is(e, "undo") || is(e, "redo")) && s.busy && !((e.target as HTMLElement).isContentEditable || ownsUndo(e.target))) {
      // The step it should take back isn't on the history yet (or is being taken back): it waits, and a ⇧⌘Z after it
      // waits behind it, so the two land in the order he pressed them.
      e.preventDefault();
      e.stopPropagation();
      s.holdUndo({ code: e.code, key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey });
      return;
    }
    if (e.key === "Escape") {
      // The end screen's list of misses is open: Esc is its Back (EndScreen has the key).
      if (end && root.current?.querySelector(".end-missed")) return;
      e.preventDefault();
      if (phase === "edit") {
        if (!busy) cancelEdit();
      }
      else if (asking) {
        setAsking(false);
        root.current?.focus({ preventScroll: true });
      }
      else if (end) onClose();
      else void s.finish(!quick);
      return;
    }
    // Enter on a focused control (Again, Edit card, Open in source, Undo) is that control's; Enter's
    // shortcuts below are for the Review surface itself.
    const onSurface = e.target === root.current || e.target === document.body;
    // A held ↵ gave the last rating once; its repeats never press Done (focused) or Try again.
    if ((end || !card) && e.key === "Enter" && e.repeat) return e.preventDefault();
    if (end) {
      if (e.key === "Enter" && onSurface) {
        e.preventDefault();
        onClose();
      }
      return;
    }
    if (!card) {
      if (is(e, "practise") && onSurface && s.canPractise) {
        e.preventDefault();
        if (!e.repeat) s.practise();
      }
      if (e.key === "Enter" && onSurface && error && (entry || !queue)) {
        e.preventDefault();
        void retryLoad();
      }
      return;
    }
    if (phase === "edit") {
      if (is(e, "finish")) {
        e.preventDefault();
        void saveEdit();
      }
      return;
    }
    if (is(e, "retire-card")) {
      e.preventDefault();
      if (!e.repeat) void retire();
      return;
    }
    if (is(e, "later")) {
      e.preventDefault();
      // A held ⌘L puts off the one on screen, never the ones after it.
      if (!e.repeat) later();
      return;
    }
    const digit = reviewDigit(e);
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
    if (phase === "answer") {
      if (e.repeat && (is(e, "no-idea") || is(e, "in-head") || is(e, "finish"))) return e.preventDefault(); // one press, one check
      if (is(e, "hint") && hints > 0) {
        e.preventDefault();
        // A held ⌘' gives one hint, never both at once.
        if (!e.repeat) hint();
      } else if (is(e, "no-idea")) {
        e.preventDefault();
        void check(!tried, tried);
      } else if (is(e, "in-head") && card.in_head_ok) {
        e.preventDefault();
        if (!answer.trim()) answerInHead(); // as its button: off once he has typed
      } else if (is(e, "finish")) {
        e.preventDefault();
        void check();
      } else if (!inTextField(e) && digit !== null && digit <= 3) {
        e.preventDefault();
        flushSync(() => pickSure(digit));
        sureRef.current?.querySelectorAll("button")[digit - 1]?.focus();
      } else if (plain && e.key === "Enter" && (e.target as Element).matches('.quiz-sure [aria-checked="true"]')) {
        // On the choice he picked, ↵ goes on to Check; on another, it picks that one.
        e.preventDefault();
        if (!e.repeat) void check();
      }
      return;
    }
    if (inTextField(e)) return;
    if (e.repeat || (e.key === was && Date.now() - shownAnswerAt.current < 300)) return;
    if (digit !== null) {
      e.preventDefault();
      rate(digit, true);
    } else if (plain && e.key === "Enter" && suggested && onSurface) {
      e.preventDefault();
      rate(suggested, true);
    } else if (is(e, "edit-card")) {
      e.preventDefault();
      edit();
    } else if (is(e, "exercise-source") && passage) {
      e.preventDefault();
      openPassage();
    } else if (is(e, "copy") && getSelection()?.isCollapsed !== false) {
      // Words he selected are the Mac's own copy; with none, the exercise on screen is what ⌘C means (Finder, Linear).
      e.preventDefault();
      copyExercise();
    } else if (is(e, "ask") && !PHONE) {
      e.preventDefault();
      setAsking(true);
    } else if (is(e, "bad-version") && card.variant) {
      e.preventDefault();
      void badVersion();
    } else if (passage && (is(e, "passage-next") || is(e, "passage-prev"))) {
      e.preventDefault();
      setQuoteAt((i) => Math.max(0, Math.min(passage.quotes.length - 1, i + (is(e, "passage-next") ? 1 : -1))));
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);

  const left = queue?.length ?? 0;
  const skillOf = (id: string): Skill => skills.find((k) => k.id === id) ?? { id, name: id, priority: "P2" };
  const sureMiss = phase === "checked" && conf === 3 && suggested !== undefined && suggested <= 2;
  // The four ratings and the warning an unexpected one gets (D237). They are the bottom bar once the answer is
  // shown, on the Mac and the iPhone (D364, F887): nothing that loads above them, the passage first, can move them.
  const rateRow = phase === "checked" && card && entry && !end && (
    <>
      <RateLine key={card.id} next={s.forecast(card)?.next ?? null} at={landed ?? preview ?? suggested ?? 3} landed={landed} color={skillOf(entry.skills[0] ?? "").color} onAim={setPreview} onPick={rate}>
        {(place) => RATINGS.map((r, i) => (
          <Hint key={r} text={<>{i + 1 === suggested ? `${r}, suggested` : r} <kbd>{i + 1}</kbd>{i + 1 === suggested && <kbd>↵</kbd>}</>} side="top">
            <button className={`rate-${i + 1}${i + 1 === suggested ? " suggested" : ""}`} data-on={i + 1 === (landed ?? preview ?? suggested ?? 3) || undefined} data-armed={guard === i + 1 || undefined} disabled={busy} style={place(i)} onClick={(e) => rate(i + 1, !e.detail, e)} onFocus={(e) => e.currentTarget.matches(":focus-visible") && setPreview(i + 1)}>
              <span>{r}</span>
            </button>
          </Hint>
        ))}
      </RateLine>
      {guard !== undefined && (
        <p className="review-guard" role="status">
          {marks?.some((m) => m === false) ? missedOf(marks) : "This one is down as a miss."} Press {RATINGS[guard - 1]} again to keep it.
        </p>
      )}
    </>
  );
  // How sure, Hint, No idea and Check (D414). On the Mac they are Review's bottom bar while he answers, as
  // the four ratings are after (D364): one place for every exercise, and the exercise stands in the middle of the
  // window instead of over an empty lower half. The iPhone and the quick quiz keep them under the answer: on the
  // phone the keyboard covers the foot of the screen, and the quick quiz's window is too short for two bars.
  const comparison = answer.trim() || (answerBar && skippedFact);
  const fact = card?.kind === "card";
  const said = useMemo(() => ({ question: spoken(card?.question ?? ""), answer: spoken(card?.answer ?? "") }), [card?.question, card?.answer]);
  const directAnswer = answerBar && card?.kind === "card" && !comparison;
  const controls = phase === "answer" && card && (
    <>
      {card.kind === "card" && reading ? (
        <p className="review-retry" id="review-retry" role="status">Reading your answer…</p>
      ) : card.kind === "card" && tried ? (
        // How sure he was is already said: the second try asks only for the answer.
        <p className="review-retry" id="review-retry" role="status">Not a match. One more try.</p>
      ) : (
        <>
          <div className="quiz-label" id="review-sure">How sure are you?</div>
          <Sure refEl={sureRef} conf={conf} onPick={(n) => (conf === n ? (setConf(undefined), drafts.sure(card, answer)) : pickSure(n))} />
        </>
      )}
      <div className="review-foot">
        {card.kind === "prompt" && card.in_head_ok && (
          <Hint text="Answered in my head" keys="in-head" side="top">
            <button id="review-head" className="quiz-ghost" disabled={!!answer.trim()} onClick={answerInHead}>
              In my head
            </button>
          </Hint>
        )}
        {hintButton}
        <Hint text={tried ? "Show the answer" : "No idea"} keys="no-idea" side="top">
          <button className="quiz-ghost" onClick={() => void check(!tried, tried)}>
            {tried ? "Show answer" : "No idea"}
          </button>
        </Hint>
        {answerBar && (
          <Hint text="Later: at the end of this session" keys="later" side="top">
            <button className="quiz-ghost" onClick={later}>
              Later
            </button>
          </Hint>
        )}
        {/* Plain Return checks a typed Fact; on a blank line it reveals the answer. */}
        <Hint {...(card.kind === "card" && answer.trim() ? { text: <>Check your answer <kbd>↵</kbd></> } : { text: "Check your answer", keys: "finish" as const })} side="top">
          <button id="review-check" className="pill-btn quiz-go" disabled={!answer.trim()} onClick={() => void check()}>
            Check
          </button>
        </Hint>
      </div>
    </>
  );
  const quickGoalLabel = start ? `${minutes(start.active_ms + s.activeMs, start.goal_ms)} of ${start.goal_minutes} minutes today` : "";

  return (
    // A full-window sheet: Tab and ⇧Tab stay on the card, never in the hidden app behind it. Let go while a
    // layer sits over it (⌘K, ⌘/) or it is paused on a source, so that layer owns focus and Esc.
    <Trap off={paused || under}>
    <div className="review" ref={root} onClickCapture={oneTap} tabIndex={-1} role="dialog" aria-modal={!paused} aria-label="Review" hidden={paused && !PHONE} data-gives-back="" data-done={done} data-steps={done + left}>
      <div className="review-head" data-tauri-drag-region>
        {moment && !end && (
          // D271: a chip in the head bar, clear of the question and of every button he presses.
          <MomentChip key={moment.n} moment={moment} short={PHONE || !!quick} onGone={() => (noteUp.current = Date.now(), setMoment(null))} />
        )}
        {quick ? (
          // The quick quiz has no fixed length; what matters is that it counts toward today's goal (D60).
          start && !end && start.counts && (
            <Hint text={quickGoalLabel}>
              <div className="quick-ring">
                <Ring value={start.goal_ms ? (start.active_ms + s.activeMs) / start.goal_ms : 0} met={start.met} size={22} label={quickGoalLabel} />
              </div>
            </Hint>
          )
        ) : (
          // D246: nothing counts the session up here. Exercises done over everything due drew the backlog as a bar
          // that a miss set back, and the session never ended on it. The spacer keeps the buttons to the right.
          <span className="review-head-gap" />
        )}
        {finishing && <span className="loading"><Working label="Finishing…" /></span>}
        {s.canUndo && (
          <Hint text="Undo last rating" keys="undo">
            <button className="quiz-close" aria-label="Undo last rating" disabled={busy} onClick={() => s.undoLast()}>
              <ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />
            </button>
          </Hint>
        )}
        {/* The phone's exercise actions, one ⋯ as Mail's and Notes' (D235): Later before or after the answer, Edit
            once the answer is out (before, it would show it), and Retire. The Mac's toolbar under the answer
            holds them there, with Ask, which needs the Mac's AI (D7). */}
        {PHONE && card && entry && !end && phase !== "edit" && (
          <MoreButton
            className="quiz-close"
            label="Exercise actions"
            actions={actions}
          />
        )}
        <Hint text={<>Leave review <kbd>Esc</kbd></>}>
          <button className="quiz-close" aria-label="Leave review" onClick={() => (end ? onClose() : void s.finish(!quick))}>
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </Hint>
      </div>

      {/* VoiceOver hears each new card and the key points as marked (by the AI, or by him), not only the end screen. */}
      <div className="sr-only" aria-live="polite">
        {card && !end && queue?.length ? `Exercise ${done + 1}. ${said.question}${phase === "checked" ? (fact ? `. Answer: ${said.answer}. Rate your recall.` : `. Answer: ${said.answer}.${gradeError ? ` ${PHONE && gradeError !== KEY_POINTS_CHANGED ? "Checking answers runs on your Mac for now." : gradeError} Mark what you got, then rate your recall.` : ""}`) : ""}${marks?.some((m) => m !== undefined) ? `. Marked ${marks.filter(Boolean).length} of ${marks.length} key points` : ""}` : ""}
      </div>
      <div className="review-body">
        {error && (
          <p className="err" role="alert">
            {error}
            {(!queue || (entry && !card)) && (
              <>
                {" "}
                <Hint text={<>Try again <kbd>↵</kbd></>}>
                  <button className={PHONE ? "pill-btn" : "link"} autoFocus disabled={rechecking}
                    aria-label={rechecking ? "Checking…" : undefined} onClick={() => void retryLoad()}>
                    {rechecking ? <Working label="Checking…" /> : "Try again"}
                  </button>
                </Hint>
              </>
            )}
          </p>
        )}
        {!error && !end && (!queue || (entry && !card)) && <p className="loading"><Working label="Getting your exercises…" /></p>}
        {!error && !end && queue && !queue.length && s.reviewed > 0 && <p className="loading"><Working label="Wrapping up…" /></p>}
        {quick && !error && queue && !queue.length && !s.reviewed && <p className="loading">{nothingDue(s.start, pick, source)}</p>}
        {s.canPractise && (
          <div className="loading review-practice">
            <p role="status">{nothingDue(s.start, pick, source)}</p>
            <Hint text="Practise anyway" keys="practise">
              <button className="pill-btn quiz-go" disabled={busy} onClick={() => s.practise()}>Practise anyway</button>
            </Hint>
          </div>
        )}

        {s.goalSaid && !moment && !end && (
          <div className="review-goal" role="status">
            <Mole bare size={48} mood="wave" />
            <MoleSays lines={GOAL_SAID}>
              <Hint text={<>End the session <kbd>Esc</kbd></>}>
                <button className="moment-done" onClick={() => void s.finish()}>Done</button>
              </Hint>
            </MoleSays>
          </div>
        )}
        {end && <EndScreen end={end} notify={notify} skills={skills} quick={quick} onDone={() => onClose()} onAgain={() => onClose(end.again)} onDig={onDig} onOpenSource={quick ? undefined : onOpenSource} />}

        {!end && card && entry && (
          <WithMenu key={`${card.id}-${done}-${left}`} actions={() => (phase === "edit" ? [] : actions())}>
          <div className="review-card" data-kind={card.kind} data-id={card.id}>
            <div className="review-meta">
              {entry.skills.map((s) => (
                <SkillChip key={s} skill={skillOf(s)} />
              ))}
              {entry.state === "draft" && (
                <Hint text="First time you see this exercise">
                  <span className="review-new">New</span>
                </Hint>
              )}
              {entry.relearn && (
                <Hint text="Back for another try">
                  <span className="review-new again">Again</span>
                </Hint>
              )}
            </div>

            {phase === "edit" ? (
              <EditCard draft={draft} setDraft={setDraft} points={card.kind === "prompt"} ok={draftOk} busy={busy} onSave={() => void saveEdit()} onCancel={cancelEdit} />
            ) : (
              <div className="review-q" role="heading" aria-level={1}><ExerciseText text={card.question} dir={card.source_dir} /></div>
            )}
            {elsewhere?.id === card.id && elsewhere.turn === s.turn && phase !== "edit" && (
              <p className="review-elsewhere" role="status">
                Already reviewed elsewhere.{" "}
                <button className="link" onClick={() => s.passBy(card.id) && setElsewhere(null)}>Move on</button>
              </p>
            )}
            {card.figure && card.figure_file && phase !== "edit" && <Occluded file={card.figure_file} box={card.figure.box} shown={phase === "checked"} onOpen={(img) => setZoom({ img, from: img.getBoundingClientRect() })} />}

            {phase === "answer" && card.kind === "prompt" && (
              <>
                {cueLine}
                <Page>
                <Grow
                  ref={field}
                  // In the empty answer field there is no text to undo, so ⌘Z walks the app history.
                  data-app-undo={answer ? undefined : ""}
                  className="field quiz-answer"
                  aria-label="Your answer"
                  aria-describedby={earlier ? "review-draft-status" : undefined}
                  placeholder="In your own words…"
                  value={answer}
                  onChange={(e) => {
                    setAnswer(e.target.value);
                    drafts.keep(card, e.target.value, conf);
                  }}
                />
                </Page>
                {earlierLine}
                {!answerBar && controls}
              </>
            )}

            {phase === "answer" && card.kind === "card" && (
              <>
                {/* D359: a Fact is typed too, so recognising the answer can't pass for recalling it.
                    One line, as a short answer is; ↵ checks, and ↵ on an empty box is No idea. */}
                {cueLine}
                <input
                  ref={line}
                  data-app-undo={answer ? undefined : ""}
                  className="field quiz-answer quiz-answer-line"
                  data-tried={tried || undefined}
                  aria-label="Your answer"
                  aria-describedby={tried || reading ? "review-retry" : earlier ? "review-draft-status" : undefined}
                  readOnly={reading}
                  placeholder="Your answer…"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  value={answer}
                  onChange={(e) => {
                    setAnswer(e.target.value);
                    drafts.keep(card, e.target.value, conf);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
                    e.preventDefault();
                    if (e.repeat) return; // held past a miss, ↵ showed the answer before his second try
                    // On a second try an emptied box shows the answer, with his first try as his.
                    void check(!tried && !answer.trim(), tried && !answer.trim());
                  }}
                />
                {earlierLine}
                {!answerBar && controls}
              </>
            )}

            {phase === "checked" && (
              <>
                {/* D446: his answer in quiet text, then the answer, the largest thing under the question. */}
                {!inHead && !directAnswer && (
                  <div className="review-part">
                    <div className="quiz-kicker">Your answer</div>
                    <p className="quiz-yours">{comparison ? <Evidence answer={comparison} quote={shownQuote} /> : <span className="quiz-faint">No idea</span>}</p>
                  </div>
                )}
                <div className="review-part" data-part="answer" data-direct={directAnswer || undefined}>
                  {!directAnswer && <div className="quiz-kicker">Answer</div>}
                  <div className="review-answer"><ExerciseText text={card.answer} dir={card.source_dir} /></div>
                </div>
                {card.kind === "prompt" && card.rubric.length > 0 && (
                  <>
                    <div className="quiz-kicker">{inHead || gradeError ? "Key points · which did you get?" : "Key points"}</div>
                    <ul className="quiz-points">
                      {card.rubric.map((p, i) => {
                        const mark = marks?.[i];
                        const quote = quoteFor(i);
                        return (
                          <li key={i} className={mark === false ? "missed" : mark ? "got" : ""} onMouseEnter={() => setHoverPoint(i)} onMouseLeave={() => setHoverPoint(null)}>
                            {marks ? (
                              <Hint text={mark ? "Mark as missed" : "Mark as got"}>
                                <button
                                  className="quiz-mark"
                                  onFocus={() => setFocusPoint(i)}
                                  onBlur={() => setFocusPoint(null)}
                                  aria-pressed={mark}
                                  aria-label={mark ? `Got: ${spoken(p)}${quote ? `, from “${quote}”` : ""}. Mark as missed` : mark === false ? `Missed: ${spoken(p)}. Mark as got` : `${spoken(p)}. Mark as got`}
                                  onClick={() => (setRemark(false), setMarks((m) => m!.map((x, j) => (j === i ? !x : x))))}
                                >
                                  {mark ? <Check size={14} weight="bold" /> : <Circle size={14} weight="bold" />}
                                </button>
                              </Hint>
                            ) : (
                              <span className="quiz-mark wait" aria-hidden="true" />
                            )}
                            <span className="quiz-point"><ExerciseText text={p} inline /></span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                {card.kind === "prompt" && !marks && !gradeError && (
                  <p className="loading review-grading"><Working label="Checking your answer…" slow="This can take about 20 seconds." long="You can compare it with the answer and rate it yourself." /></p>
                )}
                {grade?.feedback && <div className="review-feedback"><ExerciseText text={grade.feedback} /></div>}
                {gradeError && PHONE ? (
                  // The phone can't run the AI that checks answers (D7): he marks the points himself, as their heading asks.
                  gradeError === KEY_POINTS_CHANGED && <p className="review-grade-failed">{gradeError} Mark what you got.</p>
                ) : gradeError && (
                  <p className="review-grade-failed">
                    {gradeError} Mark what you got, or{" "}
                    <button className="link" onClick={() => void runGrade()}>
                      try again
                    </button>
                    .
                  </p>
                )}
                {card.original && (
                  <details className="review-original">
                    <summary>Same idea as: <ExerciseText text={card.original.question} dir={card.source_dir} inline /></summary>
                    <div className="review-answer"><ExerciseText text={card.original.answer} dir={card.source_dir} /></div>
                  </details>
                )}
                {sureMiss && <p className="quiz-sure-miss">You were sure about this one. Worth a careful look.</p>}
                {passage && (
                  <WithMenu actions={() => [
                    ...(passage.quotes[quoteAt] ? [{ id: "copy", label: "Copy passage with its source", run: () => copied(citeQuote(passage.quotes[quoteAt]!.text, { title: passage.title, url: passage.url })) }] : []),
                    { id: "source", label: "Open in source", hint: label(keymap["exercise-source"]), run: openPassage },
                  ]}>
                  <figure className="review-passage" data-bare={passageRepeats || !passage.quotes.length || undefined}>
                    {passageRepeats ? null : passage.quotes.length > 1 ? (
                      <div className="review-quotes">
                        <Hint text="Previous passage" keys="passage-prev" side="top">
                          <button aria-label="Previous passage" disabled={quoteAt === 0} onClick={() => setQuoteAt(quoteAt - 1)}>
                            <CaretLeft size={14} weight="bold" aria-hidden="true" />
                          </button>
                        </Hint>
                        <Quote q={passage.quotes[quoteAt]!} />
                        <Hint text="Next passage" keys="passage-next" side="top">
                          <button aria-label="Next passage" disabled={quoteAt === passage.quotes.length - 1} onClick={() => setQuoteAt(quoteAt + 1)}>
                            <CaretRight size={14} weight="bold" aria-hidden="true" />
                          </button>
                        </Hint>
                      </div>
                    ) : (
                      passage.quotes[0] && <Quote q={passage.quotes[0]} />
                    )}
                    <figcaption>
                      <span>
                        {passage.quotes[quoteAt]?.time && <span className="review-time">{passage.quotes[quoteAt].time} · </span>}
                        {passage.title}
                      </span>
                      <Hint text="Open in source" keys="exercise-source" side="top">
                      <button
                        // The session stays open: leaving the source picks it up again on this card.
                        onClick={openPassage}
                      >
                        Open in source <ArrowSquareOut size={12} aria-hidden="true" />
                      </button>
                      </Hint>
                    </figcaption>
                  </figure>
                  </WithMenu>
                )}
                {passageGone && (
                  <figure className="review-passage">
                    <figcaption>
                      <span>{passageGone}</span>
                    </figcaption>
                  </figure>
                )}

                <div className="review-after">
                {/* How it has gone so far (D149); one never reviewed has nothing to show. */}
                {card.history && card.history.reviews.length > 0 && (
                  <div className="review-memory" data-color={skillOf(entry.skills[0] ?? "").color}>
                    <Timeline history={card.history} />
                  </div>
                )}
                {/* Its passage lands above this row and would move it from under a press (F2404): shown once that has settled. */}
                {!PHONE && <div className="review-tools" style={{ visibility: passage || passageGone ? undefined : "hidden" }}>
                  {/* The quick quiz window is too small for the mole's panel: there the chat stays under the ratings. */}
                  {quick && <Hint text="Ask about this" keys="ask" side="top">
                    <button aria-label="Ask about this" aria-pressed={asking} onClick={() => setAsking((v) => !v)}>
                      <ChatCircleDots size={14} aria-hidden="true" />
                    </button>
                  </Hint>}
                  <Hint text="Edit exercise" keys="edit-card" side="top">
                    <button aria-label="Edit exercise" onClick={edit}>
                      <PencilSimple size={14} aria-hidden="true" />
                    </button>
                  </Hint>
                  {card.variant && (
                    <Hint text="Bad version: show the original exercise" keys="bad-version" side="top">
                      <button aria-label="Bad version" disabled={busy} onClick={() => void badVersion()}>
                        <ThumbsDown size={14} aria-hidden="true" />
                      </button>
                    </Hint>
                  )}
                  <Hint text="Later: at the end of this session" keys="later" side="top">
                    <button aria-label="Later" disabled={busy} onClick={() => later()}>
                      <Clock size={14} aria-hidden="true" />
                    </button>
                  </Hint>
                  {entry.state === "draft" ? (
                    <Hint text="Delete exercise" keys="retire-card" side="top">
                      <button aria-label="Delete exercise" onClick={() => void retire()}>
                        <Trash size={14} aria-hidden="true" />
                      </button>
                    </Hint>
                  ) : (
                    <Hint text="Retire exercise: it won’t come back" keys="retire-card" side="top">
                      <button aria-label="Retire exercise" onClick={() => void retire()}>
                        <Archive size={14} aria-hidden="true" />
                      </button>
                    </Hint>
                  )}
                </div>}
                </div>
                {quick && askPanel}
              </>
            )}
          </div>
          </WithMenu>
        )}
      </div>
      {/* The mole, in his corner once the answer is out (never before: the chat would show it). A click or / opens
          his chat about this exercise beside Review; it closes with the rating and is kept with the exercise. */}
      {!quick && !PHONE && asks && !end && card && phase === "checked" && (asking ? askPanel : (
        <TutorBubble wave={wave} name="Ask about this" label="Ask about this" keys="ask" onOpen={() => setAsking(true)} />
      ))}
      {!end && card && entry && answerBar && controls && <div className="review-bar answer-bar"><div className="answer-row">{controls}</div></div>}
      {!end && card && entry && (rateRow ? <div className="review-bar">{rateRow}</div> : (!answerBar || phase === "edit") && <KeyFoot phase={phase} kind={card.kind} hint={cued < hints} inHead={!!card.in_head_ok} tried={tried} />)}
      {zoom && (PHONE ? <FigureView {...zoom} onClose={() => setZoom(null)} /> : <FigureZoom fig={zoom} item="" notify={notify} onClose={() => setZoom(null)} />)}
    </div>
    </Trap>
  );
}

/** The review footer while he answers or edits: the keys for this step, Raycast's action bar (DESIGN.md). Once the
 *  answer is shown the Mac's bar is the four ratings instead (D364); the iPhone shows no key bar. */
function KeyFoot({ phase, kind, hint, inHead, tried }: { phase: Phase; kind: CardFull["kind"]; hint: boolean; inHead: boolean; tried: boolean }) {
  const map = useKeymap();
  const k = (id: KeyId) => label(map[id]);
  const rows: [string, string][] =
    phase === "edit"
      ? [[k("finish"), "Save"], ["Esc", "Cancel"]]
      : kind === "prompt"
        ? // No "1 2 3" here: digits type into the answer; ⇥ goes to How sure, and then 1–3 work.
          [[k("finish"), "Check"], ...(inHead ? [[k("in-head"), "In my head"] as [string, string]] : []), ...(hint ? [[k("hint"), "Hint"] as [string, string]] : []), [k("no-idea"), "No idea"], [k("later"), "Later"], ["Esc", "Leave"]]
        : // A Fact's one line (D359): ↵ checks, and on an empty box is No idea.
          [["↵", "Check"], ...(hint ? [[k("hint"), "Hint"] as [string, string]] : []), [k("no-idea"), tried ? "Show answer" : "No idea"], [k("later"), "Later"], ["Esc", "Leave"]];
  return (
    <div className="review-keys" aria-hidden="true">
      {rows.map(([key, what]) => (
        <span key={what}>
          <kbd>{key}</kbd> {what}
        </span>
      ))}
    </div>
  );
}

/** The iPhone's Explain answer is written on the page itself, with no box (Tyler, 2027-01-02): a tap anywhere under the
 *  question puts the caret there. */
const Page = ({ children }: { children: ReactNode }) => (PHONE ? <label className="review-page">{children}</label> : children);

function Sure({ refEl, conf, onPick }: { refEl: React.RefObject<HTMLDivElement | null>; conf?: number; onPick: (n: number) => void }) {
  return (
    // One Tab stop, ← → between the three (Radix, as Settings' segmented rows); a click on the one picked picks it again.
    <ToggleGroup.Root type="single" className="quiz-sure" aria-labelledby="review-sure" ref={refEl} value={conf ? String(conf) : ""} onValueChange={(v) => onPick(v ? Number(v) : conf!)} onFocus={focusPicked}>
      {SURE.map((label, i) => (
        <Hint key={label} text={<>{label} <kbd>{i + 1}</kbd></>} side="top">
          {/* Keeps focus in the answer, so on iPhone the keyboard stays up and Check doesn't move under the finger. */}
          <ToggleGroup.Item value={String(i + 1)} onMouseDown={(e) => e.preventDefault()}>
            {label}
          </ToggleGroup.Item>
        </Hint>
      ))}
    </ToggleGroup.Root>
  );
}

export function EditCard({ draft, setDraft, points, ok, busy, onSave, onCancel }: {
  draft: { question: string; answer: string; points: string };
  setDraft: (d: { question: string; answer: string; points: string }) => void;
  /** An Explain card: its key points, what his answer is marked against, are edited too. */
  points: boolean;
  ok: boolean;
  busy: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="review-edit">
      <label className="quiz-label" htmlFor="edit-q">Question</label>
      <Grow id="edit-q" autoFocus readOnly={busy} className="field quiz-answer short" value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} />
      <label className="quiz-label" htmlFor="edit-a">Answer</label>
      <Grow id="edit-a" readOnly={busy} className="field quiz-answer" value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} />
      {points && (
        <>
          <Hint text="One key point a line: what an answer is marked against">
            <label className="quiz-label" htmlFor="edit-p">Key points</label>
          </Hint>
          <Grow id="edit-p" readOnly={busy} className="field quiz-answer" value={draft.points} onChange={(e) => setDraft({ ...draft, points: e.target.value })} />
        </>
      )}
      <div className="review-foot">
        {/* While it saves, Esc waits (and so does Cancel), so the hint doesn't promise it. */}
        <Hint text={<>Cancel <kbd>Esc</kbd></>} side="top" off={busy}>
          <button className="quiz-ghost" aria-disabled={busy || undefined} onClick={() => !busy && onCancel()}>
            Cancel
          </button>
        </Hint>
        <Hint text="Save exercise" keys="finish" side="top">
          <button className="pill-btn quiz-go" disabled={busy || !ok} onClick={onSave}>
            Save
          </button>
        </Hint>
      </div>
    </div>
  );
}


/** What the mole says when the day's goal closes mid-session (D246). */
const GOAL_SAID = [{ text: "Goal met. The rest is extra." }];

/** How long the goal's note must show before a rating counts it as read. */
const NOTE_READ = 1500;

export function Review(props: Parameters<typeof Session>[0]) {
  const session = <Session {...props} />;
  // Quick quizzes, a single source, the two-minute return and a press on the question Home asks go straight to an exercise.
  if (props.quick || props.source || props.short || props.straight) return session;
  return (
    <ReviewCheckIn pick={props.pick} skills={props.skills} under={props.under} onClose={props.onClose} notify={props.notify} giveBack={props.giveBack}>
      {session}
    </ReviewCheckIn>
  );
}
