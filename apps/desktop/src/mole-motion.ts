import { REST, type Pose } from "./mole-shape";

/** The springs from Ore-Mole.gif. Eyes lead, helmet follows. Beats change destinations, never velocities. */
const SPRINGS: Record<keyof Pose, [number, number]> = {
  look: [126, 19], up: [110, 18], turn: [70, 13], open: [900, 52], wink: [720, 45],
  smile: [340, 31], nod: [210, 15], tip: [174, 17], glow: [100, 17], beat: [210, 18], puff: [250, 16], sink: [130, 18],
};
const KEYS = Object.keys(SPRINGS) as (keyof Pose)[];
const zeros = () => Object.fromEntries(KEYS.map((k) => [k, 0])) as Pose;
type Target = Partial<Omit<Pose, "turn">>;
type Move = {
  to?: Target;
  at?: [ms: number, pose: Target][];
  /** Thinking and looking down hold their final pose until the caller has something new. */
  end?: number;
  still: Target;
};

export type Mood = "idle" | "peek" | "thinking" | "happy" | "surprised" | "cheer" | "nod" | "shake" | "wink" | "laugh" | "proud" | "curious" | "sad" | "sleepy" | "set" | "shy" | "wave" | "huff" | "lookdown" | "anxious" | "ecstatic" | "hello" | "tip" | "flash" | "peekaboo" | "chuckle" | "dance";
const PLEASED = { look: 0.03, up: 0.1, smile: 1, nod: 0.19, puff: 0.52 };
const TIP = { look: 0.05, nod: 0.79, tip: 0.96, puff: 0.48, wink: 1 };
const WONDER = { look: -0.7, up: 0.84, glow: 1, beat: 0.45 };
const TAP = { beat: 0.85, puff: 0.1955 }, RELEASE = { beat: 0, puff: 0 };

