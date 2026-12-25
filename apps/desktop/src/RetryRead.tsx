import { useCallback } from "react";
import { focusQuietly } from "./util";
import { Working } from "./Working";

/** Keep the retry button focused during the read. On success, hand the keys to the
 *  recovered rows only if he hasn't moved on. React detaches the ref before replacing the error. */
export function RetryRead({ pending, retry, region, first }: {
  pending: boolean;
  retry: () => void;
  region: string;
  first: (panel: HTMLElement) => HTMLElement | null;
}) {
  const handoff = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    return () => {
      if (document.activeElement !== button) return;
      const panel = button.closest<HTMLElement>(region);
      queueMicrotask(() => {
        if (!panel?.isConnected || document.activeElement !== document.body) return;
        const next = first(panel);
        if (next) focusQuietly(next);
      });
    };
  }, [region, first]);
  // A nested status alone leaves the button unnamed in WebKit.
  const label = pending ? "Trying again…" : "Try again";
  return (
    <button ref={handoff} className="pill-btn" tabIndex={0} aria-disabled={pending} aria-busy={pending}
      aria-label={label} onClick={() => { if (!pending) retry(); }}>
      {pending ? <Working stage="read" label={label} /> : label}
    </button>
  );
}
