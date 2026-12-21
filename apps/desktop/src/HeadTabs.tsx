import * as Tabs from "@radix-ui/react-tabs";
import type { ComponentType, FocusEvent, ReactNode, SVGProps } from "react";
import { Hint } from "./Hint";
import type { KeyId } from "./keys";
import { PHONE } from "./ore";
import { Tabs as UiTabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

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
export function HeadTab({ icon: I, tone, children, after }: { icon: Icon; tone: string; children: ReactNode; after?: ReactNode }) {
  // The Mac in the shadcn trial: a section's plain label, its icon muted beside it.
  if (!PHONE)
    return (
      <span className="head-tab on m-0 flex h-auto items-center gap-2 border-0 bg-transparent p-0" data-tone={tone}>
        <span className="head-tab-btn flex h-auto items-center gap-2 p-0 text-muted-foreground">
          <I className="card-icon size-4 opacity-100" size={16} aria-hidden="true" />
          <span className="head-tab-name block [&>*]:m-0 [&>*]:p-0 [&>*]:font-sans [&>*]:text-sm [&>*]:leading-normal [&>*]:font-medium [&>*]:text-foreground [&>*]:opacity-100">
            <h2>{children}</h2>
          </span>
        </span>
        {after}
      </span>
    );
  return (
    <span className="head-tab on" data-tone={tone}>
      <span className="head-tab-btn">
        <I className="card-icon" size={16} aria-hidden="true" />
        <span className="head-tab-name"><h2>{children}</h2></span>
      </span>
      {after}
    </span>
  );
}

/** A section's views as folder tabs (D226): the open one shows its name, the others are their icon with the
 *  name on hover, and a click grows the tab out. Arrows move between them, as in any tab list. `after` is
 *  drawn inside the open tab, after its name. */
export function HeadTabs<T extends string>({ label, tabs, value, onChange, after }: { label: string; tabs: HeadTab<T>[]; value: T; onChange: (v: T) => void; after?: ReactNode }) {
  const at = tabs.findIndex((t) => t.id === value);
  if (!PHONE) return <MacTabs label={label} tabs={tabs} value={value} onChange={onChange} after={after} />;
  return (
    <Tabs.Root className={`head-tabs${after ? " with-after" : ""}`} value={value} onValueChange={(v) => onChange(v as T)}>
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
        {tabs.map(({ id, label: name, icon: I, tone, keys }, i) => {
          const on = id === value;
          return (
            // ←→ move focus to a tab, which opens it; the Hint keeps focus events from Radix's own handler, so it is done here.
            <span key={id} className={`head-tab${on ? " on" : ""}`} style={{ order: i * 2 }} data-tone={tone} onFocusCapture={(e) => !on && e.target instanceof HTMLElement && e.target.matches("[role=tab]") && onChange(id)}>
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
      {/* Outside the tab list, which may hold only tabs; `order` draws it as the open tab's right end. */}
      {after && <span className="head-tab-after" style={{ order: at * 2 + 1 }}>{after}</span>}
    </Tabs.Root>
  );
}

/** The Mac's views in the shadcn trial: shadcn's Tabs, a muted pill with the open view raised, every view named. */
function MacTabs<T extends string>({ label, tabs, value, onChange, after }: { label: string; tabs: HeadTab<T>[]; value: T; onChange: (v: T) => void; after?: ReactNode }) {
  // One view only (a section's name until there is a second, Questions before one is answered): a plain label.
  const solo = tabs.length < 2;
  return (
    <UiTabs className={cn(`head-tabs${after ? " with-after" : ""}`, "flex-none flex-row items-center gap-1")} value={value} onValueChange={(v) => onChange(v as T)}>
      <TabsList className={cn("head-tabs-list h-8 flex-none", solo && "bg-transparent p-0")} aria-label={label} onFocus={toOpenTab}>
        {tabs.map(({ id, label: name, icon: I, tone, keys }) => {
          const on = id === value;
          return (
            <span key={id} className={cn(`head-tab${on ? " on" : ""}`, "m-0 flex h-full items-center rounded-md border-0 bg-transparent p-0")} data-tone={tone} onFocusCapture={(e) => !on && e.target instanceof HTMLElement && e.target.matches("[role=tab]") && onChange(id)}>
              <Hint text={name} keys={keys} off={on}>
                <TabsTrigger value={id} className={cn("head-tab-btn h-full cursor-default rounded-md px-2.5 font-sans text-[13px] data-[state=active]:border-input data-[state=active]:bg-input/30 [&_.card-icon]:text-current [&_.card-icon]:opacity-100", solo && "gap-2 px-0 data-[state=active]:border-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none [&_.card-icon]:text-muted-foreground")}>
                  <I className="card-icon size-3.5" size={14} aria-hidden="true" />
                  <span className="head-tab-name block [&>*]:m-0 [&>*]:p-0 [&>*]:font-sans [&>*]:text-[13px] [&>*]:leading-normal [&>*]:font-medium [&>*]:text-inherit [&>*]:opacity-100">{on ? <h2>{name}</h2> : <span>{name}</span>}</span>
                </TabsTrigger>
              </Hint>
            </span>
          );
        })}
      </TabsList>
      {after && <span className="head-tab-after m-0 flex h-8 items-center border-0 bg-transparent p-0">{after}</span>}
    </UiTabs>
  );
}
