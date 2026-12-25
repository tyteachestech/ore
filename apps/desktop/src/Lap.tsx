import { useEffect, useState } from "react";
import { Hint } from "./Hint";
import { DotNumber, DotRing, minutes } from "./Ring";
import { Gem } from "./Gem";
import { still } from "./SideCursor";
import { SkillIcon } from "./IconPicker";
import { type ReviewProgress, type Skill, type Today } from "./ore";

/** The end screen's minutes: where the day stood before this session, where it stands now, and the goal they
 *  are measured against (0 when today has none: an off day under Weekdays only). */
export type Lap = { from: number; to: number; goal: number };
export function lapPlan(before: ReviewProgress | null, today: Today): Lap {
  const goal = today.counts && today.goal_ms > 0 ? today.goal_minutes : 0;
  const side = (t: ReviewProgress | null) => t ? minutes(t.active_ms, goal ? today.goal_ms : 0) : 0;
  const from = side(before), to = Math.max(from, side(today));
  return { from, to, goal };
}

/** How many ring dots `bonus` minutes past a goal of `goal` minutes light, at the ring's own rate, lap after
 *  lap. Any bonus lights one, as any progress does. */
export function overDots(bonus: number, goal: number, n: number) {
  if (bonus <= 0 || goal <= 0) return 0;
  // As on the first lap, a lap's last dot waits for the whole lap.
  const laps = Math.floor(bonus / goal), rest = bonus - laps * goal;
  return laps * n + (rest > 0 ? Math.min(n - 1, Math.max(1, Math.round((rest / goal) * n))) : 0);
}

/** The minutes the count shows on its way up, one at a time; a long session skips some so it never takes long,
 *  but always stops on the goal and on twice the goal, where the ring's moments are. */
export function lapSteps({ from, to, goal }: Lap): number[] {
  const all = Array.from({ length: Math.max(0, to - from) + 1 }, (_, i) => from + i);
  const stride = Math.ceil(all.length / 22);
  return all.filter((m, i) => i % stride === 0 || m === to || (goal > 0 && (m === goal || m === 2 * goal)));
}

/** How many semitones up the tick for minute `min` plays (D336: a semitone higher each, up to an octave): by the
 *  steps the count has shown, not the minutes, since a long session skips some. */
export const lapTickUp = (plan: Lap, min: number) => Math.min(12, Math.max(0, lapSteps(plan).indexOf(min)));

/** Counts the minutes up once `go` is set: quick up to the goal, then one beat per minute past it, so each
 *  bonus minute lands on its own (the ring's dots and the number together). `hit` counts the
 *  goal lines crossed on the way, the goal and twice the goal: the ring's two moments. Under Reduce Motion
 *  the end state is there at once and nothing is a moment. */
export function useLap(plan: Lap, go: boolean): { min: number; hit: number } {
  const calm = still();
  const [at, setAt] = useState(calm ? { min: plan.to, hit: 0 } : { min: plan.from, hit: 0 });
  useEffect(() => {
    if (!go || calm) return;
    const list = lapSteps(plan), { goal } = plan;
    const below = list.filter((m) => !goal || m <= goal).length, past = list.length - below;
    let i = 0, id: ReturnType<typeof setTimeout>;
    const next = () => {
      i++;
      const m = list[i];
      if (m === undefined) return;
      setAt((x) => ({ min: m, hit: x.hit + (goal > 0 && (m === goal || m === 2 * goal) ? 1 : 0) }));
      id = setTimeout(next, goal > 0 && m >= goal ? Math.min(200, 1600 / Math.max(1, past)) : Math.min(100, 1000 / Math.max(1, below)));
    };
    id = setTimeout(next, 120);
    return () => clearTimeout(id);
  }, [go]);
  return at;
}

/** What stands in the end screen's ring: the day's minutes in the ring's own dots, over "min", and nothing
 *  else (Tyler, 2026-11-19: "the wording in the circle feels cramped"). Minutes past the goal are the ring's
 *  own dots with a white centre; the memories kept are under it, skill by skill (`SkillRows`). */
/** `under`: the day's review is under a minute, which reads "<1" as on Home, never 0: a quick review ended on
 *  "0 min", as if nothing had counted (real-use round 7). */
/** `today`: the session crossed midnight, so the minutes are the new day's and less than the session's: the unit
 *  says so (real-use round 8: "0 min" beside "1 memory kept"). */
export function LapCentre({ min, under = false, today = false }: { min: number; under?: boolean; today?: boolean }) {
  return (
    <div className="end-lap">
      <span className="end-lap-n" role="img" aria-label={under ? "Under a minute today" : `${min} ${min === 1 ? "minute" : "minutes"} today`}><DotNumber value={under ? "<1" : min} height={56} trim /></span>
      <span className="end-lap-min">{today ? "min today" : "min"}</span>
    </div>
  );
}

