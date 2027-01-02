import { ReturnRecall } from "./ReturnRecall";
import { useEffect, useRef, useState } from "react";
import { AheadLine } from "./DayLine";
import { endMood, endSays, endVoice, sessionLine, recallLine, weeksAgo } from "./end-says";
import { ExerciseText } from "./ExerciseText";
import { change } from "./change";
import { cueOf, keepField, planChange, PlanField, planSettled, Stone, TryLine, usesOf, whenSaid } from "./Forge";
import { Grow } from "./Grow";
import { escTaken, Hint } from "./Hint";
import { ArrowSquareOut } from "./icons";
import { citeExercises, copyCited } from "./cite";
import { WithMenu } from "./Menu";
import { waiting } from "./Home";
import { Letters } from "./Letters";
import { Mole } from "./Mole";
import { MoleSays } from "./MoleSays";
import { is, keepKeysIn } from "./keys";
import { errorText, type Notify } from "./util";
import { PHONE, type ReviewProgress, type Skill, type Try } from "./ore";
import { SkillSaid } from "./Skills";
import type { End } from "./review-session";
import { minutes, minutesText, Ring } from "./Ring";
import { sfx } from "./sfx";
import { still } from "./still";
import { markPlanAsked, planToSay } from "./try-asked";

export const SURE = ["Guess", "Think so", "Sure"] as const;

/** D248: show the milestone first. Both answers can be long, so reading them is a choice. */
function ThenNow({ pair, showInterval }: { pair: NonNullable<End["session"]["then_now"]>; showInterval: boolean }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="then-now" aria-label="Then and now" data-expanded={expanded || undefined}>
      {showInterval && <p className="then-now-interval">{recallLine(pair.then_ts)}</p>}
      <p className="then-now-q"><ExerciseText text={pair.question.replace(/_{4,}/g, "____")} inline /></p>
      <button type="button" className="quiz-ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "Hide answers" : "Compare answers"}
      </button>
      {expanded && (
        <dl>
          <dt>{weeksAgo(pair.then_ts)} ago</dt>
          <dd data-then>{pair.then}</dd>
          <dt>Today</dt>
          <dd>{pair.now}</dd>
        </dl>
      )}
    </section>
  );
}

/** The plan he is on, said from memory from its When (the cue that says which plan, and that must bring it back), then beside the real one (D476). He compares them himself:
 *  nothing is graded or kept. An empty ↵ is Done, so skipping it is the press that ends any session.
 *  A try with no When has no plan to recall: that is what he is asked for, and it is saved. */
function SayPlan({ t, skill, notify, onDone, onShown }: { t: Try; skill?: Skill; notify: Notify; onDone: () => void; onShown: () => void }) {
  const [v, setV] = useState("");
  const [shown, setShown] = useState(false);
  const real = useRef<HTMLDListElement>(null);
  // In a window the screen outgrows, the plan comes up from under the foot's bar, as the field does on focus.
  useEffect(() => void real.current?.scrollIntoView({ block: "nearest" }), [shown]);
  // Asked once he can see it: in a short window it starts under the foot's bar, and Done there is no answer to it.
  const ask = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const seen = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && markPlanAsked(t.id), { rootMargin: "0px 0px -96px", threshold: 1 });
    seen.observe(ask.current!);
    return () => seen.disconnect();
  }, [t.id]);
  const cue = cueOf(t);
  const show = () => (setShown(true), onShown());
  /** The When he gives it here, once saved; ⌘Z gives the field back. */
  const [when, setWhen] = useState("");
  const plan = async (to: string) => {
    const ok = await change(notify, planChange(t, { when: to }, (now) => setWhen(now.when ?? "")));
    if (ok && to) onShown();
    return ok;
  };
  if (!cue.when) return (
    <section className="end-plan" aria-label="Plan your try">
      <p ref={ask} className="end-plan-ask" data-color={skill?.color}><Stone uses={usesOf(t)} size={16} /> <span><TryLine t={t} /></span></p>
      {when ? <p className="end-plan-when" role="status">{whenSaid(when)}</p> : <>
        <PlanField label="When" hint="the moment that starts it" value="" draftKey={`${t.id} when`} onSave={plan} onEmpty={onDone} />
        <button className="settings-btn" onMouseDown={keepField} onClick={(e) => {
          const field = e.currentTarget.parentElement!.querySelector<HTMLTextAreaElement>(".field")!;
          if (field.value.trim()) void planSettled(t);
          else field.focus();
        }}>Save</button>
      </>}
    </section>
  );
  return (
    <section className="end-plan" aria-label="Your plan, from memory">
      <p ref={ask} className="end-plan-ask" data-color={skill?.color}><Stone uses={usesOf(t)} size={16} /> <span>{cue.when ? <>{cue.when}, what’s your plan?</> : <>What’s your plan{skill && <> for <SkillSaid skill={skill} /></>}?</>} Say it from memory.</span></p>
      {!shown ? (
        <>
          <Grow className="field" aria-label="Your plan, from memory" placeholder="I’ll…" value={v} onChange={(e) => setV(e.target.value)} onFocus={(e) => PHONE || e.currentTarget.scrollIntoView({ block: "nearest" })}
            onKeyDown={(e) => {
              keepKeysIn(e);
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              if (!e.repeat) (v.trim() ? show : onDone)();
            }} />
          <button className="settings-btn" onClick={show}>Show my plan</button>
        </>
      ) : (
        <dl ref={real}>
          {v.trim() && <><dt>You said</dt><dd>{v.trim()}</dd></>}
          <dt>I’ll</dt><dd data-plan>{cue.does}</dd>
        </dl>
      )}
    </section>
  );
}

