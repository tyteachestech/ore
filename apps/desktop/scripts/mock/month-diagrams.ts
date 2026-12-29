// The Teaching note's three diagrams in the month library (seed-month.ts): the size and density a real one
// reaches after a month, so a screen that shows a note is judged on a hard drawing, not on three boxes.
import { FILLS, STROKES, DEFAULT_STYLE, linear, route, setLabel, shape, text, toScene, byId, type El, type Scene, type Shape, type Style } from "../../src/draw/model.ts";

const [INK, RED, GREEN, BLUE, ORANGE] = STROKES as [string, string, string, string, string];
const [, PINK, MINT, SKY, SAND] = FILLS as [string, string, string, string, string];
type Look = Partial<Style> & { type?: Shape; top?: boolean };
type Side = "l" | "r" | "t" | "b";
const PORT: Record<Side, [number, number]> = { l: [0, 0.5], r: [1, 0.5], t: [0.5, 0], b: [0.5, 1] };

function drawing() {
  let els: El[] = [];
  const at = new Map<string, string>();
  const get = (k: string) => els.find((e) => e.id === at.get(k))!;
  const style = (o: Look): Style => ({ ...DEFAULT_STYLE, roundness: { type: 3 }, fontSize: 18, ...o });
  return {
    box(k: string, [x, y, w, h]: [number, number, number, number], label: string, o: Look = {}) {
      const s = style(o), e = shape(o.type ?? "rectangle", { x, y, w, h }, s);
      at.set(k, e.id);
      els = [...els, e];
      if (label) els = setLabel(els, e.id, label, { ...s, strokeColor: INK });
      els = els.map((t) => (t.containerId === e.id ? { ...t, strokeColor: INK, ...(o.top ? { verticalAlign: "top" as const, textAlign: "left" as const } : {}) } : t));
    },
    arrow(a: string, b: string, from: Side, to: Side, label = "", o: Look = {}) {
      const s = style({ ...o, fontSize: 16 }), A = get(a), B = get(b);
      const p = (e: El, f: [number, number]): [number, number] => [e.x + e.width * f[0], e.y + e.height * f[1]];
      const e = route({ ...linear("arrow", [p(A, PORT[from]), p(B, PORT[to])], { ...s, roundness: null }),
        startBinding: { elementId: A.id, focus: 0, gap: 6, fixedPoint: PORT[from] }, endBinding: { elementId: B.id, focus: 0, gap: 6, fixedPoint: PORT[to] } }, byId(els));
      els = [...els, e];
      if (label) els = setLabel(els, e.id, label, s);
    },
    words(x: number, y: number, value: string, o: Look = {}) { els = [...els, text([x, y], value, style({ textAlign: "left", ...o }))]; },
    line(pts: [number, number][], o: Look = {}) { els = [...els, linear("line", pts, style({ ...o, roundness: null }))]; },
    scene: (): Scene => toScene(els, null),
  };
}

/** Where an explanation goes, what blocks it, and which of his moves works on which step. */
export function howItGetsIn(): string {
  const d = drawing(), move: Look = { backgroundColor: MINT, strokeColor: GREEN }, dash: Look = { strokeStyle: "dashed", strokeColor: GREEN };
  d.box("working", [340, 150, 400, 330], "Working memory: about four slots", { top: true, fontSize: 20 });
  d.box("long", [900, 150, 320, 330], "Long-term memory", { top: true, fontSize: 20 });
  d.box("say", [0, 190, 200, 70], "What I say");
  d.box("show", [0, 360, 200, 70], "What I show");
  d.box("s1", [365, 210, 165, 74], "The new idea", { backgroundColor: SKY, strokeColor: BLUE });
  d.box("s2", [550, 210, 165, 74], "The step we are on", { backgroundColor: SKY, strokeColor: BLUE });
  d.box("s3", [365, 304, 165, 74], "A word they don't know", { backgroundColor: PINK, strokeColor: RED });
  d.box("s4", [550, 304, 165, 74], "One slot free", { strokeStyle: "dashed" });
  d.words(365, 404, "Full slots: the next thing I say\npushes something out.", { fontSize: 16 });
  d.box("known", [940, 220, 240, 66], "What they already know", { backgroundColor: SAND, strokeColor: ORANGE });
  d.box("linked", [940, 370, 240, 66], "The new idea, joined on", { backgroundColor: SKY, strokeColor: BLUE });
  d.box("week", [1360, 280, 210, 90], "A week later they can repeat it back", { strokeWidth: 4 });
  d.arrow("say", "working", "r", "l", "", {});
  d.arrow("show", "working", "r", "l", "", {});
  d.arrow("working", "long", "r", "l", "they connect it");
  d.arrow("known", "linked", "b", "t", "");
  d.arrow("long", "week", "r", "l", "");
  d.box("gap", [0, 0, 260, 74], "Open with a gap: they guess first", move);
  d.box("fade", [410, 0, 260, 74], "One example, one step blank", move);
  d.box("hook", [930, 0, 260, 74], "Start from what they know", move);
  d.box("write", [410, 590, 260, 74], "Everyone writes one line", move);
  d.box("again", [930, 590, 260, 74], "Same question next week", move);
  d.box("cut", [0, 590, 260, 74], "Cut every word I can't draw", move);
  d.arrow("gap", "say", "b", "t", "", dash);
  d.arrow("fade", "working", "b", "t", "frees a slot", dash);
  d.arrow("hook", "long", "b", "t", "something to join it to", dash);
  d.arrow("cut", "show", "t", "b", "", dash);
  d.arrow("write", "working", "t", "b", "makes them pull it back out", dash);
  d.arrow("again", "long", "t", "b", "the pull is what makes it last", dash);
  d.words(1360, 600, "Green = what I do", { fontSize: 16, strokeColor: GREEN });
  d.words(1360, 626, "Red = what I cause by accident", { fontSize: 16, strokeColor: RED });
  return JSON.stringify(d.scene());
}