/** What the end screen's rows show and what flies to them, worked out once so the screen and the flight agree.
 *  A row is a skill the session fed; its line is the session's own stones for it, one per memory kept: the ones
 *  that became gems first, then the rest. A flier is one of those,
 *  leaving the ring for its place in the line. Skills that went up lead, then by gems, then by memories kept. */
export type EndRow = { skill: string; cut: number; kept: number; slots: ("cut" | "rough")[]; first: number; /** It has the big ring to itself for a turn. */ solo: boolean };
export function endPlan(cut: string[], kept: { skill: string; n: number }[], was: ReviewProgress["skills"], now: Today["skills"]): { rows: EndRow[]; fliers: { skill: string; kind: "cut" | "rough"; row: number }[] } {
  const of = (list: ReviewProgress["skills"], id: string) => list.find((k) => k.skill === id);
  const up = (id: string) => (of(now, id)?.level ?? 0) > (of(was, id)?.level ?? of(now, id)?.level ?? 0);
  // A memory filed under no skill has its line too, named as the review picker names it, with no level.
  const ids = [...new Set([...cut, ...kept.map((k) => k.skill)])];
  const rows = ids.map((id) => {
    const c = cut.filter((x) => x === id).length, n = Math.max(c, kept.find((k) => k.skill === id)?.n ?? 0);
    // A memory kept and not cut is a rough stone. Which of them stand one answer from a gem the session does not
    // say (the skill's own count is of all its memories), so none is drawn as if it did.
    const line = [...Array<"cut">(c).fill("cut"), ...Array<"rough">(n - c).fill("rough")];
    return { skill: id, cut: c, kept: n, slots: line.slice(0, LINE), first: 0, solo: false };
  }).sort((x, y) => Number(up(y.skill)) - Number(up(x.skill)) || y.cut - x.cut || y.kept - x.kept);
  // Every skill fed has its line (Tyler, 2026-11-23, of a "+3" that stood for the rest: "I don't get what the +3
  // does"). The big ring is given to two at most, so the wait does not grow with the skills.
  // The big ring is a level's: a skill that went up has it for a turn. A day with no new level gives it to the
  // one skill that won most, so every day has one turn and none is handed out unevenly.
  const risen = rows.filter((r) => r.cut > 0 && up(r.skill)).slice(0, SOLOS);
  (risen.length ? risen : rows.filter((r) => r.cut > 0).slice(0, 1)).forEach((r) => (r.solo = true));
  const fliers = rows.flatMap((r, row) => ((r.first = rows.slice(0, row).reduce((n, x) => n + x.slots.length, 0)), r.slots.map((kind) => ({ skill: r.skill, kind, row }))));
  return { rows, fliers };
}
/** The most stones a row's line holds. */
const LINE = 5;

/** How far a session's fliers have got, row by row of its plan: the gems that have landed on the skill's ring,
 *  the rough stones that have landed on its medal, and whether its medal is out. */
export type EndProg = { cut: number[]; stone: number[]; shown: boolean[]; done: boolean; /** The row whose medal is still on its way down from the big ring. */ landing?: number };
/** Where a skill's level stands with `here` of the session's gems landed (all of them once `done`): the level,
 *  whether that is a new one, the share of the way to the next, and the share one good answer away (`soon`). */
export function levelAt(r: EndRow, here: number, done: boolean, was: ReviewProgress["skills"], now: Today["skills"]) {
  const k = now.find((x) => x.skill === r.skill), b = was.find((x) => x.skill === r.skill) ?? k;
  if (!k || !b) return { lv: 0, up: false, share: 0, since: undefined, soon: 0 };
  // The level counts the most gems the skill has ever held, which a gem only adds to once the skill holds more
  // than that again: one won back below its best adds nothing, and the count never passes where the day ended.
  const count = done ? k.peak : Math.min(k.peak, Math.max(b.peak, b.solid + here));
  const lv = Math.floor(Math.sqrt(count / 5)), from = 5 * lv ** 2, next = 5 * (lv + 1) ** 2, up = lv > b.level;
  // A skill that went up filled the level it was on: its ring stays full.
  // Where the ring stood before the session, on the level it shows (the one it filled, if it went up).
  const base = up ? 5 * b.level ** 2 : from, top = up ? 5 * (b.level + 1) ** 2 : next;
  // The ring already shows the peak. Recoveries up to that peak add no dim dots.
  const beyondPeak = Math.max(0, k.solid + k.ready - k.peak);
  return { lv, up, share: up ? 1 : (count - from) / (next - from), since: count > b.peak ? Math.max(0, (b.peak - base) / (top - base)) : undefined, soon: up ? 0 : Math.min(beyondPeak, next - count) / (next - from) };
}