/** Minutes running up from `from` to `to` over `ms`, slowing into the last one; there at once under Reduce Motion. */
function useCount(from: number, to: number, ms: number): number {
  const [n, setN] = useState(() => (still() ? to : Math.min(from, to)));
  useEffect(() => {
    if (still() || from >= to) return setN(to);
    const t0 = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const x = Math.min(1, Math.max(0, (now - t0) / ms));
      setN(Math.round(from + (to - from) * (1 - (1 - x) ** 3)));
      if (x < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [from, to, ms]);
  return n;
}

const RING_MS = 1300;
/** When the ahead line and the mole arrive. */
const AHEAD_AT = 350, SAID_AT = 900;

/** The end of a session (D62, D467 "Look ahead"): the day's minutes, what came back to him, and the days
 *  ahead with each exercise on the one it returns; then what he showed, and the mole's one line. The count is of
 *  memories kept, never a score. */
export function EndScreen({ end, skills, quick, notify, onDone, onAgain, onDig, onOpenSource }: { /** Opens where a missed exercise came from; the ending waits behind it. */ onOpenSource?: (item: string, at: string | undefined, exercise: string) => void; end: End; skills: Skill[]; notify: Notify; quick?: boolean; onDone: () => void; onAgain: () => void; onDig?: (skill: string) => void }) {
  // The screen opens at its top, with Done holding the keys: on a short phone it is taller than the window, and the
  // scroll the last exercise left (its rating buttons at the foot) and a plain autoFocus on Done opened it past the
  // goal line and the mole (Codex UX sweep).
  // With a plan to say, its field has the keys instead, where he can see it: not under the foot's bar in a short
  // window, nor on the iPhone, whose keyboard would cover the end of his session.
  const done = useRef<HTMLButtonElement>(null);
  const [plan] = useState(() => planToSay(end.tries ?? []));
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const body = done.current?.closest(".review-body");
    if (body) body.scrollTop = 0;
    const field = PHONE ? null : body?.querySelector<HTMLElement>(".end-plan .field");
    const seen = field && field.getBoundingClientRect().bottom <= done.current!.parentElement!.getBoundingClientRect().top;
    (seen ? field : done.current)?.focus({ preventScroll: true });
    setBelow(!!field && !seen);
  }, []);
  const { session: s, today: t, before: b } = end;
  // D373: what he missed this session, each with its answer, behind a quiet count beside Done.
  const missed = s.missed ?? [];
  const [missedOpen, setMissedOpen] = useState(false);
  const missedLink = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const copy = (ms: typeof missed) => void copyCited(citeExercises(ms)).then(() => notify("Copied as Markdown"), (e) => notify(errorText(e), "error"));
  const copyRef = useRef(copy);
  copyRef.current = copy;
  const missedList = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!missedOpen) {
      // Back puts the keys where he was.
      if (wasOpen.current) missedLink.current?.focus({ preventScroll: true });
      return;
    }
    wasOpen.current = true;
    const body = done.current?.closest(".review-body");
    if (body) body.scrollTop = 0;
    // The count he pressed is gone: the list takes the keys, so arrows scroll it and ↵ is not Done by accident.
    missedList.current?.focus({ preventScroll: true });
    const on = (e: KeyboardEvent) => {
      if (missedList.current?.closest("[hidden]")) return; // he is reading the source behind it
      if (e.key === "Escape" && !escTaken(e)) (e.preventDefault(), setMissedOpen(false));
      // No words selected: ⌘C is the list he is looking at.
      if (is(e, "copy") && getSelection()?.isCollapsed !== false) (e.preventDefault(), copyRef.current(missed));
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [missedOpen]);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  // Where its foot is, told to the toasts (Toast.tsx), which stand clear of it: the foot follows the ending as it
  // fills, so no fixed place is clear of Done (real-use round 17: a toast still up covered it, and held under the pointer).
  useEffect(() => {
    if (!host) return;
    const tell = (gone?: boolean) => {
      const f = gone ? null : host.querySelector(".review-foot")?.getBoundingClientRect();
      window.dispatchEvent(new window.CustomEvent("ore:end-foot", { detail: f ? { top: f.top, bottom: f.bottom } : null }));
    };
    const say = () => tell();
    const seen = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(say);
    seen?.observe(host);
    // The foot moves with a scroll too (it leaves its stuck place at the end; on the iPhone it scrolls with the
    // page), and its first place is read while the ending still slides in.
    window.addEventListener("resize", say);
    window.addEventListener("scroll", say, { capture: true, passive: true });
    host.addEventListener("animationend", say);
    say();
    return () => (seen?.disconnect(), window.removeEventListener("resize", say), window.removeEventListener("scroll", say, { capture: true }), host.removeEventListener("animationend", say), tell(true));
  }, [host]);

  const calm = still();
  const skill = (id: string) => skills.find((x) => x.id === id);
  const closed = t.met && !!b && !b.met;
  // Caught up short of the goal still counts (D60), but it isn't the goal being met.
  const short = t.counts && t.caught_up && t.active_ms < t.goal_ms;
  const [roll] = useState(Math.random);
  const said = endSays({ session: s, closed, short, roll, plain: quick, ups: [] });
  // He says a word aloud as he takes it, on the few days that earn one (D330); the quick quiz has no mole.
  const aloud = quick ? null : endVoice(said, { session: s, closed });

  // The order of it: the ring and its minutes, the days ahead, then the mole's line.
  const [step, setStep] = useState<"start" | "ahead" | "said">(calm ? "said" : "start");
  // Each sound once: an effect can run again for the same moment (React's strict mode runs a mount's twice).
  const played = useRef(new Set<string>());
  const once = (key: string, play: () => void) => void (!played.current.has(key) && (played.current.add(key), play()));
  useEffect(() => {
    once("done", () => sfx("done"));
    if (calm) return;
    const ids: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, f: () => void) => void ids.push(setTimeout(f, ms));
    at(AHEAD_AT, () => setStep("ahead"));
    at(SAID_AT, () => setStep("said"));
    return () => ids.forEach(clearTimeout);
  }, []);
  const speaks = step === "said";
  useEffect(() => void (speaks && aloud && once("aloud", () => sfx(aloud, { after: 0.1 }))), [speaks]);

  const goalMs = t.goal_ms, part = (x: ReviewProgress | null) => (!x ? 0 : x.met ? 1 : x.goal_ms ? x.active_ms / x.goal_ms : 0);
  const to = minutes(t.active_ms, goalMs), n = useCount(end.turned ? 0 : minutes(b?.active_ms ?? 0, goalMs), to, RING_MS);
  const shown = to === 0 ? minutesText(t.active_ms, goalMs) : String(n);
  const goal = goalMs > 0;
  // A session that crossed midnight counts the new day's minutes alone, and says so.
  const unit = `${goal ? ` of ${t.goal_minutes}` : ""} min${end.turned ? " today" : ""}`;
  const ahead = s.ahead ?? [];
  return (
    <div className="review-end" role="status" ref={setHost} data-missed={missedOpen || undefined}>
      <header className="end-day" data-closed={closed && !calm ? "" : undefined}>
        {goal && <Ring value={part(t)} from={end.turned ? 0 : part(b)} met={t.met} size={56} label={null} />}
        <h2>
          <span aria-hidden="true"><Letters text={shown} />{unit}</span>
          <span className="sr-only">{minutesText(t.active_ms, goalMs)}{unit}</span>
        </h2>
      </header>
      <p className="end-recall">
        {[sessionLine(s), short && "You’re all caught up, so today counts.",
          ahead.length > 0 && (ahead.length === 1 ? "This is when it comes back." : "This is when each one comes back.")].filter(Boolean).join(" ")}
      </p>
      {ahead.length > 0 && <AheadLine dues={ahead} colorOf={(id) => skill(id)?.color} go={step !== "start"} />}
      {/* "Caught up" never hides the new exercises the daily limits hold back (D65). */}
      {t.caught_up && t.new_waiting > 0 && <p className="quiz-faint">{waiting(t)}</p>}
      {/* D243, D252: the mole says one line, the rarest true thing or his verdict. Its room is kept from the start, so
          nothing under it moves when he speaks. The quick quiz has no mole, and only its rare lines are said. */}
      {said && (quick ? <p className="end-line">{said.text}</p> : (
        <div className="end-mole" data-waits={speaks ? undefined : ""}>
          <Mole bare size={64} mood={speaks ? endMood(said, { session: s, closed, still: calm }) : "idle"} />
          <div className="end-mole-says">
            <MoleSays className="end-says" lines={[said]} run={speaks} blip={!aloud} />
            {said.question && <p className="says-about"><ExerciseText text={said.question.replace(/_{4,}/g, "____")} inline /></p>}
          </div>
        </div>
      ))}
      <ReturnRecall session={s} />
      {s.then_now && <ThenNow key={s.id} pair={s.then_now} showInterval={said?.rare?.kind !== "then"} />}
      {/* D165: how often he is right at each of his three taps, so he sees whether they mean anything, not only whether Sure is too sure. */}
      {s.calibration && (
        <div className="review-calibration" role="group" aria-label="When you say">
          <span className="review-calibration-label">When you say</span>
          {s.calibration.levels.filter((l) => l.right !== null).map((l) => (
            <Hint key={l.confidence} text={`Right ${Math.round(l.right! * l.n)} of ${l.n} Explain answers in the last 12 weeks`}>
              <span className="review-calibration-row" tabIndex={0} aria-label={`${SURE[l.confidence - 1]}: right ${Math.round(l.right! * 100)}%`}>
                <span className="review-calibration-name">{SURE[l.confidence - 1]}</span>
                <span className="review-calibration-bar" aria-hidden="true" style={{ "--at": l.right! } as React.CSSProperties} />
                <span className="review-calibration-pct">{Math.round(l.right! * 100)}%</span>
              </span>
            </Hint>
          ))}
        </div>
      )}
      {plan && <SayPlan t={plan} notify={notify} skill={skill(plan.activeSkill ?? "")} onDone={onDone} onShown={() => done.current?.focus({ preventScroll: true })} />}
      {/* D325: a skill ready to be explained whole, from memory. One line, never owed: a click opens its Dig. One thing
          asked at a time: a plan to say comes first, and the dig is offered after another session, unless a short window hides the plan. */}
      {end.dig && onDig && (!plan || below) && (
        <Hint text="Explain the whole skill from memory · about 4 minutes">
          <button className="review-try review-dig" onClick={() => onDig(end.dig!.skill)}>
            <Stone size={16} uses={2} />
            <span>
              <span className="review-try-plan">{end.dig.goal}</span>
              <span className="review-try-from">Dig · <SkillSaid skill={skill(end.dig.skill) ?? { name: end.dig.skill }} /></span>
            </span>
          </button>
        </Hint>
      )}
      {/* The day's screen stays as it was behind the list (hidden, not unmounted: nothing plays twice). */}
      {missedOpen && (
        <section className="end-missed" aria-label="Missed today" tabIndex={-1} ref={missedList}>
          <p className="quiz-kicker">Missed today</p>
          <ul>
            {missed.map((m) => (
              <WithMenu key={m.card} hold actions={() => [
                ...(m.item && onOpenSource ? [{ id: "source", label: "Open in source", run: () => onOpenSource(m.item!, m.at, m.card) }] : []),
                { id: "copy", label: "Copy as Markdown", run: () => copy([m]) },
                ...(missed.length > 1 ? [{ id: "copy-all", label: `Copy all ${missed.length}`, run: () => copy(missed) }] : []),
              ]}>
                <li>
                  <span className="end-missed-q"><ExerciseText text={m.question} inline /></span>
                  <span className="end-missed-a"><ExerciseText text={m.answer} inline /></span>
                  {m.item && onOpenSource && (
                    <button className="end-missed-from" onClick={() => onOpenSource(m.item!, m.at, m.card)}>
                      Open in source <ArrowSquareOut size={12} aria-hidden="true" />
                    </button>
                  )}
                </li>
              </WithMenu>
            ))}
          </ul>
        </section>
      )}
      {/* Done first, under the line everything here starts at; the rest beside it. */}
      <div className="review-foot">
        <Hint text={<>Done <kbd>↵</kbd></>}>
          <button ref={done} className="pill-btn quiz-go" onClick={onDone}>
            Done
          </button>
        </Hint>
        {!missedOpen && t.due > 0 && (
          <button className="quiz-ghost" onClick={onAgain}>
            Keep going
          </button>
        )}
        {missedOpen ? (
          <Hint text={<>Back <kbd>Esc</kbd></>}>
            <button className="quiz-ghost" onClick={() => setMissedOpen(false)}>
              Back
            </button>
          </Hint>
        ) : missed.length > 0 && (
          <Hint text="What you missed, with the answers">
            <button ref={missedLink} className="quiz-ghost end-missed-open" onClick={() => setMissedOpen(true)}>
              {missed.length} missed
            </button>
          </Hint>
        )}
      </div>
    </div>
  );
}
