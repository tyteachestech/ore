import type { Mood } from "./Mole";
import { VOICE, type MoleLine } from "./sfx";
import { depthParts, depthText, longGapText, rescuedWorthSaying, type ReviewProgress, type SessionEnd, type Today } from "./ore";

/** One of the end screen's results (D252): a number, what it counts, and for a rare one what kind. */
export type Tile = { key: "kept" | "depth"; value: string; label: string; hint?: string };

/** A line of the mole's. `rare`: a thing most sessions don't have, which leads and wears its own mark (D247).
 *  `question`: the exercise a long gap is about, shown under his words (D-new-true-endings). */
export type Said = { text: string; hint?: string; question?: string; verdict?: true; rare?: { kind: "level"; skill: string } | { kind: "then" } | { kind: "long" } | { kind: "rescued" } };

/** The skills that reached a new level in this session. Only skills it moved: a level synced in from another
 *  device while it ran isn't this session's. A level counts an exercise in every skill it is filed under, so
 *  the receipt's `other_skills` count as moved beside each exercise's first. */
export function levelUps(s: SessionEnd, t: Today, b: ReviewProgress | null): Today["skills"] {
  const moved = new Set([...(s.cut ?? []), ...(s.polished ?? []), ...(s.kept_skills ?? []).map((k) => k.skill), ...(s.other_skills ?? [])]);
  return t.skills.filter((k) => moved.has(k.skill) && k.level > (b?.skills.find((x) => x.skill === k.skill)?.level ?? k.level));
}

/** How many lines a session's end may say (Tyler: "keep it to 2, maybe 3 max"). */
const SAID_MAX = 3;

/** He missed more than he kept, each exercise by its first answer. */
const hardDay = (s: SessionEnd) => (s.missed_count ?? 0) > s.kept;

export const recallLine = (ts: string) => `${weeksAgo(ts)} later, you remembered it.`;

/** What the mole says at a session's end (D243), three lines at most (D247). The full end screen has him say
 *  only the first, and never a number that stands in the row under the ring (`row`); the quick quiz lists them all. The rare things
 *  lead, rarest first: a skill's new level, a long gap he recalled across, memories pulled back in time. Days
 *  of memory always has its place. What room is left goes to the everyday lines, in an order `roll` (0 to 1,
 *  one per end screen) shuffles: which true line shows varies, never whether something was won (D62). With
 *  nothing rare the verdict opens, and a session of misses always opens with why it was worth it (D62).
 *  His voice is an old miner's: short, dry, fond of a pun, and only ever what the numbers say, never about the person. */
export function endSays(o: { session: SessionEnd; today: Today; closed: boolean; short: boolean; ups: { skill?: string; name: string; level: number }[]; minutesLeft: string | null; roll?: number; plain?: boolean; napped?: boolean; row?: boolean }): Said[] {
  const s = o.session, roll = o.roll ?? 0;
  const hard = !!o.row && hardDay(s);
  const turn = o.row ? (roll * 2) % 1 : 0; // the quick quiz has no mole, so it keeps the plain wording
  // His verdict is a corny mining pun (Tyler, 2026-11-13), one of a few per case so it isn't the same every day.
  // `plain`: the quick quiz has no mole, so its one verdict (a session of misses) stays in plain words.
  const verdict: Said = { verdict: true, text: o.plain && s.kept === 0 ? "Every miss comes back sooner. That’s how they stick." : pick(s.kept === 0 || hard ? PUNS.missed : o.closed ? (o.napped ? PUNS.nappedClosed : PUNS.closed) : o.short ? PUNS.short : o.napped ? PUNS.napped : PUNS.plain, roll) };
  const rare: Said[] = [
    ...o.ups.map((k): Said => ({ text: `${k.name} hit level ${k.level}.`, rare: { kind: "level", skill: k.skill ?? "" } })),
    // Then and now (D248): name the milestone even if the answers stay closed.
    ...(s.then_now ? [{ text: recallLine(s.then_now.then_ts), rare: { kind: "then" } } satisfies Said] : []),
    ...(longGapText(s) ? [{ text: pick(LONG, turn)(s.longest_days!), ...(s.longest_question ? { question: s.longest_question } : {}), rare: { kind: "long" } } satisfies Said] : []),
    ...(rescuedWorthSaying(s) ? [{ text: pick(RESCUED, turn)(s.rescued), rare: { kind: "rescued" } } satisfies Said] : []),
  ];
  const extra = s.depth_extra_days ?? 0;
  const depth: Said[] = (s.depth_days ?? 0) > 0
    ? [{ text: `+${depthText(s.depth_days!)} of memory${extraText(s.depth_days!, extra)}. You dug that.`, hint: `How much longer the exercises you passed today will now last, added up (at most 30 days each)${extraText(s.depth_days!, extra) ? "; extra is what came after today’s goal" : ""}` }]
    : [];
  // `row` (the full end screen, F138): its numbers stand in the row under the ring, so he never says one of them
  // again. He keeps a rare thing the row had no room for, and then and now, which is never a number there.
  if (o.row) {
    // On the day the goal is met too: "Goal met" stands beside the ring, so he says what it can't (D-new-true-endings).
    // A new level and then and now lead; after them a hard day says so and why it was worth it. Else a long gap or
    // memories pulled back, and with both true the roll picks which: a grown library has both nearly every day.
    const lead = rare.filter((l) => l.rare!.kind === "level" || l.rare!.kind === "then");
    const recalled = hard ? [] : rare.filter((l) => !lead.includes(l));
    if (roll >= 0.5) recalled.reverse();
    rare.splice(0, rare.length, ...lead, ...recalled);
    depth.length = 0;
  }
  const common: Said[] = o.minutesLeft ? [{ text: `${o.minutesLeft} min to today’s goal. Your call.` }] : [];
  // The verdict opens unless something rare does; then it is one more everyday line.
  const opens = rare.length && s.kept > 0 ? [] : [verdict];
  const rest = shuffled(opens.length ? common : [verdict, ...common], roll);
  const lead = [...opens, ...rare].slice(0, SAID_MAX - depth.length);
  return [...lead, ...depth, ...rest].slice(0, SAID_MAX);
}