/** A skill's turn in the end screen's big ring (Tyler, 2026-11-23: "I don't want to read it. I want to feel it
 *  with an animation, like Duolingo does"; an independent critic the same day, of medals under the ring: "the
 *  climax is the smallest event on screen"). For the length of its turn the ring is the skill's: its dots are the
 *  way to the skill's next level in the skill's colour, its icon and level stand in the middle, and each gem the
 *  session cut for it leaves its place and lands on the rim as the next dots. A new level throws the dots
 *  outward and turns the number, and is held. Then it goes down to its medal (`leaving`). One thing at a time, in
 *  the centre, the level a ring round the thing itself: Duolingo's lesson end and level up, Mimo, Finch, Brilliant
 *  (Mobbin, 2026-11-23). */
export function SkillStage({ row, here, leaving, size, was, now, skills }: { row: EndRow; here: number; leaving: { dx: number; dy: number } | null; size: number; was: ReviewProgress["skills"]; now: Today["skills"]; skills: Skill[] }) {
  const s = skills.find((x) => x.id === row.skill), lv = levelAt(row, here, false, was, now);
  return (
    <div className="end-stage" data-color={s?.color} data-leaving={!!leaving || undefined} data-up={lv.up || undefined} style={leaving ? ({ "--dx": `${leaving.dx}px`, "--dy": `${leaving.dy}px` } as React.CSSProperties) : undefined} aria-hidden="true">
      <span className="end-stage-ring gem-ring" key={`in${here}`} data-beat={here || undefined} style={{ width: size, height: size }}><DotRing size={size} share={lv.share} since={lv.since} ghost={lv.soon} step /></span>
      {lv.up && <span className="end-stage-burst">{Array.from({ length: 24 }, (_, d) => <i key={d} style={{ "--a": `${d * 15}deg` } as React.CSSProperties} />)}</span>}
      <span className="end-stage-mid">
        <SkillIcon icon={s?.icon} color={s?.color} dot />
        {(lv.lv > 0 || lv.up) && <b key={`lv${lv.lv}`} data-flip={lv.up || undefined}>{lv.lv}</b>}
      </span>
    </div>
  );
}

/** Under the end screen's ring: a medal for each skill the session fed, and no sentence in it. A medal is the
 *  skill's icon inside the ring of its level, the level on its rim once it has one. A skill that won a gem comes
 *  down here from its turn in the big ring (`SkillStage`); the rest come in together, and the session's rough
 *  stones fly to their medals in one volley. The dim dots ahead are the memories one good answer from a gem.
 *  Every medal's place is held from the start, so none slides when another arrives.
 *  `was` and `now` are each skill's strength before and after. */
