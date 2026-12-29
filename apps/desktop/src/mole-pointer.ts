import { hoverMove, MOVES, type Mood } from "./mole-motion";
import { REST } from "./mole-shape";

/** Only the launcher, perched miner and welcome illustration play along. No pointer capture,
 * hit areas or document-wide tracking on the little illustrations in a list of past replies. */
export function followPointer(
  svg: SVGSVGElement, ready: () => boolean,
  gaze: (point: { look: number; up: number } | null) => void, play: (mood: Mood) => void,
) {
  const button = svg.closest("button");
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  let frame: number | undefined, x = 0, y = 0, watching = false, timer = 0;
  let gesture: "tip" | "chuckle" | null = null;
  let side = 0, crossings = 0, lastCross = 0;
  let greeting: ReturnType<typeof setTimeout> | undefined;
  const leave = () => clearTimeout(greeting);
  let last: Mood | null = null, until = 0;
  const clear = () => {
    leave();
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    clearTimeout(timer);
    side = crossings = 0;
    if (watching && ready()) gaze(null);
    watching = false;
  };
  const react = (mood: Exclude<Mood, "idle">) => {
    if (!ready() || performance.now() < until) return;
    clear();
    last = mood;
    until = performance.now() + MOVES[mood].end! + 300;
    play(mood);
  };

  const track = (now: number) => {
    frame = undefined;
    if (!ready()) return;
    const b = svg.getBoundingClientRect();
    const dx = x - b.left - b.width / 2, dy = y - b.top - b.height / 2;
    const distance = Math.hypot(dx, dy), reach = Math.max(192, b.width * 2);
    if (!b.width || distance >= reach) return clear();
    // Three sweeps above the brim earn a tip. Tickle the whiskers instead for a laugh.
    // Count each separately so a single pass on the way to the field does nothing.
    const wave = dy < -b.height / 2 && dy > -130 && Math.abs(dx) < 120;
    const tickle = dy > b.height * 0.1 && dy < b.height * 0.37 && Math.abs(dx) < b.width * 0.39;
    const zone = wave ? "tip" : tickle ? "chuckle" : null;
    if (zone !== gesture) {
      gesture = zone;
      side = crossings = 0;
    }
    const threshold = wave ? Math.min(b.width / 2, 26) : b.width * 0.12;
    if (zone && Math.abs(dx) > threshold && Math.sign(dx) !== side) {
      crossings = !side ? 0 : now - lastCross < 450 ? crossings + 1 : 1;
      side = Math.sign(dx);
      lastCross = now;
      if (crossings === 3) return react(zone);
    }
    // Ease back to the original pose at the edge of his reach, and when the mouse rests.
    const amount = Math.min(1, (reach - distance) / 64);
    const radius = Math.max(distance, b.width, 50);
    gaze({ look: REST.look + (dx / radius - REST.look) * amount, up: REST.up + (-dy / radius - REST.up) * amount });
    watching = true;
    clearTimeout(timer);
    timer = window.setTimeout(clear, 1800);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.buttons || !fine.matches || !ready()) return clear();
    x = e.clientX; y = e.clientY;
    if (frame === undefined) frame = requestAnimationFrame(track);
  };
  const enter = (e: PointerEvent) => {
    // His eyes follow at once. Wait for a deliberate visit before giving the whole greeting.
    if (e.pointerType !== "mouse" || e.buttons || !fine.matches || !ready()) return;
    leave();
    greeting = setTimeout(() => react(hoverMove(last, Math.random())), 320);
  };
  // A tap on the illustration is just a flourish. The launcher always opens Tutor immediately.
  const tap = (e: MouseEvent) => {
    const b = svg.getBoundingClientRect();
    react(e.clientY < b.top + b.height / 2 ? "tip" : "chuckle");
  };
  button?.addEventListener("pointerleave", leave);
  if (button) button.addEventListener("pointerenter", enter);
  else svg.addEventListener("click", tap);
  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerleave", clear);
  document.addEventListener("pointerdown", clear);
  document.addEventListener("scroll", clear, true);
  document.addEventListener("keydown", clear, true);
  window.addEventListener("blur", clear);
  return () => {
    button?.removeEventListener("pointerenter", enter);
    button?.removeEventListener("pointerleave", leave);
    svg.removeEventListener("click", tap);
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerleave", clear);
    document.removeEventListener("pointerdown", clear);
    document.removeEventListener("scroll", clear, true);
    document.removeEventListener("keydown", clear, true);
    window.removeEventListener("blur", clear);
    clear();
  };
}
