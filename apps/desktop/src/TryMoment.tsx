import { useEffect, useState, useSyncExternalStore } from "react";
import { Cutting } from "./Gem";
import { Pick, tryLabel } from "./Forge";
import { Mole } from "./Mole";
import { type Try } from "./ore";
import { sfx } from "./sfx";

type Moment = { id: string; kind: "first" | "habit"; idea: string; color?: string };
let moment: Moment | null = null;
const listeners = new Set<() => void>();
const publish = (next: Moment | null) => { moment = next; listeners.forEach(f => f()); };
/** `kind`: only that moment, where the other is to stay up. */
export function clearTryMoment(id: string, kind?: Moment["kind"]) {
  if (moment?.id === id && (!kind || moment.kind === kind)) publish(null);
}
/** One shared host survives leaving the form. It never takes focus or catches a press. */
export function showTryMoment(t: Try, kind: Moment["kind"], color?: string) {
  publish({ id: t.id, idea: tryLabel(t), kind, color });
  sfx("goal");
}
export function TryMoment() {
  const m = useSyncExternalStore(f => (listeners.add(f), () => void listeners.delete(f)), () => moment);
  const [still, setStill] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => setStill(media.matches);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  useEffect(() => {
    if (!m) return;
    const timer = setTimeout(() => { if (moment === m) publish(null); }, 2400);
    return () => clearTimeout(timer);
  }, [m]);
  if (!m) return null;
  return <div className="try-moment" role="status" data-color={m.color ?? "green"} key={`${m.id}-${m.kind}-${still}`}>
    {m.kind === "first" ? <Cutting still={still} size={40} /> : <Pick fresh={!still} />}
    <Mole size={48} mood={m.kind === "first" ? "ecstatic" : "proud"} bare />
    <span>{m.kind === "first" ? "Your first real use of this" : "Part of how you work now"}<strong>{m.idea}</strong></span>
  </div>;
}