export const MOVES: Record<Exclude<Mood, "idle">, Move> = {
  // A single entrance, then the glance and blink from the start of the film.
  peek: { at: [[460, { look: -0.85, up: 0.36 }], [960, { open: 0 }], [1040, { look: -0.35, up: -0.57 }], [1059, { open: 1 }]], end: 1540, still: {} },
  // Look up both ways, then watch the writing. Only new words wake the lamp after that.
  thinking: { to: { look: -0.74, up: 0.8, glow: 1 }, still: WONDER,
    at: [[370, TAP], [500, RELEASE], [950, { look: 0.68 }], [1290, TAP], [1410, RELEASE], [1630, { open: 0 }], [1720, { open: 1 }], [1760, { look: 0.22, up: -0.53, nod: 0.35 }]] },
  happy: { to: { look: 0.05, up: 0.1, nod: 0.63, puff: 0.28 }, still: PLEASED, end: 1180,
    at: [[80, { smile: 1, puff: 0.9 }], [95, { nod: -0.46 }], [120, { tip: 0.34 }], [290, { nod: 0.5 }], [315, { tip: 0 }], [440, { puff: 0.28 }], [455, { nod: 0 }], [860, { smile: 0 }], [890, REST]] },
  tip: { to: { look: 0.03, up: 0.1, nod: 0.3 }, still: TIP, end: 1180,
    at: [[105, { tip: 0.98 }], [120, { nod: 0.78 }], [175, { puff: 0.5 }], [230, { wink: 1 }], [557, { wink: 0 }], [585, { puff: 0 }], [655, { tip: 0 }], [685, { nod: 0 }], [805, REST]] },

  // Review and the end screen. A miss gets a gentle nod. Save the double bounce for a new level.
  nod: { to: { look: 0, up: -0.52, nod: 0.95 }, end: 830, still: { look: 0, up: -0.5, nod: 0.75 },
    at: [[190, { nod: -0.12, up: 0.2 }], [400, { nod: 0.72, up: -0.45 }], [590, { nod: 0, up: 0.1 }]] },
  surprised: { to: { look: 0, open: 0.12, nod: 0.53 }, end: 1050, still: { look: 0, up: 0.86, nod: -0.56, tip: 0.35 },
    at: [[100, { open: 1, up: 0.86, nod: -0.58, puff: 0.72, tip: 0.45 }], [330, { tip: 0.1, puff: 0.22, nod: 0 }]] },
  proud: { to: { look: -0.42, up: 0.86, nod: -0.55, puff: 0.9 }, end: 1250, still: { ...PLEASED, look: -0.4, up: 0.75, nod: -0.45 },
    at: [[230, { smile: 1 }], [880, { smile: 0, puff: 0.3 }]] },
  cheer: { to: { ...PLEASED, nod: 0.76 }, end: 1650, still: { ...PLEASED, tip: 0.5, puff: 1 },
    at: [[120, { nod: -0.52, tip: 0.55, puff: 1 }], [370, { nod: 0.86, tip: 0 }], [590, { nod: -0.62, tip: 0.7 }], [830, { nod: 0.2, tip: 0 }], [1170, PLEASED]] },
  curious: { to: { look: -0.95, up: 0.8, tip: 0.32 }, end: 1300, still: { look: -0.94, up: 0.69, tip: 0.32 },
    at: [[550, { open: 0 }], [650, { open: 1, look: -0.32, tip: 0.55 }]] },
  laugh: { to: PLEASED, end: 1930, still: { ...PLEASED, nod: -0.53, tip: 0.27, puff: 1 },
    at: [120, 680, 1240].flatMap((t): [number, Target][] => [
      [t, { nod: -0.55, puff: 1, tip: 0.3 }], [t + 240, { nod: 0.7, puff: 0.22, tip: 0 }]]) },
  wave: { to: { look: -0.22, tip: 0.65, nod: 0.35 }, end: 1170, still: { look: -0.2, tip: 0.6, nod: 0.38 },
    at: [[260, { tip: 0, look: 0.37 }], [500, { tip: 0.57, look: -0.23 }], [750, { tip: 0, look: 0.2 }]] },

  // The rest of his vocabulary, with the brim, lids and whiskers doing the acting (D253).
  shake: { to: { open: 0, look: -0.72 }, end: 940, still: { open: 0, look: -0.55 },
    at: [[180, { look: 0.8 }], [380, { look: -0.75 }], [580, { look: 0 }], [770, { open: 1 }]] },
  sad: { to: { look: -0.3, up: -0.99, nod: 0.7, open: 0.65 }, end: 1830, still: { look: -0.3, up: -0.95, nod: 0.7, open: 0.65 },
    at: [[860, { open: 0 }], [1020, { open: 0.72 }]] },
  sleepy: { to: { open: 0.48, nod: 0.38 }, end: 2370, still: { look: 0.1, open: 0.22, nod: 1, up: -0.5 },
    at: [[480, { open: 0.02, nod: 1, up: -0.85 }], [1720, { open: 1, nod: -0.53, up: 0.78, tip: 0.35 }], [1910, { tip: 0 }]] },
  set: { to: { look: 0, open: 0.74, puff: 0.35 }, end: 1200, still: { look: 0, open: 0.74, puff: 0.35 },
    at: [[300, { nod: 0.9, up: -0.64 }], [520, { nod: -0.08, up: 0.35 }]] },
  huff: { to: { look: -0.65, nod: 0.3, open: 0.55 }, end: 1300, still: { look: -0.65, nod: 0.3, open: 0.55, puff: 1 },
    at: [[160, { puff: 1, nod: -0.28 }], [380, { puff: 0, nod: 0.42 }], [670, { puff: 1, nod: -0.35 }], [930, { puff: 0 }]] },
  lookdown: { to: { up: -1, nod: 0.5 }, still: { up: -1, nod: 0.5 } },
  anxious: { to: { look: -0.94, up: -0.3, nod: 0.51 }, end: 1850, still: { look: -0.94, up: -0.3, nod: 0.51 },
    at: [[310, { look: 0.8 }], [600, { open: 0 }], [710, { open: 1, look: -0.87 }], [980, { look: 0.81 }], [1270, { look: 0, nod: 0.3 }]] },
  ecstatic: { to: { ...PLEASED, nod: 0.9 }, end: 1850, still: { ...PLEASED, look: 0.7, tip: 0.23, puff: 1 },
    at: [[125, { nod: -0.55, look: -0.62, tip: 0.45 }], [440, { nod: 0.86, tip: 0 }], [710, { nod: -0.59, look: 0.72, tip: 0.56 }], [1040, PLEASED], [1080, { tip: 0 }]] },

  // Mouse greetings (D320). The two quick flashes are blinks now. Amber always means work.
  wink: { to: { look: 0.35, puff: 0.78 }, end: 860, still: { look: 0.35, wink: 1, puff: 0.78 },
    at: [[110, { wink: 1 }], [480, { wink: 0, puff: 0.2 }]] },
  shy: { to: { sink: 0.3, up: 0.75, look: -0.69 }, end: 1340, still: { sink: 0.26, up: 0.75, look: -0.69 },
    at: [[580, { look: 0.58 }], [910, { sink: 0, smile: 0.8 }]] },
  hello: { to: { ...PLEASED, look: -0.45, tip: 0.45 }, end: 1070, still: { ...PLEASED, look: -0.45, tip: 0.45 },
    at: [[310, { tip: 0, look: 0.4 }], [570, { tip: 0.3, look: -0.28 }], [780, { tip: 0 }]] },
  flash: { to: { look: 0, open: 0 }, end: 920, still: { look: 0, nod: 0.3, wink: 1 },
    at: [[110, { open: 1, puff: 0.35 }], [360, { wink: 1, nod: 0.3, puff: 0.82 }], [630, { wink: 0, nod: 0 }]] },
  peekaboo: { to: { sink: 0.69 }, end: 1350, still: { ...PLEASED, sink: 0.38 },
    at: [[450, { ...PLEASED, sink: 0, tip: 0.28 }], [760, { tip: 0 }]] },
  chuckle: { to: PLEASED, end: 1270, still: { ...PLEASED, nod: 0.77, puff: 1 },
    at: [90, 410, 730].flatMap((t): [number, Target][] => [[t, { nod: -0.22, puff: 1 }], [t + 140, { nod: 0.67, puff: 0.08 }]]) },
  dance: { to: PLEASED, end: 1530, still: { ...PLEASED, look: 0.92, up: 0.72, nod: 0.67 },
    at: [0, 230, 460, 690, 920, 1150].map((t, i) => [t, { look: i % 2 ? 0.94 : -0.94, nod: i % 2 ? 0.65 : -0.32, tip: i % 2 ? 0 : 0.28 }]) },
};

