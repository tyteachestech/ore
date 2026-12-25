import { Fragment, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { attempts, PastAnswers, visitLabel } from "./PastAnswers";
import { Clock, PencilSimple } from "./icons";
import { Hint } from "./Hint";
import { PHONE, type CardFull, type CardHistory } from "./ore";
import { count } from "./util";

const RATINGS = ["Again", "Hard", "Good", "Easy"] as const;
const DAY = 86_400_000;

/** Where each review and the next one sit on a line, 0 to 100, time to scale from the first review to
 *  `end` (the furthest any rating would put the next one, so the line holds still while the rating under
 *  the pointer moves the hollow dot along it) (D149). Two reviews a minute apart land on the same spot:
 *  that is the truth of it. */
export function layout(reviews: { ts: string; rating: 1 | 2 | 3 | 4 }[], next: string, end = next): { dots: { x: number; rating: 1 | 2 | 3 | 4; ts: string }[]; nextX: number } {
  const times = reviews.map((r) => Date.parse(r.ts));
  const t0 = times[0] ?? Date.parse(next) - DAY;
  const t1 = Math.max(Date.parse(end), Date.parse(next), t0 + DAY);
  const x = (t: number) => Math.round(((t - t0) / (t1 - t0)) * 1000) / 10;
  return { dots: reviews.map((r, i) => ({ x: x(times[i]!), rating: r.rating, ts: r.ts })), nextX: x(Date.parse(next)) };
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
/** Midnight that starts the local day of `t`. */
const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0);
/** "in 12 days", "tomorrow", "later today": by the days on his calendar, not 24-hour spans, so 09:00 tomorrow
 *  said at 22:55 is "tomorrow" (F182). */
export function inWords(iso: string, now = Date.now()): string {
  const days = Math.round((dayStart(Date.parse(iso)) - dayStart(now)) / DAY);
  return days <= 0 ? "later today" : days === 1 ? "tomorrow" : days < 30 ? `in ${days} days` : days < 365 ? `in ${count(Math.round(days / 30), "month")}` : `in ${count(Math.round(days / 365), "year")}`;
}

// The line can be at the very bottom of the phone's scroll area. Bring the disclosure
// into view once when it opens, keeping its tap target with it (F-new-phone-history-fold).
const showDates = (list: HTMLParagraphElement | null) => list?.parentElement?.scrollIntoView({ block: "nearest" });

/** A card's reviews on a line (D149): a dot per review in its rating's colour, the gaps between them
 *  to scale, and a hollow dot where the rating he is about to give puts the next one. Each date is
 *  available on demand (D-new-review-date). Nothing animates: he sees this on every exercise. */
export function Timeline({ history, rating, card }: { history: CardHistory; card?: Pick<CardFull, "id" | "question">; rating: 1 | 2 | 3 | 4 }) {
  const { dots, nextX } = layout(history.reviews, history.next[rating], history.next[4]);
  // A touch has no hover: on the phone a tap on the line lists each review's rating and date under it (Codex UX sweep 9).
  const [listed, setListed] = useState(false);
  const said = dots.map((d) => `${RATINGS[d.rating - 1]} · ${day(d.ts)}`);
  const when = inWords(history.next[rating]);
  const date = day(history.next[rating]);
  const condition = `if ${RATINGS[rating - 1]} · ${date}`;
  const next = `Next ${when} ${condition}`;
  const summary = `${count(dots.length, "review")}; next ${when} if ${RATINGS[rating - 1]}`;
  // One tab stop on the Mac, starting at the latest review. Neighbouring dots can occupy
  // the same pixel, so move by order, including the hollow dot, never by distance.
  const [point, setPoint] = useState<number | null>(null);
  const stop = Math.max(0, Math.min(point ?? dots.length - 1, dots.length));
  const saved = card ? attempts(history.reviews) : [];
  const [active, setActive] = useState<{ line: string; opener: HTMLButtonElement; anchor: HTMLButtonElement }>();
  const at = saved.findIndex(a => a.line === active?.line);
  const showing = saved[at];
  const markers = useRef(new Map<number, HTMLButtonElement>());
  function open(line: string, button: HTMLButtonElement) {
    // Safari doesn't focus a button on tap. The phone sheet hands focus back to it on close.
    if (PHONE && !active) button.focus({ preventScroll: true });
    const point = saved.find(a => a.line === line);
    if (point) setActive({ line, opener: button, anchor: markers.current.get(point.index) ?? button });
    setListed(false);
  }
  // The hollow dot and ratings with no retained answer are still dates.
  // Keep the same single keyboard stop even when the line mixes images and buttons.
  function move(e: KeyboardEvent<HTMLElement>, i: number) {
    if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
    const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? dots.length : undefined;
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>("[data-dot]")[to];
    if (target) {
      setPoint(to);
      target.focus();
    }
  }
  const focus = (i: number, label: string) => PHONE ? {} : {
    "aria-label": label, tabIndex: stop === i ? 0 : -1,
    onMouseDown: (e: MouseEvent) => e.preventDefault(),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => move(e, i),
  };
  // Divide overlapping hit areas halfway between dots without changing the dates.
  // The line is the inline-size container, so one cqi is one percent of its width.
  const inset = (gap: number) => `max(0px, 50% - max(4px, ${gap / 2}cqi))`;
  const tap = {
    "aria-expanded": listed,
    "aria-label": `${summary} · ${date}. ${listed ? "Hide" : "Show"} each one's rating and date`,
    onClick: () => setListed(v => !v),
  };
  const latest = saved.at(-1);
  const hollow = (
    <i {...focus(dots.length, next)} data-dot="" role={PHONE ? undefined : "img"} className={`next rate-${rating}`} style={{ left: `${nextX}%` }} />
  );
  const line = (
    <div className="timeline" role={PHONE && !saved.length ? "img" : "group"} aria-label={summary}>
      {dots.map((d, i) => {
        const review = history.reviews[i]!;
        const id = card && (review.drawing ?? review.text);
        const label = said[i]!;
        const before = i ? d.x - dots[i - 1]!.x : 100;
        const after = (dots[i + 1]?.x ?? nextX) - d.x;
        return id ? (
          <Hint key={i} text={label} off={!!showing || PHONE} side="top" roving through>
            <button {...focus(i, label)} className={`timeline-response rate-${d.rating}`} data-dot=""
              ref={button => { if (button) markers.current.set(i, button); else markers.current.delete(i); }}
              aria-label={`${label} · ${review.drawing ? "Drawing" : "Answer"}`} aria-haspopup="dialog"
              aria-expanded={showing?.index === i}
              style={{ left: `${d.x}%`, "--hit": `inset(-6px ${inset(after)} -4px ${inset(before)})` } as CSSProperties}
              onClick={e => open(id, e.currentTarget)}>
              <i aria-hidden="true" />
              {review.drawing && <PencilSimple aria-hidden="true" size={12} />}
            </button>
          </Hint>
        ) : (
          <Hint key={i} text={label} side="top" roving={!PHONE} through={!PHONE} off={!!showing}>
            <i {...focus(i, label)} data-dot="" role={PHONE ? undefined : "img"} className={`rate-${d.rating}`} style={{ left: `${d.x}%` }} />
          </Hint>
        );
      })}
      {PHONE && latest ? <button className="timeline-dates" {...tap}>{hollow}</button> : (
        <Hint text={next} side="top" roving={!PHONE} through={!PHONE} off={!!showing}>
          {hollow}
        </Hint>
      )}
    </div>
  );
  return (
    <>
      {latest && (
        <button className="timeline-history" aria-label="Past answers" aria-expanded={!!showing} aria-haspopup="dialog"
          onClick={e => open(latest.line, e.currentTarget)}>
          <Clock size={16} aria-hidden="true" />{!PHONE && "History"}
        </button>
      )}
      {!PHONE || !dots.length ? line : latest ? (
        <div className="timeline-tap">{line}</div>
      ) : <button className="timeline-tap" {...tap}>{line}</button>}
      {PHONE && listed && (
        <p ref={showDates} className="timeline-list">
          Next {when} <span>{condition}</span><br />
          {said.map((label, i) => <Fragment key={i}>{i > 0 && ", "}<span>{label}</span></Fragment>)}
        </p>
      )}
      {card && active && showing && (
        <PastAnswers card={card} items={saved} at={at} label={visitLabel(showing.ts, history.reviews)} rating={RATINGS[showing.rating - 1]!}
          opener={active.opener} anchor={active.anchor}
          select={i => open(saved[i]!.line, active.opener)} close={() => setActive(undefined)} />
      )}
    </>
  );
}
