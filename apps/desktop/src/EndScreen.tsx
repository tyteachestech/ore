import { useEffect, useRef, useState } from "react";
import { AheadLine } from "./DayLine";
import { endMood, endSays, endVoice, levelUps, recallLine, weeksAgo } from "./end-says";
import { ExerciseText } from "./ExerciseText";
import { bare, planOf, Stone, usesOf } from "./Forge";
import { Grow } from "./Grow";
import { CUT_MS, Cutting } from "./Gem";
import { Hint } from "./Hint";
import { SkillIcon } from "./IconPicker";
import { waiting } from "./Home";
import { Letters } from "./Letters";
import { Mole } from "./Mole";
import { MoleSays } from "./MoleSays";
import { keepKeysIn } from "./keys";
import { PHONE, type ReviewProgress, type Skill, type Try } from "./ore";
import type { End } from "./review-session";
import { minutes, minutesText, Ring } from "./Ring";
import { layer, sfx } from "./sfx";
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

/** The plan he is on, said from memory, then beside the real one (D476). He compares them himself:
 *  nothing is graded or kept. An empty ↵ is Done, so skipping it is the press that ends any session. */
function SayPlan({ t, skill, onDone, onShown }: { t: Try; skill?: string; onDone: () => void; onShown: () => void }) {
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
  const show = () => (setShown(true), onShown());
  return (
    <section className="end-plan" aria-label="Your plan, from memory">
      <p ref={ask} className="end-plan-ask"><Stone uses={usesOf(t)} size={16} /> <span>What’s your plan{skill ? ` for ${skill}` : ""}? Say it from memory.</span></p>
      {!shown ? (
        <>
          <Grow className="field" aria-label="Your plan, from memory" placeholder={t.when ? "When…, I’ll…" : "I’ll…"} value={v} onChange={(e) => setV(e.target.value)} onFocus={(e) => PHONE || e.currentTarget.scrollIntoView({ block: "nearest" })}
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
          {t.when && <><dt>When</dt><dd data-plan>{bare(t.when, "When")}</dd></>}
          <dt>I’ll</dt><dd data-plan>{planOf(t)}</dd>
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

type Won = { skill: string; gems: { seam: boolean; polished: boolean; /** Solid before today: a remix passed polished it. */ old?: boolean }[]; level?: number };
/** What the session made solid, a row for each skill: its gems, and its level where that is new. */
export function wonBy({ session: s, today, before }: Pick<End, "session" | "today" | "before">): Won[] {
  const rows = new Map<string, Won>();
  const row = (skill: string) => rows.get(skill) ?? (rows.set(skill, { skill, gems: [] }), rows.get(skill)!);
  (s.cut ?? []).forEach((skill, i) => row(skill).gems.push({ seam: s.grades?.[i] === "mended", polished: s.grades?.[i] === "polished" }));
  (s.polished ?? []).forEach((skill) => row(skill).gems.push({ seam: false, polished: true, old: true }));
  for (const k of levelUps(s, today, before)) row(k.skill).level = k.level;
  return [...rows.values()].sort((a, b) => Number(!!b.level) - Number(!!a.level) || b.gems.length - a.gems.length);
}
/** More gems than this in a row, or rows on the screen, are a number. */
const GEMS = 6, ROWS = 3;

const RING_MS = 1300;
/** When the ahead line starts, the first gem is cut, and how far apart the gems follow. */
const AHEAD_AT = 350, GEM_AT = 900, GEM_GAP = 160;

/** The end of a session (D62, D467 "Look ahead"): the day's minutes, what came back to him, and the days
 *  ahead with each exercise on the one it returns; then what became solid, and the mole's one line. The count is of
 *  memories kept, never a score. */
export function EndScreen({ end, skills, quick, onDone, onAgain, onDig }: { end: End; skills: Skill[]; quick?: boolean; onDone: () => void; onAgain: () => void; onDig?: (skill: string) => void }) {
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
    const on = (e: KeyboardEvent) => e.key === "Escape" && setMissedOpen(false);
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
  const [won] = useState(() => wonBy(end));
  const [roll] = useState(Math.random);
  const said = endSays({ session: s, closed, short, roll, plain: quick, ups: levelUps(s, t, b).map((k) => ({ skill: k.skill, name: skill(k.skill)?.name ?? k.skill })) });
  // He says a word aloud as he takes it, on the few days that earn one (D330); the quick quiz has no mole.
  const aloud = quick ? null : endVoice(said, { session: s, closed });

  // The order of it: the ring and its minutes, the days ahead, the gems one after another, then the mole's line.
  const [step, setStep] = useState<"start" | "ahead" | "said">(calm ? "said" : "start");
  const [cut, setCut] = useState(calm ? Infinity : 0);
  const gems = Math.min(ROWS * GEMS, won.slice(0, ROWS).reduce((n, w) => n + w.gems.slice(0, GEMS).filter((x) => !x.old).length, 0));
  // Each sound once: an effect can run again for the same moment (React's strict mode runs a mount's twice).
  const played = useRef(new Set<string>());
  const once = (key: string, play: () => void) => void (!played.current.has(key) && (played.current.add(key), play()));
  useEffect(() => {
    once("done", () => sfx("done"));
    if (calm) return;
    const ids: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, f: () => void) => void ids.push(setTimeout(f, ms));
    at(AHEAD_AT, () => setStep("ahead"));
    // Each gem chimes as it is cut, a step up a major scale from the one before.
    for (let i = 0; i < gems; i++) at(GEM_AT + i * GEM_GAP, () => (setCut(i + 1), once(`gem${i}`, () => layer("right", { up: [0, 2, 4, 7, 9][Math.min(i, 4)], after: CUT_MS / 2000, level: 0.5 }))));
    at(GEM_AT + (gems ? (gems - 1) * GEM_GAP + CUT_MS : 0), () => setStep("said"));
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
  const seen = s.kept + (s.missed_count ?? 0), ahead = s.ahead ?? [];
  const back = ahead.length === 1 ? "This is when it comes back." : "This is when each one comes back.";
  let g = 0;
  return (
    <div className="review-end" role="status" ref={setHost} data-missed={missedOpen || undefined}>
      <header className="end-day" data-closed={closed && !calm ? "" : undefined}>
        {goal && <Ring value={part(t)} from={end.turned ? 0 : part(b)} met={t.met} size={56} label={`${minutes(t.active_ms, goalMs)} of ${t.goal_minutes} minutes today`} />}
        <h2>
          <span aria-hidden="true"><Letters text={shown} />{unit}</span>
          <span className="sr-only">{minutesText(t.active_ms, goalMs)}{unit}</span>
        </h2>
      </header>
      <p className="end-recall">
        {s.kept > 0 && <>You recalled {seen > s.kept ? <><b>{s.kept}</b> of {seen}</> : seen === 1 ? "it" : <>all <b>{s.kept}</b></>}. </>}
        {short && "You’re all caught up, so today counts. "}
        {ahead.length > 0 && back}
      </p>
      {ahead.length > 0 && <AheadLine dues={ahead} colorOf={(id) => skill(id)?.color} go={step !== "start"} />}
      {/* "Caught up" never hides the new exercises the daily limits hold back (D65). */}
      {t.caught_up && t.new_waiting > 0 && <p className="quiz-faint">{waiting(t)}</p>}
      {won.length > 0 && (
        <ul className="end-won" aria-label="Solid now">
          {won.slice(0, ROWS).map((w) => {
            const sk = skill(w.skill), solid = w.gems.filter((x) => !x.polished).length, polished = w.gems.length - solid;
            return (
              <li key={w.skill} data-color={sk?.color}>
                {sk && <SkillIcon icon={sk.icon} color={sk.color} dot />}
                <span className="end-won-name">{sk?.name ?? "No skill"}</span>
                {w.level && <span className="end-won-level" data-landed={speaks && !calm ? "" : undefined}>Level {w.level}</span>}
                {w.gems.length > 0 && (
                  <span className="end-won-gems" role="img" aria-label={[solid && `${solid} cut`, polished && `${polished} polished`].filter(Boolean).join(", ")}>
                    {w.gems.slice(0, GEMS).map((x, i) => {
                      const at = x.old ? 0 : g++;
                      return (
                        <Hint key={i} text={x.polished ? "Polished: you passed it as a remix" : x.seam ? "Won back: you missed it once and cut it again" : "Cut: you'd still recall it three weeks from now"}>
                          <span><Cutting go={at < cut} still={calm || x.old} size={24} seam={x.seam} polished={x.polished} /></span>
                        </Hint>
                      );
                    })}
                    {w.gems.length > GEMS && <b>+{w.gems.length - GEMS}</b>}
                  </span>
                )}
              </li>
            );
          })}
          {won.length > ROWS && <li className="end-won-more">Also {won.slice(ROWS).map((w) => skill(w.skill)?.name ?? "No skill").join(", ")}</li>}
        </ul>
      )}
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
      {plan && <SayPlan t={plan} skill={skill(plan.activeSkill ?? "")?.name} onDone={onDone} onShown={() => done.current?.focus({ preventScroll: true })} />}
      {/* D325: a skill ready to be explained whole, from memory. One line, never owed: a click opens its Dig. One thing
          asked at a time: a plan to say comes first, and the dig is offered after another session, unless a short window hides the plan. */}
      {end.dig && onDig && (!plan || below) && (
        <Hint text="Explain the whole skill from memory · about 4 minutes">
          <button className="review-try review-dig" onClick={() => onDig(end.dig!.skill)}>
            <Stone size={16} uses={2} />
            <span>
              <span className="review-try-plan">{end.dig.goal}</span>
              <span className="review-try-from">Dig · {skill(end.dig.skill)?.name}</span>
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
              <li key={m.card}>
                <span className="end-missed-q"><ExerciseText text={m.question} inline /></span>
                <span className="end-missed-a"><ExerciseText text={m.answer} inline /></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="review-foot center">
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
        {!missedOpen && t.due > 0 && (
          <button className="quiz-ghost" onClick={onAgain}>
            Keep going
          </button>
        )}
        <Hint text={<>Done <kbd>↵</kbd></>}>
          <button ref={done} className="pill-btn quiz-go" onClick={onDone}>
            Done
          </button>
        </Hint>
      </div>
    </div>
  );
}