export function SkillRows({ plan, prog, was, now, skills, run }: { plan: ReturnType<typeof endPlan>; prog: EndProg; was: ReviewProgress["skills"]; now: Today["skills"]; skills: Skill[]; run: boolean }) {
  // More skills than the row shows at once roll through it like credits, one step at a time, and round again
  // (Tyler, 2026-11-23, of five small medals with their names cut short: "why would it not just loop in a credits
  // kind of way").
  // A short window has room for two lines over the results, not three.
  const seen = typeof window === "undefined" ? SEEN : Math.max(2, Math.min(5, Math.floor((window.innerHeight - 710) / MEDAL_SLOT)));
  const n = plan.rows.length, rolls = n > seen && !still();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!rolls || !prog.done) return;
    // The first ones, which had the big ring, stay a while longer before the roll begins.
    let id: ReturnType<typeof setInterval>;
    const first = setTimeout(() => (setStep((x) => x + 1), (id = setInterval(() => !document.hidden && setStep((x) => x + 1), ROLL_MS))), 1500);
    return () => (clearTimeout(first), clearInterval(id));
  }, [rolls, prog.done]);
  // Past the last one the row is back where it began: it jumps there unseen, the first ones standing in twice.
  useEffect(() => {
    if (step < n) return;
    const id = setTimeout(() => setStep(0), 650);
    return () => clearTimeout(id);
  }, [step, n]);
  if (!n) return null;
  // Until the session's stones have landed the row stays on its first three, which are the ones that had the
  // big ring: it never darts ahead and back.
  const off = rolls && prog.done ? step : 0;
  const name = (id: string) => skills.find((s) => s.id === id)?.name ?? "No skill";
  const said = (r: EndRow, lv: number) => [name(r.skill), `${r.kept} kept`, r.cut > 0 && `${r.cut} became ${r.cut === 1 ? "a gem" : "gems"}`, lv > 0 && `level ${lv}`].filter(Boolean).join(" · ");
  return (
    // Its room is held from the start, so the results under it never move when it comes in.
    <div className="end-skills" style={{ "--seen": Math.min(n, seen) } as React.CSSProperties} data-wait={!run || undefined} data-rolls={rolls || undefined}>
      <span className="sr-only">{plan.rows.map((r) => said(r, now.find((k) => k.skill === r.skill)?.level ?? 0)).join(". ")}</span>
      <div className="end-skills-track" data-jump={(rolls && prog.done && step === 0) || undefined} style={rolls ? { transform: `translateY(${-off * MEDAL_SLOT}px)` } : undefined}>
      {(rolls && prog.done ? [...plan.rows, ...plan.rows.slice(0, seen)] : plan.rows).map((r, j) => {
        const i = j % n, s = skills.find((x) => x.id === r.skill), lv = levelAt(r, prog.cut[i]!, prog.done, was, now);
        return (
          <Hint key={j} text={said(r, lv.lv)}>
            <div className="end-medal" data-skill={r.skill} data-color={s?.color} data-wait={!prog.shown[i] || undefined} data-up={lv.up || undefined}>
              <span className="end-medal-ring" data-row={j < n ? i : undefined} style={prog.landing === i ? { visibility: "hidden" } : undefined} aria-hidden="true">
                <span className="end-medal-core gem-ring" data-beat={prog.stone[i] || undefined} key={`in${prog.stone[i]}`}>
                  <DotRing size={MEDAL} share={lv.share} since={lv.since} ghost={lv.soon} step />
                  <SkillIcon icon={s?.icon} color={s?.color} dot />
                </span>
                {lv.lv > 0 && <b className="gem-ring-lv" data-flip={lv.up || undefined}>{lv.lv}</b>}
                {/* What flies, drawn once here so the flight can lift a copy of it. */}
                <span className="end-medal-fliers">{j < n && r.slots.map((kind, d) => <span key={d} data-slot={r.first + d}><Gem kind={kind} size={kind === "cut" ? 28 : 24} /></span>)}</span>
              </span>
              <span className="end-medal-name" data-long={name(r.skill).length > 38 || undefined}>{name(r.skill)}</span>
              {/* What today added, under what the skill now is (Tyler, 2026-11-23: "I just am not sure what I gained
                  today versus just the status of the skill before"): the session's own gems and stones, each
                  there once it has landed. */}
              <span className="end-medal-pips" aria-hidden="true">
                {r.slots.map((kind, d) => {
                  const cuts = r.slots.filter((x) => x === "cut").length, here = prog.done || (kind === "cut" ? d < prog.cut[i]! : d - cuts < prog.stone[i]!);
                  return <span key={d} data-pip={j < n ? `${i}-${d}` : undefined} data-wait={!here || undefined}><Gem kind={kind} size={kind === "cut" ? 20 : 17} /></span>;
                })}
              </span>
            </div>
          </Hint>
        );
      })}
      </div>
    </div>
  );
}
/** The skills that get the big ring to themselves. */
const SOLOS = 2;
/** The medals the row shows at once when it rolls, a medal's place in px, and how long it rests between steps. */
const SEEN = 3, MEDAL_SLOT = 60, ROLL_MS = 1700;
/** A medal's ring, in px. */
const MEDAL = 44;

/** White sparkles over the ring's bonus dots, for as long as the end screen is up: small crosses of dots that
 *  open and fade, only on the stretch past the goal, so they also say how far it went. A few past the goal,
 *  more and quicker past twice the goal. None under Reduce Motion. `n` is the ring's dots, `over` the bonus dots lit. */
export function Sparkles({ over, n }: { over: number; n: number }) {
  const twice = over > n, slots = twice ? 6 : 3, every = twice ? 240 : 650;
  const [marks, setMarks] = useState<{ id: number; x: number; y: number }[]>([]);
  const on = over > 0 && !still();
  useEffect(() => {
    if (!on) return setMarks([]);
    let id = 0;
    const span = Math.min(n, twice ? over - n : over);
    const t = setInterval(() => {
      if (document.hidden) return;
      const a = ((Math.random() * Math.max(1, span - 1)) / n) * 2 * Math.PI - Math.PI / 2, r = 43 + (Math.random() - 0.5) * 11;
      setMarks((m) => [...m.slice(-(slots - 1)), { id: ++id, x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) }]);
    }, every);
    return () => clearInterval(t);
  }, [on, over, n]);
  return (
    <>
      {marks.map((m) => (
        <span key={m.id} className="ring-sparkle" data-twice={twice || undefined} style={{ left: `${m.x}%`, top: `${m.y}%` }} aria-hidden="true"><i /><i /><i /><i /><i /></span>
      ))}
    </>
  );
}
