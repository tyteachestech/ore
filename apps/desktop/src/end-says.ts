import type { Mood } from "./Mole";
import { VOICE, type MoleLine } from "./sfx";
import { longGapText, rescuedWorthSaying, type ReviewProgress, type SessionEnd, type Today } from "./ore";

/** A line of the mole's. `rare`: a thing most sessions don't have, which leads and wears its own mark (D247).
 *  `question`: the exercise a long gap is about, shown under his words (D462). */
export type Said = { text: string; hint?: string; question?: string; verdict?: true; rare?: { kind: "level"; skill: string } | { kind: "then" } | { kind: "long" } | { kind: "rescued" } };

/** The skills that reached a new level in this session. Only skills it moved: a level synced in from another
 *  device while it ran isn't this session's. A level counts an exercise in every skill it is filed under, so
 *  the receipt's `other_skills` count as moved beside each exercise's first. */
export function levelUps(s: SessionEnd, t: Today, b: ReviewProgress | null): Today["skills"] {
  const moved = new Set([...(s.cut ?? []), ...(s.polished ?? []), ...(s.kept_skills ?? []).map((k) => k.skill), ...(s.other_skills ?? [])]);
  return t.skills.filter((k) => moved.has(k.skill) && k.level > (b?.skills.find((x) => x.skill === k.skill)?.level ?? k.level));
}

/** He missed more than he kept, each exercise by its first answer. */
const hardDay = (s: SessionEnd) => (s.missed_count ?? 0) > s.kept;

export const recallLine = (ts: string) => `${weeksAgo(ts)} later, you remembered it.`;

/** The one line a session ends on (D243, D252), or none: the mole's, or the quick quiz's own. The rare things lead,
 *  rarest first: a skill's new level, then and now, and after them a long gap he recalled across or memories pulled back
 *  in time, `roll` (0 to 1, one per end screen) picking which when both are true (a grown library has both nearly every
 *  day). A hard day says so and why it was worth it, over the last two (D62). With nothing rare he gives his verdict: an old
 *  miner's, short, dry, fond of a pun, only ever what the numbers say, never about the person and never a number the
 *  screen shows. `plain`: the quick quiz has no mole, so its lines keep to plain words and an ordinary one says nothing. */
export function endSays(o: { session: SessionEnd; closed: boolean; short: boolean; ups: { skill?: string; name: string }[]; roll?: number; plain?: boolean }): Said | null {
  const s = o.session, roll = o.roll ?? 0, hard = hardDay(s);
  const turn = o.plain ? 0 : (roll * 2) % 1;
  if (s.kept > 0) {
    const up = o.ups[0];
    if (up) return { text: `${up.name} went up a level.`, rare: { kind: "level", skill: up.skill ?? "" } };
    // Then and now (D248): name the milestone even if the answers stay closed.
    if (s.then_now) return { text: recallLine(s.then_now.then_ts), rare: { kind: "then" } };
    const recalled: Said[] = hard ? [] : [
      ...(longGapText(s) ? [{ text: pick(LONG, turn)(s.longest_days!), ...(s.longest_question ? { question: s.longest_question } : {}), rare: { kind: "long" } } satisfies Said] : []),
      ...(rescuedWorthSaying(s) ? [{ text: pick(RESCUED, turn)(s.rescued), rare: { kind: "rescued" } } satisfies Said] : []),
    ];
    if (recalled.length) return recalled[roll >= 0.5 ? recalled.length - 1 : 0]!;
    if (o.plain) return null;
  }
  // His verdict is a corny mining pun (Tyler, 2026-11-13), one of a few per case so it isn't the same every day.
  return { verdict: true, text: o.plain ? "Every miss comes back sooner. That’s how they stick." : pick(s.kept === 0 || hard ? PUNS.missed : o.closed ? PUNS.closed : o.short ? PUNS.short : PUNS.plain, roll) };
}

/** The mole's pose once he is up (D258), for the line he is about to say, sized to how rare it is: the hop is a
 *  new level's alone; a session of misses gets a steady look, never a sad one (D62). `still` (Reduce Motion):
 *  he holds one pose for as long as the screen is up, so it is a resting one, never a start, a question or a frown. */
export function endMood(first: Said | null, o: { session: SessionEnd; closed: boolean; still?: boolean }): Mood {
  const hard = o.session.kept === 0 || (!!first?.verdict && hardDay(o.session));
  if (o.still) return hard ? "idle" : "happy";
  const rare = first?.rare?.kind;
  if (rare) return rare === "level" ? "cheer" : rare === "then" ? "curious" : rare === "long" ? "surprised" : "proud";
  if (hard) return "nod";
  return o.session.cut?.length || o.closed ? "happy" : "nod";
}

/** What the mole says aloud as he takes that pose (D330), or null: most sessions end without a word from
 *  him, so the ones that have one stand out. He speaks for a skill's new level, a rare recall (then and now, a long
 *  gap, memories pulled back in time) and the session that met the day's goal, so at most once a day for the goal.
 *  An ordinary session and a session of misses are silent, as his nod is. */
export function endVoice(first: Said | null, o: { session: SessionEnd; closed: boolean }): MoleLine | null {
  const mood = endMood(first, o);
  if (mood === "happy") return o.closed ? "happy" : null;
  return (VOICE as readonly string[]).includes(mood) ? (mood as MoleLine) : null;
}

/** The mole's verdicts. A session of misses still says why it was worth it (D62); none is about the person. */
export const PUNS = {
  plain: ["Gneiss work.", "You rock.", "Ore-some.", "Can you dig it? You can.", "Don’t take that for granite."],
  closed: ["Goal met. You rock.", "Goal met. Quarry on tomorrow.", "Goal met. Mine blown."],
  short: ["Seam’s empty. Today counts.", "Vein’s run dry. Today counts."],
  missed: ["Schist happens. Every miss comes back sooner.", "Rocky one. Every miss comes back sooner."],
} as const;
/** What he says of a long gap and of memories pulled back, one of a few ways each, so the same true thing on two days
 *  running isn't the same sentence. */
const LONG = [(n: number) => `${n} days gone and you still had it.`, (n: number) => `${n} days buried and still solid.`, (n: number) => `${n} days down there. Not a scratch.`];
const RESCUED = [
  (n: number) => `${n} pulled back just before you’d have lost ${n === 1 ? "it" : "them"}.`,
  (n: number) => `Dug ${n} out just before ${n === 1 ? "it was" : "they were"} gone.`,
];
const pick = <T>(xs: readonly T[], roll: number): T => xs[Math.min(xs.length - 1, Math.floor(roll * xs.length))]!;

/** "4 weeks", "3 months": how long ago `ts` was, in the unit a person would say. */
export const weeksAgo = (ts: string, now = Date.now()) => {
  const days = Math.max(0, Math.round((now - Date.parse(ts)) / 864e5));
  return days < 60 ? `${Math.max(1, Math.round(days / 7))} ${Math.round(days / 7) <= 1 ? "week" : "weeks"}` : `${Math.round(days / 30.44)} months`;
};