/** The mole's pose once he is up (D258), for the line he is about to say, sized to how rare it is: the hop is a
 *  new level's alone; a session of misses gets a steady look, never a sad one (D62). `napped`: off the cart he is
 *  already startled, so a long gap gets his nod, or his happy pose when the goal was met. `still` (Reduce Motion):
 *  he holds one pose for as long as the screen is up, so it is a resting one, never a start, a question or a frown. */
export function endMood(first: Said | undefined, o: { session: SessionEnd; closed: boolean; napped?: boolean; still?: boolean }): Mood {
  const hard = o.session.kept === 0 || (!!first?.verdict && hardDay(o.session));
  if (o.still) return hard ? "idle" : "happy";
  const rare = first?.rare?.kind;
  if (rare) return rare === "level" ? "cheer" : rare === "then" ? "curious" : rare === "long" ? (!o.napped ? "surprised" : o.closed ? "happy" : "nod") : "proud";
  if (hard) return "nod";
  return o.session.cut?.length || o.closed ? "happy" : "nod";
}

/** What the mole says aloud as he takes that pose (D330), or null: most sessions end without a word from
 *  him, so the ones that have one stand out. He speaks for a skill's new level, a rare recall (then and now, a long
 *  gap, memories pulled back in time) and the session that met the day's goal, so at most once a day for the goal.
 *  An ordinary session and a session of misses are silent, as his nod is. */
export function endVoice(first: Said | undefined, o: { session: SessionEnd; closed: boolean; napped?: boolean }): MoleLine | null {
  const mood = endMood(first, o);
  if (mood === "happy") return o.closed ? "happy" : null;
  return (VOICE as readonly string[]).includes(mood) ? (mood as MoleLine) : null;
}

/** The end screen's row of results (D252), two at most: the days of memory the session added, then the gems
 *  it cut. The memories kept stand above the row, skill by skill (`SkillRows`), and a skill's level on its
 *  row there. A long gap and memories pulled back in time need a sentence to mean anything, so they are the
 *  mole's to say (Tyler, 2026-11-19: "as a user idk what 'day gap recalled' means"). A session of misses has none (D62). */
export function endTiles(o: { session: SessionEnd }): Tile[] {
  const s = o.session;
  if (s.kept === 0) return [];
  const days = s.depth_days ?? 0, extra = s.depth_extra_days ?? 0;
  const { n, unit } = depthParts(days);
  return [
    { key: "kept", value: String(s.kept), label: s.kept === 1 ? "memory kept" : "memories kept", hint: "Exercises you remembered this session" },
    ...(days > 0 ? [{ key: "depth", value: `+${n}`, label: `${unit} of memory`, hint: `How much longer the exercises you passed today will now last, added up (at most 30 days each)${extra > 0 && extra < days ? `; ${depthText(extra)} of it came after today’s goal` : ""}` } satisfies Tile] : []),
  ];
}

/** The mole's verdicts. A session of misses still says why it was worth it (D62); none is about the person. */
export const PUNS = {
  plain: ["Gneiss work.", "You rock.", "Ore-some.", "Can you dig it? You can.", "Don’t take that for granite."],
  closed: ["Goal met. You rock.", "Goal met. Quarry on tomorrow.", "Goal met. Mine blown."],
  short: ["Seam’s empty. Today counts.", "Vein’s run dry. Today counts."],
  // He fell out of the cart asleep (D255) and covers for it.
  napped: ["Wasn’t asleep. Supervising.", "Resting my eyes. Both of them.", "You dig, I nap. Good system.", "I’m awake. Schist."],
  nappedClosed: ["Goal met. I supervised.", "Goal met. Slept right through it.", "Goal met. Wake me tomorrow."],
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

/** `xs` in an order picked by `roll` (0 to 1): the same roll, the same order. */
function shuffled<T>(xs: T[], roll: number): T[] {
  const left = [...xs], out: T[] = [];
  for (let r = roll; left.length; r = (r * 7919) % 1) out.push(...left.splice(Math.min(left.length - 1, Math.floor(r * left.length)), 1));
  return out;
}

/** ", 12 of them extra": the part of the days that came after the goal, in the total's own unit when that is days. */
const extraText = (total: number, extra: number) => (extra <= 0 || extra >= total ? "" : total < 60 ? `, ${extra} of them extra` : `, ${depthText(extra)} of it extra`);

/** "4 weeks", "3 months": how long ago `ts` was, in the unit a person would say. */
export const weeksAgo = (ts: string, now = Date.now()) => {
  const days = Math.max(0, Math.round((now - Date.parse(ts)) / 864e5));
  return days < 60 ? `${Math.max(1, Math.round(days / 7))} ${Math.round(days / 7) <= 1 ? "week" : "weeks"}` : `${Math.round(days / 30.44)} months`;
};
