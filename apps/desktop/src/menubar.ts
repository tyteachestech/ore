import { useEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { ownsUndo } from "./history";
import { BINDINGS, comboOf, IN_REVIEW, useKeymap, type Combo, type CommandEvent, type KeyId } from "./keys";

// The Mac menu bar (Apple's apps, Things): every command with its shortcut, built from the keymap
// so a rebinding updates the menu too, and found by name from Help ▸ Search. A menu click replays
// the binding as a keydown, so it runs exactly the handler the shortcut runs. When a shortcut
// reaches both the page and the menu (macOS offers it to the menu when the page did not
// preventDefault), the second of the two is dropped.

type Item = KeyId | "-" | `@${string}`; // a binding, a separator, or a standard macOS item
type Spec = { title: string; role?: "window" | "help"; when?: "reader" | "review"; items: Item[] };

const MENUS: Spec[] = [
  { title: "Ore", items: ["@about", "-", "settings", "-", "@services", "-", "@hide", "@hide_others", "@show_all", "-", "@quit"] },
  { title: "File", items: ["add", "file", "-", "reveal", "link", "path", "original", "-", "@close_window"] },
  { title: "Edit", items: ["undo", "redo", "-", "@cut", "@copy", "@paste", "@select_all", "-", "filter"] },
  { title: "View", items: ["palette", "sidebar", "side-panel", "notes", "collected", "questions", "-", "@fullscreen"] },
  { title: "Go", items: ["home", "go-feed", "go-toread", "go-done", "-", "nav-back", "nav-forward", "-", "lesson-prev", "lesson-next"] },
  { title: "Source", when: "reader", items: ["finish-source", "section", "look-up", "listen", "rename", "pin", "archive"] },
  { title: "Review", items: ["review", "quick-quiz", "-", "hint", "no-idea", "in-head", "later", "edit-card", "retire-card", "ask", "bad-version"] },
  { title: "Window", role: "window", items: ["@minimize", "@maximize"] },
  { title: "Help", role: "help", items: ["shortcuts"] },
];

// Review's own commands (IN_REVIEW) only work in Review; the rest of that menu works everywhere.

/** Menu wording, where the keymap's label is written for the shortcuts sheet (sentence case, with what the key does
 *  after a colon or in brackets): a Mac menu item is in title case and says only its name, and Go's items drop "Go to"
 *  as Finder's do (F756). `menubar.test.ts` holds every item to it. */
const LABEL: Partial<Record<KeyId, string>> = {
  settings: "Settings…",
  add: "Add Source…",
  file: "Open File…",
  link: "Copy Link to Original",
  path: "Copy Path",
  original: "Open Original",
  filter: "Find…",
  palette: "Command Palette…",
  collected: "Collected",
  questions: "Your Questions",
  home: "Home",
  "go-feed": "Feed",
  "go-toread": "To Read",
  "go-done": "Done",
  "nav-back": "Back",
  "nav-forward": "Forward",
  "lesson-prev": "Previous Lesson",
  "lesson-next": "Next Lesson",
  "finish-source": "Finish Source",
  section: "Recall This Chapter…",
  "look-up": "Look Up Word",
  rename: "Rename Source…",
  archive: "Archive Source",
  review: "Start Review",
  "quick-quiz": "Quick Quiz",
  "no-idea": "No Idea",
  hint: "Hint",
  "in-head": "Answered in My Head",
  later: "Later",
  "edit-card": "Edit Exercise…",
  "retire-card": "Retire Exercise",
  ask: "Ask About This Exercise…",
  "bad-version": "Show the Original Exercise",
  shortcuts: "Keyboard Shortcuts",
};

const binding = (id: KeyId) => BINDINGS.find((b) => b.id === id)!;

/** A menu shows a shortcut only when it has ⌘, ⌃ or ⌥: a plain letter as a menu key would fire
 * while he types. System-wide shortcuts are left off too, or one press would run them twice. */
function accel(id: KeyId, combo: Combo): string | null {
  if (!/(Ctrl|Alt|Meta)\+/.test(combo) || ("system" in binding(id) && binding(id).system)) return null;
  return combo.replace("Meta", "Super");
}

/** `sound`: the open source has sound of its own (a video or a recording), where Listen does nothing. */
/** What still works with Settings open: it keeps every other key to itself (App's `onKey`), and a menu click runs as its key. */
const OVER_SETTINGS: ReadonlySet<string> = new Set<KeyId>(["settings", "palette", "shortcuts", "undo", "redo"]);

/** The What to review picker keeps every key (App's `onKey` leaves on `asking`). */
const OVER_PICKER: ReadonlySet<string> = new Set<KeyId>(["undo", "redo"]);

/** `settings`: Settings is open, where most commands do nothing. `picking`: so is What to review. */
export type Where = { reader: boolean; review: boolean; settings?: boolean; picking?: boolean; sound?: boolean; sidebar?: boolean; panel?: boolean; note?: boolean; pinned?: boolean; listening?: boolean; canBack?: boolean; canForward?: boolean; prevLesson?: boolean; nextLesson?: boolean };

export function menuSpec(keymap: Record<KeyId, Combo>, where: Where) {
  const actions: Partial<Record<KeyId, string>> = {
    sidebar: where.sidebar ? "Hide Sidebar" : "Show Sidebar",
    "side-panel": where.panel ? "Hide Side Panel" : "Show Side Panel",
    notes: where.note ? "Hide Note" : "Show Note",
    listen: where.listening ? "Stop Listening" : "Listen",
    pin: where.pinned ? "Unpin Source" : "Pin Source",
  };
  const go: Partial<Record<KeyId, boolean | undefined>> = {
    "nav-back": where.canBack, "nav-forward": where.canForward,
    "lesson-prev": where.prevLesson, "lesson-next": where.nextLesson,
  };
  return MENUS.map((m) => ({
    title: m.title,
    role: m.role ?? null,
    items: m.items.map((it) => {
      if (it === "-") return { predef: "separator" };
      if (it.startsWith("@")) return { predef: it.slice(1) };
      const id = it as KeyId;
      const silent = "scope" in binding(id) && binding(id).scope === "silent";
      // The quick quiz routes navigation to main and does not know its history.
      const enabled = (go[id] === undefined || (go[id] && !where.review)) && (IN_REVIEW.has(id) ? where.review : m.when ? where[m.when] && !where.review : true) && !(silent && where.sound) && (!where.settings || OVER_SETTINGS.has(id)) && (!where.picking || OVER_PICKER.has(id));
      return { id: `ore:${id}`, label: actions[id] ?? LABEL[id] ?? binding(id).label, accel: accel(id, keymap[id]), enabled };
    }),
  }));
}

export function setMenu(keymap: Record<KeyId, Combo>, where: Where) {
  void invoke("set_app_menu", { menus: menuSpec(keymap, where) }).catch(() => {});
}

const KEY: Record<string, string> = { BracketLeft: "[", BracketRight: "]", Comma: ",", Slash: "/", Quote: "'", Backspace: "Backspace", Enter: "Enter", Space: " " };

/** The keydown a combo stands for, as the page's handlers read it (they match on `code`). */
export function keydownFor(combo: Combo): KeyboardEvent {
  const parts = combo.split("+");
  const code = parts.pop()!;
  const key = KEY[code] ?? (code.startsWith("Arrow") ? code : code.replace(/^(Key|Digit)/, "").toLowerCase());
  return new KeyboardEvent("keydown", {
    code, key, bubbles: true, cancelable: true,
    metaKey: parts.includes("Meta"), ctrlKey: parts.includes("Ctrl"), altKey: parts.includes("Alt"), shiftKey: parts.includes("Shift"),
  });
}

// One key press can arrive as both a keydown and a menu click, within a few milliseconds.
const SAME_PRESS = 120;
let lastKey: { combo: Combo; at: number } | null = null;
let lastMenu: { combo: Combo; at: number } | null = null;

let composing = false;
if (typeof window !== "undefined") {
  // The Mac can send the menu accelerator separately from the composing key.
  window.addEventListener("compositionstart", () => { composing = true; }, true);
  window.addEventListener("compositionend", () => { composing = false; }, true);
  window.addEventListener("blur", () => { composing = false; });
  window.addEventListener(
    "keydown",
    (e) => {
      if (!e.isTrusted) return;
      // A field taken off the page mid-composition never sends its end here: a plain key shows it is over.
      if (!e.isComposing && e.keyCode !== 229) composing = false;
      const combo = comboOf(e);
      if (!combo) return;
      if (lastMenu?.combo === combo && e.timeStamp - lastMenu.at < SAME_PRESS) {
        lastMenu = null;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      lastKey = { combo, at: e.timeStamp };
    },
    true,
  );
}

/* A plain text field undoes its own typing (`ownsUndo`): Edit ▸ Undo is ours (so a click reaches the
 * app history, D82), and macOS's own item, which a field's typing undo hangs on, is gone from the menu. */

/** Runs a menu click as its shortcut, unless the same key press already reached the page. */
export function runMenu(id: KeyId, keymap: Record<KeyId, Combo>, now = performance.now()) {
  if (composing) return;
  // ⌘Z in a field reaches the menu too (the page left it alone), so it is never dropped as a repeat.
  if ((id === "undo" || id === "redo") && ownsUndo(document.activeElement)) {
    document.execCommand(id);
    return;
  }
  const combo = keymap[id];
  if (lastKey?.combo === combo && now - lastKey.at < SAME_PRESS) {
    lastKey = null;
    return;
  }
  lastMenu = { combo, at: now };
  // A field ignores plain-key shortcuts, so those go to the page; ⌘, ⌃ and ⌥ ones work where he is.
  const global = "global" in binding(id) && binding(id).global;
  const e: CommandEvent = keydownFor(combo);
  e.command = id; // with no keys the handler matches the command; with keys, never one its own can't meet
  // Notes and answer drawings each keep their own history.
  const active = document.activeElement as HTMLElement | null;
  const here = global || ((id === "undo" || id === "redo") && (active?.isContentEditable || active?.closest("[data-answer-drawing]")));
  ((here && document.activeElement) || document.body).dispatchEvent(e);
}

/** This window's own `listen`: the plain one hears a click sent to any window, so the hidden quick quiz heard
 *  the main window's, sent it back to the main window as "not mine", heard that one too, and so on without end
 *  (F801: a review started from the menu started again each time he left it). */
export function listenMenu(keymap: () => Record<KeyId, Combo>, quick = false, win: Pick<ReturnType<typeof getCurrentWindow>, "listen"> = getCurrentWindow()) {
  return win.listen<string>("menu", (e) => {
    const id = e.payload.replace(/^ore:/, "") as KeyId;
    if (!BINDINGS.some((b) => b.id === id)) return;
    // App navigation still opens main; Review commands and history belong to this quiz.
    if (quick && !IN_REVIEW.has(id) && id !== "undo" && id !== "redo") {
      void invoke("menu_main", { id: e.payload }).catch(() => {});
    } else runMenu(id, keymap());
  });
}

/** Each webview owns its commands and republishes its menu when it becomes the key window.
 * The native setter checks focus too, so a background refresh cannot replace the active menu. */
export function useMenu(where: Where, quick = false) {
  const keys = useKeymap();
  const current = useRef({ keys, where });
  current.current = { keys, where };
  useEffect(() => setMenu(keys, where), [keys, where.reader, where.review, where.settings, where.picking, where.sound, where.sidebar, where.panel, where.note, where.listening, where.pinned, where.canBack, where.canForward, where.prevLesson, where.nextLesson]);
  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    const menu = listenMenu(() => current.current.keys, quick);
    const focus = getCurrentWindow().onFocusChanged(({ payload }) => {
      if (payload) setMenu(current.current.keys, current.current.where);
    });
    return () => { for (const p of [menu, focus]) void p.then((un) => un()); };
  }, [quick]);
}
