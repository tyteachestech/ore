import { CaretLeft, CaretRight, Tick } from "./icons";
import { MoreHorizontal } from "lucide-react";
import { ContextMenu, ContextMenuCheckboxItem, ContextMenuContent, ContextMenuItem, ContextMenuPortal, ContextMenuSeparator, ContextMenuShortcut, ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuTrigger } from "@/components/ui/context-menu";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type PointerEvent, type ReactNode } from "react";
import { Hint } from "./Hint";
import { more } from "./more";
import { keepKeysIn } from "./keys";
import { useLite } from "./Lite";
import { nativeMenu } from "./native-menu";
import { PHONE } from "./ore";
import { trackDrag } from "./phone/drag";
import { letDown, sheetLayer, useSwipeDown } from "./phone/sheet";
import { tick } from "./phone/haptics";
import { Trap } from "./Trap";
import { keepFocusNear } from "./focus-near";
import { menuIcon } from "./menu-icons";

/** The item's icon at its left: its own (`icon`, a block type's) or menu-icons.ts's, else an empty slot so the labels line up. */
const Glyph = ({ a, plain }: { a: MenuAction; plain?: boolean }) => {
  if (plain) return null;
  const I = menuIcon(a);
  return <span className="menu-icon flex size-4 shrink-0 items-center justify-center mr-0 text-muted-foreground [[data-variant=destructive]_&]:text-destructive" aria-hidden="true">{a.icon ?? (I && <I />)}</span>;
};

/* The shadcn trial: the menus are shadcn's DropdownMenu and ContextMenu. Ore's own class names stay on each part
   (code and the journeys find them); the utilities beside them win over the old rules. A menu opened from the
   keyboard still appears at once (input-mode.ts sets data-keys), as every menu did before. */
const CONTENT = "popover menu-list min-w-48 rounded-lg [:root[data-keys]_&]:animate-none";
const ITEM = "menu-item h-auto gap-2 text-inherit";
const SEP = "menu-sep";

/** One menu's parts: the right-click's and the ⋯'s are the same list drawn by the same code. */
type Kit = {
  Item: ComponentType<any>;
  CheckboxItem: ComponentType<any>;
  Sub: ComponentType<any>;
  SubTrigger: ComponentType<any>;
  SubContent: ComponentType<any>;
  Portal: ComponentType<any>;
  Separator: ComponentType<any>;
  Shortcut: ComponentType<any>;
};
const CONTEXT: Kit = { Item: ContextMenuItem, CheckboxItem: ContextMenuCheckboxItem, Sub: ContextMenuSub, SubTrigger: ContextMenuSubTrigger, SubContent: ContextMenuSubContent, Portal: ContextMenuPortal, Separator: ContextMenuSeparator, Shortcut: ContextMenuShortcut };
const DROPDOWN: Kit = { Item: DropdownMenuItem, CheckboxItem: DropdownMenuCheckboxItem, Sub: DropdownMenuSub, SubTrigger: DropdownMenuSubTrigger, SubContent: DropdownMenuSubContent, Portal: DropdownMenuPortal, Separator: DropdownMenuSeparator, Shortcut: DropdownMenuShortcut };

/** The rows of one menu. `top`: a checkbox at the top level (a ⋯ menu's), which the right-click never has. `onPointerUp`: the
 *  right-click's guard against the click that opened it. */
