import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { Hint } from "./Hint";
import { MagnifyingGlass } from "./icons";
import { useFocusBack } from "./util";
import { PHONE } from "./ore";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Search = { label: string; value: string; onChange: (v: string) => void; open: boolean; setOpen: (o: boolean) => void; onKeys: (e: ReactKeyboardEvent<HTMLInputElement>) => void };

/** A section's search (D203), Linear's: a magnifying glass in the header that becomes a field. What is
 *  typed narrows the section's rows, best match first. Esc clears it, then closes it; so does leaving it empty. */
export function HeadSearch(s: Search) {
  const button = useRef<HTMLButtonElement>(null);
  const shown = s.open || !!s.value;
  useFocusBack(shown, button);
  if (!shown) return <SearchButton label={s.label} button={button} onClick={() => s.setOpen(true)} />;
  return <SearchField {...s} className="head-search" />;
}

/** The magnifying glass that opens a search; `pressed` while its field shows elsewhere (Collected's row, D219). */
export function SearchButton({ label, button, onClick, pressed }: { label: string; button?: RefObject<HTMLButtonElement | null>; onClick: () => void; pressed?: boolean }) {
  return (
    <Hint text={label}>
      {PHONE ? (
        <button className="icon-btn" ref={button} aria-label={label} aria-pressed={pressed} onClick={onClick}>
          <MagnifyingGlass size={14} aria-hidden="true" />
        </button>
      ) : (
        <Button variant="ghost" size="icon-sm" className="icon-btn size-7 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground" ref={button} aria-label={label} aria-pressed={pressed} onClick={onClick}>
          <Search aria-hidden="true" />
        </Button>
      )}
    </Hint>
  );
}

/** The search's field, focused when it opens. */
export function SearchField({ label, value, onChange, open, setOpen, onKeys, className }: Search & { className: string }) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
  }, [open]);
  return (
    <label className={cn(`filter ${className}`, !PHONE && "h-7 gap-1.5 rounded-md border border-solid border-input bg-input/30 px-2 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 [&_input]:font-sans [&_input]:text-sm")}>
      {PHONE ? <MagnifyingGlass size={13} aria-hidden="true" /> : <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      <input
        ref={field}
        value={value}
        spellCheck={false}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        // Back in the field after ↓ took him to the rows: open again, so Esc clears before it closes.
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            if (value) onChange("");
            else setOpen(false);
          } else onKeys(e);
        }}
      />
    </label>
  );
}
