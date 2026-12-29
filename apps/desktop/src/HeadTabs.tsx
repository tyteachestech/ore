import * as Tabs from "@radix-ui/react-tabs";
import type { ComponentType, FocusEvent, ReactNode, SVGProps } from "react";
import { Hint } from "./Hint";
import type { KeyId } from "./keys";

type Icon = ComponentType<Omit<SVGProps<SVGSVGElement>, "ref"> & { size?: number }>;
export type HeadTab<T extends string> = { id: T; label: string; icon: Icon; tone: string; keys?: KeyId };

/** For every `Tabs.List`: Tab reaching the strip goes on to its open tab. Radix does that itself, except after a click on
 *  a tab: its tab takes focus inside its own mousedown, before the strip hears that mousedown and waits for a focus
 *  that already came (react-tabs 1.2.1). From then on Tab stopped on the strip itself, which draws no ring, and the
 *  arrows did nothing (F1574). Reopen when Radix hands focus on after a click by itself. */
export const toOpenTab = (e: FocusEvent<HTMLElement>) => {
  if (e.target === e.currentTarget) e.currentTarget.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]:not(:disabled)')?.focus();
};

/** A section's name as a folder tab on the section's rule (D226, Tyler's own design): its icon, then its name. */
export function HeadTab({ icon: I, tone, children }: { icon: Icon; tone: string; children: ReactNode }) {
  return (
    <span className="head-tab on" data-tone={tone}>
      <span className="head-tab-btn">
        <I className="card-icon" size={16} aria-hidden="true" />
        <span className="head-tab-name"><h2>{children}</h2></span>
      </span>
    </span>
  );
}

/** A section's views as folder tabs (D226): the open one shows its name, the others are their icon with the
 *  name on hover, and a click grows the tab out. Arrows move between them, as in any tab list. */
export function HeadTabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: HeadTab<T>[]; value: T; onChange: (v: T) => void }) {
  return (
    <Tabs.Root className="head-tabs" value={value} onValueChange={(v) => onChange(v as T)}>
      <Tabs.List
        className="head-tabs-list"
        aria-label={label}
        onFocus={toOpenTab}
        // The grow is for a click. From the keyboard (arrows, ⌘1) the tab changes at once (DESIGN.md "Motion").
        onPointerDown={(e) => {
          const list = e.currentTarget;
          list.setAttribute("data-grow", "");
          setTimeout(() => list.removeAttribute("data-grow"), 400);
        }}
      >
        {tabs.map(({ id, label: name, icon: I, tone, keys }) => {
          const on = id === value;
          return (
            // ←→ move focus to a tab, which opens it; the Hint keeps focus events from Radix's own handler, so it is done here.
            <span key={id} className={`head-tab${on ? " on" : ""}`} data-tone={tone} onFocusCapture={(e) => !on && e.target instanceof HTMLElement && e.target.matches("[role=tab]") && onChange(id)}>
              <Hint text={name} keys={keys} off={on}>
                <Tabs.Trigger value={id} className="head-tab-btn">
                  <I className="card-icon" size={16} aria-hidden="true" />
                  <span className="head-tab-name">{on ? <h2>{name}</h2> : <span>{name}</span>}</span>
                </Tabs.Trigger>
              </Hint>
            </span>
          );
        })}
      </Tabs.List>
    </Tabs.Root>
  );
}
