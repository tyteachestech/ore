import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Hint } from "./Hint";
import { X } from "./icons";
import { more } from "./more";
import { ore, opt, type Recap } from "./ore";
import { errorText } from "./util";
import { Working } from "./Working";

// Coming back after a break (comeback-due.ts): first his own try at where he stopped, in words or in his head,
// then the AI's few sentences on the last pages he read. Nothing is written: it is reading support, like Explain.

export function Comeback({ item, to, onClose }: { item: string; /** The body offset he had read to. */ to: number; onClose: () => void }) {
  const [said, setSaid] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [recap, setRecap] = useState<string | { error: string } | undefined>(undefined);
  const [tries, setTries] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);

  // The question is the first thing on the page: the field has the keys.
  useEffect(() => void field.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    if (said === null) return;
    let live = true;
    setRecap(undefined);
    ore<Recap>("recap", item, opt("to", String(to))).then(
      (r) => live && setRecap(r.recap),
      (e) => live && setRecap({ error: errorText(e) }),
    );
    return () => {
      live = false;
    };
  }, [said, item, to, tries]);

  const show = () => {
    setSaid(typed.trim());
    root.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === "Enter" && said === null && (e.target as HTMLElement).tagName === "INPUT" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      show();
    } else if ((e.target as HTMLElement).tagName === "INPUT") e.stopPropagation(); // the reader's keys wait while he types
  };

  return (
    <div className="follow-down for-comeback">
      <div ref={root} tabIndex={-1} className="comeback" role="dialog" aria-label="Where you stopped" onKeyDown={onKeyDown}>
        <Hint text={<>Read on <kbd>Esc</kbd></>} side="top">
          <button className="comeback-close" aria-label="Close" onClick={onClose}>
            <X size={12} aria-hidden="true" />
          </button>
        </Hint>
        <p className="comeback-q">What was going on where you stopped?</p>
        {said === null ? (
          <div className="comeback-try">
            <input ref={field} aria-label="Where you stopped" placeholder="A few words, or just think it" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <Hint text={<>See what the last pages said <kbd>↵</kbd></>} side="top">
              <button className="ex-btn" onClick={show}>Remind me</button>
            </Hint>
          </div>
        ) : (
          <>
            {said && <p className="comeback-said">{said}</p>}
            {recap === undefined ? (
              <p className="loading lookup-body"><Working label="Reading your last pages…" slow="This can take about 20 seconds." /></p>
            ) : typeof recap === "object" ? (
              <p className="lookup-body none">
                {recap.error}{" "}
                <button className="qp-link" onClick={() => setTries((t) => t + 1)}>Retry</button>
              </p>
            ) : (
              <p ref={more} className="lookup-body">{recap}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