/** How much of the example to give: a decision path with its way back. */
export function howMuchToShow(): string {
  const d = drawing(), ask: Look = { type: "diamond", backgroundColor: SAND, strokeColor: ORANGE, roundness: null }, step: Look = { backgroundColor: SKY, strokeColor: BLUE };
  d.box("q1", [0, 120, 260, 180], "Can they do step one alone?", ask);
  d.box("whole", [380, 0, 240, 84], "Do the whole example out loud", step);
  d.box("last", [380, 168, 240, 84], "Leave the last step blank", step);
  d.box("alone", [380, 336, 240, 84], "Give the problem, no example", { backgroundColor: MINT, strokeColor: GREEN });
  d.box("q2", [740, 120, 260, 180], "Did most of them finish it?", ask);
  d.box("two", [1120, 168, 240, 84], "Blank the last two", step);
  d.box("small", [1120, 0, 240, 84], "Same idea, smaller numbers", { backgroundColor: PINK, strokeColor: RED });
  d.box("stop", [1120, 336, 240, 84], "Stop showing. More help now slows them", { backgroundColor: MINT, strokeColor: GREEN });
  d.arrow("q1", "whole", "t", "l", "no");
  d.arrow("q1", "last", "r", "l", "partly");
  d.arrow("q1", "alone", "b", "l", "yes");
  d.arrow("whole", "last", "b", "t", "");
  d.arrow("last", "q2", "r", "l", "");
  d.arrow("q2", "small", "t", "l", "no");
  d.arrow("q2", "two", "r", "l", "yes");
  d.arrow("two", "stop", "b", "t", "most finish again");
  d.arrow("alone", "stop", "r", "l", "");
  d.arrow("small", "whole", "l", "r", "try once more", { strokeStyle: "dashed" });
  return JSON.stringify(d.scene());
}

/** The same twenty minutes, four times: what each run changed. A block's width is its minutes. */
export function fourRuns(): string {
  const d = drawing(), MIN = 60, X = 170;
  const looks: Record<string, Look> = {
    talk: { backgroundColor: "transparent" }, gap: { backgroundColor: SAND, strokeColor: ORANGE }, show: { backgroundColor: SKY, strokeColor: BLUE },
    they: { backgroundColor: MINT, strokeColor: GREEN }, back: { backgroundColor: PINK, strokeColor: RED },
  };
  const runs: [string, string, [number, string, string][]][] = [
    ["Run 1", "2 of 14 could repeat it", [[14, "talk", "I explain"], [6, "talk", "Any questions? (none)"]]],
    ["Run 2", "5 of 13", [[2, "gap", "They guess"], [11, "talk", "I explain"], [4, "show", "Example"], [3, "they", "One line"]]],
    ["Run 3", "8 of 15", [[3, "gap", "They guess"], [5, "show", "Example"], [6, "they", "Last step is theirs"], [3, "they", "One line"], [3, "back", "Read three"]]],
    ["Run 4", "11 of 14", [[2, "gap", "Guess"], [4, "show", "Example"], [4, "they", "Last step"], [4, "they", "Last two"], [3, "they", "One line"], [3, "back", "Read three"]]],
  ];
  for (const m of [0, 5, 10, 15, 20]) {
    d.line([[X + 40 + m * MIN, 34], [X + 40 + m * MIN, 520]], { strokeStyle: "dotted", strokeWidth: 1, opacity: 40 });
    d.words(X + 30 + m * MIN, 4, m === 20 ? "20 min" : String(m), { fontSize: 16 });
  }
  runs.forEach(([name, result, blocks], i) => {
    const y = 60 + i * 120;
    d.words(0, y + 10, name, { fontSize: 20 });
    d.words(0, y + 38, result, { fontSize: 16 });
    let x = X + 40;
    for (const [mins, kind, label] of blocks) {
      d.box(`${name}${x}`, [x + 2, y, mins * MIN - 4, 76], label, { ...looks[kind], fontSize: 16, roundness: null });
      x += mins * MIN;
    }
  });
  return JSON.stringify(d.scene());
}
