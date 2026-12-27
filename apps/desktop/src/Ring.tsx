import { useEffect, useState } from "react";

/** How far along something is, as one smooth arc from 12 o'clock in `--ring` (the skill's colour, or green for the
 *  goal), then a paler `ghost` arc for what today would add, over the track. `since`: where it stood before today, so
 *  today's part stands out. */
export function DotRing({ size, share, ghost = 0, since }: { size: number; share: number; ghost?: number; since?: number }) {
  const w = (Math.max(2.4, Math.min(size * 0.1, 5.5)) / size) * 100, r = 50 - w / 2;
  const at = Math.max(0, Math.min(1, share));
  const arc = (name: string, to: number) => (
    <circle className={name} cx={50} cy={50} r={r} pathLength={1} strokeWidth={w} strokeDasharray="1 1.2" strokeDashoffset={1 - Math.min(1, to)} data-none={to <= 0 || undefined} />
  );
  return (
    <svg className="dot-ring" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle className="track" cx={50} cy={50} r={r} strokeWidth={w} />
      {ghost > 0 && arc("soon", at + ghost)}
      {arc(since === undefined || since >= at ? "on" : "on fresh", at)}
      {since !== undefined && since < at && arc("on old", since)}
    </svg>
  );
}

/** A slim bar, filled by the same rule as the ring. `className` places it (home-meter, review-bar). */
export function DotBar({ share, className }: { share: number; n: number; className: string }) {
  return <span className={`dot-bar ${className}`} style={{ "--at": Math.max(0, Math.min(1, share)) } as React.CSSProperties} aria-hidden="true" />;
}

/** How far he has read, as a line on the bottom edge of the source's picture (D326, YouTube's watched
 *  line): a slim dark shade under it keeps it readable on a white page, a gold cover and the blank tile alike. */
export function ThumbLine({ share }: { share: number }) {
  return <span className="thumb-line" style={{ "--at": Math.max(0, Math.min(1, share)) } as React.CSSProperties} aria-hidden="true" />;
}

/** The daily goal as a ring (D60), like Apple Fitness's move ring: it fills from `from` to `value` when shown. */
export function Ring({ value, from = 0, size = 64, met, label }: { value: number; from?: number; size?: number; met: boolean; label: string | null }) {
  const [shown, setShown] = useState(from);
  const target = met ? 1 : Math.max(0, Math.min(1, value));
  useEffect(() => {
    const f = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(f);
  }, [target]);
  return (
    <div className={`ring${met ? " met" : ""}`} style={{ width: size, height: size }} role="img" aria-label={label ?? undefined} aria-hidden={label === null || undefined}>
      <DotRing size={size} share={shown} />
    </div>
  );
}

/** Progress towards a time goal counts whole minutes until the goal's time has elapsed. */
export const minutes = (ms: number, goalMs = 0) =>
  Math.max(0, ms < goalMs ? Math.floor(ms / 60_000) : Math.round(ms / 60_000));
/** Minutes for display: a few seconds of review shows as "<1", never as 0. */
export const minutesText = (ms: number, goalMs = 0) => {
  const shown = minutes(ms, goalMs);
  return ms > 0 && shown === 0 ? "<1" : String(shown);
};

/** A screen's hero number, `height` px from foot to cap. Decorative: the caller says the number in text beside it. */
export function DotNumber({ value, height }: { value: number | string; height: number }) {
  return <span className="dot-number" style={{ fontSize: height / 0.71 }} aria-hidden="true">{typeof value === "string" ? value : Math.max(0, Math.round(value))}</span>;
}