function Items({ kit: K, list, plain, later, pick, onPointerUp, top, stop }: { kit: Kit; list: MenuAction[]; plain?: boolean; later: (run: () => void) => () => void; pick: (b: MenuAction) => (e: Event) => void; onPointerUp?: (e: PointerEvent) => void; top?: boolean; stop?: boolean }) {
  const check = (b: MenuAction, key?: string) => (
    <K.CheckboxItem key={key} className={cn(ITEM, "check")} checked={b.checked} onSelect={pick(b)}>
      {b.icon}
      <span className="menu-label">{b.label}</span>
    </K.CheckboxItem>
  );
  return (
    <>
      {list.map((a, i) => (
        <Fragment key={a.id}>
          {a.divider && i > 0 && <K.Separator className={SEP} />}
          {a.sub ? (
            <K.Sub>
              <K.SubTrigger className={cn(ITEM, a.danger && "danger text-destructive")}>
                <Glyph a={a} plain={plain} />
                {a.label}
              </K.SubTrigger>
              <K.Portal>
                <K.SubContent className={cn(CONTENT, "menu-sub")} sideOffset={4} alignOffset={-5} collisionPadding={8} onClick={stop ? (e: Event) => e.stopPropagation() : undefined}>
                  {a.sub.map((b) =>
                    b.checked === undefined ? (
                      <K.Item key={b.id} className={cn(ITEM, b.danger && "danger")} variant={b.danger ? "destructive" : undefined} onSelect={later(b.run)}>
                        {b.icon && <span className="menu-icon flex size-4 shrink-0 items-center justify-center mr-0" aria-hidden="true">{b.icon}</span>}
                        {b.label}
                      </K.Item>
                    ) : (
                      check(b, b.id)
                    ),
                  )}
                </K.SubContent>
              </K.Portal>
            </K.Sub>
          ) : top && a.checked !== undefined ? (
            check(a)
          ) : (
            <K.Item className={cn(ITEM, a.danger && "danger")} variant={a.danger ? "destructive" : undefined} onPointerUp={onPointerUp} onSelect={later(a.run)}>
              <Glyph a={a} plain={plain} />
              {a.label}
              {a.hint && <K.Shortcut>{a.hint}</K.Shortcut>}
            </K.Item>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** A picked action runs once the menu has closed and handed focus back (its onCloseAutoFocus), so a
 *  field or dialog the action opens keeps the caret: run on a timer, it raced Radix's own focus return,
 *  which took the caret from a field picked with ↵ and its blur closed it again. */
/** Once it has run, focus stays with the menu's row (`keepFocusNear`): on it after a rename field or dialog
 *  closes, on its neighbour once it is archived or deleted. */
function useLater() {
  const pending = useRef<(() => void) | null>(null);
  const later = (run: () => void) => () => void (pending.current = run);
  const pick = (b: MenuAction) => (b.keep ? (e: Event) => (e.preventDefault(), b.run()) : later(b.run));
  const closed = (e: Event, keepFocus?: boolean, row?: HTMLElement | null) => {
    if (keepFocus) e.preventDefault();
    const run = pending.current;
    pending.current = null;
    if (run && row && !keepFocus) keepFocusNear(row);
    if (run) setTimeout(run, 0);
  };
  return { later, pick, closed };
}

/** One action on an object; `hint` is its shortcut, shown at the right like a macOS menu. */
export type MenuAction = {
  id: string;
  label: string;
  hint?: string;
  danger?: boolean;
  /** A line above it, starting a new group (Readwise Reader, Finder). */
  divider?: boolean;
  /** iPhone sheet only: a group starts here. Short labels share the top row, keeping the full action for VoiceOver. */
  sheetHeading?: string;
  sheetQuick?: string;
  /** Drawn before the label (a skill's icon). */
  icon?: ReactNode;
  /** A checkbox item, ticked when true (Linear's labels): in a submenu, or at the top of a ⋯ menu. */
  checked?: boolean;
  /** How many things it stands for (a filter value's sources), at the row's right on the iPhone's sheet. */
  count?: number;
  /** In a submenu: picking it leaves the menu open, for settings he toggles while watching (Show). */
  keep?: boolean;
  run: () => void;
  /** A submenu ("Move to"). */
  sub?: MenuAction[];
  /** Listed in ⌘K but not in the ⋯ and right-click menus: the action has its own control on screen
   *  (the skill picker, + Note), or is a keyboard convention (⌘F). Its shortcut still works. */
  paletteOnly?: boolean;
};

/** A group of actions with a line above it: on its first item the menu shows, whichever items are there. */
export const group = (list: MenuAction[]): MenuAction[] => {
  const first = list.findIndex((a) => !a.paletteOnly);
  return list.map((a, i) => (i === first ? { ...a, divider: true } : a));
};

/** A list of actions, or a function that makes it as the menu opens: a long list's rows then build
 *  no menus they may never show, and a memoized row's menu still reads the app as it is now. */
export type Actions = MenuAction[] | (() => MenuAction[]);
const listOf = (a: Actions) => (typeof a === "function" ? a() : a);
/** Renders its children only when it renders: inside a closed menu, never. */
const Later = ({ children }: { children: () => ReactNode }) => <>{children()}</>;

/** Opens a row's menu as a right-click under the finger would, but from the row's left edge, as iOS lines its
 *  menu up with what was pressed: at the finger's x the menu ran off a 390 pt screen. The click WebKit may send
 *  as that finger lifts lands on the menu that opened under it: it is the press, not a pick of the first item. */
export function holdMenu(el: HTMLElement, y: number) {
  const x = Math.min(el.getBoundingClientRect().left + 16, innerWidth / 2);
  const swallow = (e: Event) => (e.preventDefault(), e.stopPropagation(), done());
  const done = () => (clearTimeout(t), removeEventListener("click", swallow, true), removeEventListener("touchstart", done, true));
  addEventListener("click", swallow, true);
  addEventListener("touchstart", done, true); // The next touch's click is a real tap,
  const t = setTimeout(done, 800); // and so is a pointer's or a key's once the lift has passed.
  // Radix takes the event when it opens a menu: only then does the phone tick (D332).
  if (!el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y }))) tick.menu();
}

/** iOS's long-press menu on a WebKit row. WebKit on iOS sends no contextmenu for a press, and Radix's own touch
 *  timer (700 ms) gives up at the first pointermove, which a real finger always makes: so the phone decides the hold
 *  itself, once (`trackDrag`: still within 10 pt for 500 ms), and opens the menu as a right-click would. */
function useHold(on: boolean | undefined) {
  const off = useRef<(() => void) | null>(null);
  return useCallback((el: HTMLElement | null) => {
    off.current?.();
    off.current = null;
    if (!on || !el) return;
    const stop = trackDrag(el, () => ({
      // Text in a field or the reader keeps iOS's own press (select, Look Up).
      // So does a row inside with a menu of its own, which opens alone (F46).
      accept: (t) => {
        const at = document.elementFromPoint(t.clientX, t.clientY);
        return !nativeMenu(at, getSelection()) && (!at || at.closest("[data-menu-row]") === el);
      },
      begin: () => false, // A slide is a scroll or a swipe, never this.
      move: () => {},
      end: () => {},
      hold: (_, y) => holdMenu(el, y),
    }));
    off.current = stop;
  }, [on]);
}

/** An object's actions, the same list on right-click and on its ⋯ button, as in Linear and Finder
 *  (AGENTS.md interaction checklist). Radix menus: arrows, type-ahead, Enter, Esc. */
export function WithMenu({ actions, children, keepFocus, hold, plain, native: nativeAt }: { actions: Actions; children: ReactNode; /** Whether a right-click there gets the Mac's own menu, in place of `nativeMenu` (the reader's text, whose highlights have a menu of their own). */ native?: (e: PointerEvent) => boolean; /** No icons: a long command list (the diagram canvas). */ plain?: boolean; /** Focus stays where the action put it (the note's text), not back on the trigger. */ keepFocus?: boolean; /** On the iPhone, a still half-second press opens it (Photos, Files): a row that has no swipes of its own. */ hold?: boolean }) {
  // macOS opens the menu on mouse down, under the pointer, so the same click's mouse up lands on the
  // first item and Radix would pick it. A release right after opening is that click, not a choice;
  // pressing, moving to an item and releasing still picks it, as in a native menu.
  const opened = useRef(0);
  const early = (e: PointerEvent) => performance.now() - opened.current < 300 && e.preventDefault();
  // Right-click in a field or on selected text inside the object gets the Mac's own text menu
  // (Copy, Paste, Look Up), not the object's: decided on the press, before the menu event.
  const [native, setNative] = useState(false);
  const { later, pick, closed } = useLater();
  const row = useRef<HTMLElement | null>(null);
  const held = useHold(PHONE && hold);
  // A row not on screen yet can't be right-clicked; its menu comes with it when it scrolls in.
  if (useLite() || (Array.isArray(actions) && !actions.length)) return children; // or no menu to open (the phone's title)
  return (
    <ContextMenu onOpenChange={(open) => open && (opened.current = performance.now())}>
      <ContextMenuTrigger asChild ref={held} disabled={native} data-menu-row="" onPointerDownCapture={(e) => ((row.current = e.currentTarget as HTMLElement), setNative(nativeAt ? nativeAt(e) : nativeMenu(e.target, getSelection())))}>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent ref={more} className={CONTENT} collisionPadding={8} onCloseAutoFocus={(e) => closed(e, keepFocus, row.current)} onKeyDown={keepKeysIn}>
        <Later>{() => <Items kit={CONTEXT} list={listOf(actions)} plain={plain} later={later} pick={pick} onPointerUp={early} />}</Later>
      </ContextMenuContent>
    </ContextMenu>
  );
}

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex="0"]';
/** A ⋯ shown only on hover can't take focus back once its menu closes: it hides as the pointer leaves, and focus
 *  falls to <body>. Its row takes it instead (Tyler, 2026-11-08): the row itself or the list holding it when they
 *  take focus, else the row's main control. Only when focus would go back to the ⋯: a click that put it
 *  somewhere else keeps it there. */
function focusRow(e: Event, button: HTMLButtonElement | null) {
  const active = document.activeElement;
  if (!button || (active && active !== document.body && active !== button && !active.closest("[role=menu]"))) return;
  let row: HTMLElement | null | undefined = button.parentElement?.closest<HTMLElement>(FOCUSABLE);
  for (let up = button.parentElement; !row && up && up !== document.body; up = up.parentElement)
    row = [...up.querySelectorAll<HTMLElement>(FOCUSABLE)].find((el) => el !== button && el.getClientRects().length > 0);
  if (row) (e.preventDefault(), row.focus({ preventScroll: true }));
}

/** The ⋯ button that opens the same actions as right-click; shown on row hover. */
export function MoreButton({ label, actions, className = "more", icon, hint = "More actions", open, onOpenChange, onPointerDown, align = "end", keepFocus, hoverOnly, inRow }: {
  label: string;
  actions: Actions;
  className?: string;
  /** Another button face (the note's ⋮⋮ block handle) with its hover text. */
  icon?: ReactNode;
  hint?: ReactNode;
  /** Opened by its owner: a handle that drags on press opens on a click that didn't (Notion). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Runs first; preventDefault() there keeps the press from opening the menu. */
  onPointerDown?: (e: PointerEvent<HTMLButtonElement>) => void;
  align?: "start" | "end";
  /** Focus stays where the action put it (the note's text), not back on the button. */
  keepFocus?: boolean;
  /** Shown only while its row is hovered: focus goes back to the row, not to it (`focusRow`). */
  hoverOnly?: boolean;
  /** In a list's row: no Tab stop of its own (the list is one stop); ⌃↵ on the row opens it (F381). */
  inRow?: boolean;
}) {
  const { later, pick, closed } = useLater();
  const self = useRef<HTMLButtonElement>(null);
  // Off screen in a long list (Lite.tsx): the same button as the trigger renders, its menu and hint once it scrolls in.
  const lite = useLite() && !open;
  const button = (
    <button ref={self} {...(lite && { type: "button", "aria-haspopup": "menu", "aria-expanded": false, "data-slot": "dropdown-menu-trigger" })} className={className} aria-label={label} tabIndex={inRow ? -1 : undefined} data-no-drag onClick={(e) => e.stopPropagation()} onPointerDown={onPointerDown}>
      {icon ?? <MoreHorizontal className="size-4" aria-hidden="true" />}
    </button>
  );
  if (lite) return button;
  if (PHONE) return <ActionSheet label={label} actions={actions} className={className} icon={icon} open={open} onOpenChange={onOpenChange} onPointerDown={onPointerDown} keepFocus={keepFocus} />;
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
      <Hint text={inRow ? <>{hint}<kbd>⌃↵</kbd></> : hint}>
        <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent ref={more} className={CONTENT} align={align} sideOffset={4} collisionPadding={8} onCloseAutoFocus={(e) => (hoverOnly && !keepFocus && focusRow(e, self.current), closed(e, keepFocus, self.current?.closest<HTMLElement>("[data-menu-row]")))} onClick={(e) => e.stopPropagation()} onKeyDown={keepKeysIn}>
        <Later>{() => <Items kit={DROPDOWN} list={listOf(actions)} later={later} pick={pick} top stop />}</Later>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** On the iPhone, a row that deletes asks first (Tyler 2026-12-01, D398): the row opens a step
 *  with the one red row that does it, as an iOS menu's Delete does, since no toast offers Undo there. The Mac
 *  keeps the row as it is: its toast and ⌘Z are the way back. */
export const askFirst = (a: MenuAction, sure: string): MenuAction => (PHONE ? { ...a, run: () => {}, sub: [{ id: `${a.id}-sure`, label: sure, danger: true, run: a.run }] } : a);

/** On the phone the ⋯ menu is one bottom sheet that steps through (D155; Cult UI's family drawer, Apple's
 *  action sheets): the actions as 44pt rows, each with its icon as in the Mac's menus (menu-icons.ts), and a submenu ("Skills") swaps into the same sheet behind a
 *  back row, the sheet's height easing between the two, instead of a menu over a menu. Shortcuts stay off
 *  it. A pick closes the sheet and runs; a `keep` tick stays. Swipe down, a tap outside or Esc closes it. */
function ActionSheet({ label, actions, className, icon, open: controlled, onOpenChange, onPointerDown, keepFocus }: { label: string; actions: Actions; className: string; icon?: ReactNode; open?: boolean; onOpenChange?: (open: boolean) => void; onPointerDown?: (e: PointerEvent<HTMLButtonElement>) => void; keepFocus?: boolean }) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  // The press that opens it keeps focus where it is (a note's text under the keyboard bar), as Radix's
  // trigger does; an owner that preventDefault()s the press keeps it from opening (the drag handle).
  // Kept on the mouse-down, never the pointer-down: WebKit sends no click after a touch whose pointer-down
  // was prevented, so on the phone the tap did nothing.
  const held = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [stepId, setStepId] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  const show = (on: boolean) => {
    setOwn(on);
    if (!on) setStepId(null);
    onOpenChange?.(on);
  };
  const close = () => show(false);
  /** Esc: back a step, or closed. */
  const dismiss = useRef(() => {});
  /** An action was picked: focus doesn't go back to a field the sheet put the keyboard away from. */
  const picked = useRef(false);
  useSwipeDown(box, close, open);
  useEffect(() => {
    if (!open) return;
    picked.current = false;
    const was = document.activeElement as HTMLElement | null;
    // A touch usually leaves focus on the page. Give VoiceOver a way back to what opened the sheet.
    const back = was && was !== document.body ? was : trigger.current;
    // A sheet opened over a field being typed puts the keyboard away, as Mail and Notes do, or iOS leaves
    // it up over the sheet (F53). The draft stays; dismissing the sheet gives the field its focus back.
    const typing = !keepFocus && !!was && (was.isContentEditable || was.matches("input, textarea"));
    if (typing) was.blur();
    // A frame later: the sheet's own trap is in place by then and has paused the one around the page (Review's).
    // Focused at once, that trap, which doesn't hold the portaled sheet, took focus back to the answer field.
    const raf = requestAnimationFrame(() => {
      if (!box.current?.contains(document.activeElement)) box.current?.focus();
    });
    // Esc with focus not yet in the sheet (that frame, or a tap on the dimmed page) is still the sheet's (F61).
    const esc = (e: KeyboardEvent) => {
      // A layer of its own (the sheet's, or one opened over it) keeps its key.
      if (e.key !== "Escape" || e.defaultPrevented || (e.target as HTMLElement | null)?.closest?.('[aria-modal="true"]')) return;
      e.stopPropagation();
      dismiss.current();
    };
    // Take a page Escape before it reaches the Reader's window listener. Two handlers
    // on window both run even when the first stops propagation.
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("keydown", esc);
      cancelAnimationFrame(raf);
      if (!keepFocus && !(typing && picked.current)) back?.focus();
    };
  }, [open, keepFocus]);
  // Swapping steps removes the focused row. Enter on Back, then return to the row that opened this step.
  const previous = useRef<string | null>(null);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = stepId;
    const rows = inner.current;
    if (!open || !rows) return setHeight(undefined);
    // Dynamic Type can turn the top row into two while the sheet is open. Keep the whole
    // scrollable list inside the animated step, or its last actions end up clipped.
    const measure = () => setHeight(rows.offsetHeight);
    measure();
    const observer = new window.ResizeObserver(measure);
    observer.observe(rows);
    if (stepId) rows.querySelector<HTMLButtonElement>(".sheet-back")?.focus();
    else if (from) Array.from(rows.querySelectorAll("button")).find(b => b.dataset.step === from)?.focus();
    return () => observer.disconnect();
  }, [open, stepId]);
  const list = open ? listOf(actions) : [];
  const step = stepId ? list.find((a) => a.id === stepId) : undefined;
  const rows = step?.sub ?? list;
  const quick = rows.filter((a) => a.sheetQuick);
  dismiss.current = () => (step ? setStepId(null) : close());
  const pick = (a: MenuAction) => {
    if (a.sub) return setStepId(a.id);
    if (a.keep) return a.run();
    picked.current = true;
    close();
    setTimeout(a.run, 0);
  };
  return (
    <>
      <button ref={trigger} className={className} aria-label={label} aria-haspopup="dialog" aria-expanded={open} data-no-drag onClick={(e) => (e.stopPropagation(), held.current || show(true))} onPointerDown={(e) => { onPointerDown?.(e); held.current = e.defaultPrevented; }} onMouseDown={(e) => e.preventDefault()}>
        {icon ?? <MoreHorizontal className="size-4" aria-hidden="true" />}
      </button>
      {open && sheetLayer(
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && letDown(box.current, close)}>
          <Trap>
            <div ref={box} className="panel sheet action-sheet" role="dialog" aria-modal="true" aria-label={step?.label ?? label} tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); dismiss.current(); } }}>
              <div className="sheet-steps" style={{ height }}>
                <div ref={inner} key={step?.id ?? "top"} className="pick-list">
                  {step && (
                    <button className="pick-row sheet-back" aria-label={`Back to ${label}`} onClick={() => setStepId(null)}>
                      <CaretLeft size={12} weight="bold" aria-hidden="true" />
                      <span className="name">{step.label}</span>
                    </button>
                  )}
                  {quick.length > 0 && (
                    <div className="sheet-quick" role="group" aria-label={quick[0]!.sheetHeading}>
                      {quick.map((a) => (
                        <button key={a.id} className="pick-row" aria-label={a.label} onClick={() => pick(a)}>
                          <Glyph a={a} />
                          <span className="name">{a.sheetQuick}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {rows.filter((a) => !a.sheetQuick).map((a) => (
                    <Fragment key={a.id}>
                      {a.sheetHeading && <h2 className="sheet-heading">{a.sheetHeading}</h2>}
                      {a.divider && !step && <div className="sheet-sep" role="separator" />}
                      <button className={`pick-row${a.danger ? " danger" : ""}`} data-step={a.sub ? a.id : undefined} role={a.checked === undefined ? undefined : "checkbox"} aria-checked={a.checked} onClick={() => pick(a)}>
                        {/* A row that ticks shows its tick, at the top too (the pick bar's Skills opens on the skills themselves). */}
                        {step || a.checked !== undefined ? <span className="menu-tick">{a.checked && <Tick />}</span> : <Glyph a={a} />}
                        {(step || a.checked !== undefined) && a.icon}
                        <span className="name">{a.label}</span>
                        {a.count !== undefined && <span className="filter-n">{a.count}</span>}
                        {a.sub && <CaretRight className="menu-caret" size={11} weight="bold" aria-hidden="true" />}
                      </button>
                    </Fragment>
                  ))}
                </div>
              </div>
            </div>
          </Trap>
        </div>
      )}
    </>
  );
}