export const HOVER = ["hello", "tip", "wink", "flash", "peekaboo", "chuckle", "dance", "happy", "proud", "shy", "curious", "nod"] as const satisfies readonly Mood[];
export function hoverMove(last: Mood | null, r: number) {
  const choices = HOVER.filter((m) => m !== last);
  return choices[Math.min(choices.length - 1, Math.floor(r * choices.length))]!;
}

export function puppet() {
  return { v: { ...REST }, vel: zeros(), to: { ...REST }, mood: "idle" as Mood, steps: 0, carry: 0, next: 0 };
}
type Puppet = ReturnType<typeof puppet>;

/** A cue can interrupt any pose. Only first entrance starts at a prescribed position. */
export function start(s: Puppet, mood: Mood, still = false) {
  s.mood = mood;
  s.steps = s.carry = s.next = 0;
  const move = mood === "idle" ? null : MOVES[mood];
  s.to = { ...REST, ...(still ? move?.still : move?.to) };
  if (still) {
    s.next = move?.at?.length ?? 0; // A pulse can brighten a held lamp without replaying its opening glance.
    s.to.turn = s.to.look;
    s.v = { ...s.to };
    s.vel = zeros();
  } else if (mood === "peek") s.v.sink = 1;
}

/** Fixed 120 Hz steps keep the blink stable on both 60 Hz and ProMotion displays.
 * Return false once settled, even for a held pose. The next event will wake the springs. */
export function advance(s: Puppet, ms: number, signal = 0) {
  s.carry += ms * 0.12;
  while (s.carry >= 1 - 1e-8) {
    s.carry--;
    const t = ++s.steps * 1000 / 120;
    const move = s.mood === "idle" ? null : MOVES[s.mood];
    const beats = move?.at;
    while (beats && s.next < beats.length && t >= beats[s.next]![0]) Object.assign(s.to, beats[s.next++]![1]);
    if (move?.end && t >= move.end) {
      s.mood = "idle";
      s.to = { ...REST };
    }
    if (s.mood === "thinking") s.to.glow = 1 + 0.22 * Math.min(1, Math.max(0, signal));
    s.to.turn = s.to.look;
    let settled = true;
    for (const k of KEYS) {
      const [spring, damping] = SPRINGS[k], diff = s.to[k] - s.v[k];
      s.vel[k] += (spring * diff - damping * s.vel[k]) / 120;
      s.v[k] += s.vel[k] / 120;
      if (Math.abs(diff) > 0.001 || Math.abs(s.vel[k]) > 0.001) settled = false;
    }
    if (settled && (s.mood === "idle" || (!move?.end && s.next >= (beats?.length ?? 0)))) {
      s.v = { ...s.to };
      s.vel = zeros();
      s.carry = 0;
      return false;
    }
  }
  return true;
}
