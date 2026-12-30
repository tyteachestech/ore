// Settings › Ore Cloud's Sync status, Sync now and Note history rows (`SyncActivity` in Settings.tsx), headless,
// in its own process (sync-activity.test.ts): the rows read the history through `read`, given here.
import { strict as assert } from "node:assert";
import { Window } from "happy-dom";
import { act } from "react";

const w = new Window({ width: 900, height: 700 });
w.document.write("<!doctype html><html><body></body></html>");
for (const k of ["window", "document", "EventTarget", "DocumentFragment", "NodeFilter", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "Node", "Element", "MutationObserver", "ResizeObserver", "getComputedStyle", "navigator", "CustomEvent", "Event", "localStorage", "requestAnimationFrame", "cancelAnimationFrame"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
let copied = "";
Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t: string) => void (copied = t) }, configurable: true });
const { createRoot } = await import("react-dom/client");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");
const { SyncActivity } = await import("../../src/Settings");

const host = document.body.appendChild(document.createElement("div"));
const root = createRoot(host);
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
const press = async (text: string) => {
  const b = button(text);
  assert.ok(b, `${text} missing in: ${host.textContent}`);
  await act(async () => b.click());
};
const show = (read: (blob?: string) => Promise<unknown>) => act(async () => root.render(<TooltipProvider><SyncActivity read={read as never} /></TooltipProvider>));
const at = Date.UTC(2026, 11, 12, 9, 30);
const notes = [
  { id: "a", path: "items/2026/spacing-effect-01HZX4QK7M2N8P3R5T6V9W0YAB/notes.md", blob: "b-conflict", at, conflict: true },
  { id: "b", path: "skills/writing/notes.md", blob: "b-plain", at: at - 60_000, conflict: false },
];

const mode = process.argv[2];
if (mode === "status") {
  await show(async () => ({ notes: [], lastComplete: at }));
  assert.match(host.textContent!, new RegExp("Last completed sync " + new Date(at).toLocaleString().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(button("Show"), undefined, "no Note history row with no versions");
  // Sync now asks once, says it is checking, and can't be pressed again until the answer.
  let asked = 0;
  window.addEventListener("ore:sync-request", () => asked++);
  await press("Sync now");
  assert.equal(asked, 1);
  assert.match(host.textContent!, /Checking…/);
  assert.equal(button("Sync now")!.disabled, true);
  await act(async () => void window.dispatchEvent(new window.Event("ore:sync-checked")));
  assert.equal(button("Sync now")!.disabled, false);
  assert.match(host.textContent!, /Last completed sync/);
  // Never synced whole yet.
  await act(async () => root.unmount());
} else if (mode === "never") {
  await show(async () => ({ notes: [] }));
  assert.match(host.textContent!, /No completed sync recorded yet\./);
} else if (mode === "history") {
  const asked: (string | undefined)[] = [];
  await show(async (blob) => (asked.push(blob), blob ? (blob === "b-plain" ? "An earlier draft" : Promise.reject(new Error("gone"))) : { notes, lastComplete: at }));
  await press("Show");
  // Named by its folder without the id, and a version from both devices says so.
  assert.match(host.textContent!, /spacing effect/);
  assert.match(host.textContent!, /Edited on both devices · /);
  assert.match(host.textContent!, /writing/);
  const previews = [...host.querySelectorAll("button")].filter((b) => b.textContent === "Preview");
  assert.equal(previews.length, 2);
  await act(async () => previews[1]!.click());
  const text = host.querySelector<HTMLTextAreaElement>("textarea.note-version");
  assert.equal(text?.value, "An earlier draft");
  assert.equal(text?.readOnly, true, "a preview is read, never typed into");
  await press("Copy text");
  assert.equal(copied, "An earlier draft");
  assert.ok(button("Copied"));
  // A version the server no longer keeps says so, and nothing is shown as its text.
  await act(async () => [...host.querySelectorAll("button")].filter((b) => b.textContent === "Preview")[0]!.click());
  assert.match(host.querySelector('[role="alert"]')!.textContent!, /Couldn’t open this version/);
  assert.equal(host.querySelector("textarea.note-version"), null);
  assert.deepEqual(asked, [undefined, "b-plain", "b-conflict"]);
  await press("Hide");
  assert.equal(button("Preview"), undefined);
} else if (mode === "signed-in") {
  const { CloudAccount } = await import("../../src/Settings");
  const { syncTeller } = await import("../../src/sync-said");
  const tell = syncTeller("this Mac", () => {});
  tell(new Error("Sign in to Ore Cloud first."));
  await act(async () => root.render(<TooltipProvider><CloudAccount /></TooltipProvider>));
  await press("Sign in with Apple");
  assert.ok(button("Sign out"));
  await show(async () => ({ notes: [], lastComplete: at }));
  assert.match(host.textContent!, /Last completed sync/);
  await act(async () => tell({ changed: 0, conflicts: [], pending: true }));
  assert.match(host.textContent!, /Some changes are waiting/);
} else if (mode === "emptied") {
  const { syncAttempt, syncTeller } = await import("../../src/sync-said");
  const tell = syncTeller("this Mac", () => {});
  await show(async () => ({ notes: [], lastComplete: at }));
  assert.equal(button("Delete everywhere…"), undefined);
  await press("Sync now"); // the question then comes from an earlier pass, with this one still to run
  const underWay = syncAttempt(tell);
  await act(async () => tell({ changed: 0, conflicts: [], emptied: [{ folder: "cards", count: 40 }] }));
  assert.ok(button("Put back"));
  const asked: unknown[] = [];
  window.addEventListener("ore:sync-request", (e) => asked.push((e as CustomEvent).detail ?? null));
  await press("Put back");
  assert.equal(button("Put back"), undefined, "answered, the buttons go at once");
  // Answered: however long it takes, the question is not asked again until a sync begun since asks it.
  await act(async () => underWay({ changed: 0, conflicts: [], emptied: [{ folder: "cards", count: 40 }] }));
  assert.doesNotMatch(host.textContent!, /are gone/);
  await act(async () => void window.dispatchEvent(new window.Event("ore:sync-checked")));
  assert.doesNotMatch(host.textContent!, /are gone/);
  assert.equal(button("Put back"), undefined);
  assert.equal(button("Delete everywhere…"), undefined);
  await act(async () => (tell({ changed: 0, conflicts: [], emptied: [{ folder: "cards", count: 40 }] }), void window.dispatchEvent(new window.Event("ore:sync-checked"))));
  assert.match(host.textContent!, /40 exercises are gone/);
  // Deleting asks once more, and says what goes.
  await act(async () => {
    button("Delete everywhere…")!.focus();
    button("Delete everywhere…")!.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as never);
  });
  assert.deepEqual(asked, [{ folders: ["cards"], back: true }]);
  const item = document.querySelector<HTMLElement>('[role="menuitem"]');
  assert.equal(item?.textContent, "Delete 40 exercises");
  await act(async () => item!.click());
  assert.deepEqual(asked[1], { folders: ["cards"], back: undefined });
  await act(async () => (tell({ changed: 0, conflicts: [] }), void window.dispatchEvent(new window.Event("ore:sync-checked"))));
  assert.equal(button("Delete everywhere…"), undefined);
  assert.ok(button("Sync now"));
} else if (mode === "unreadable") {
  let broken = true;
  await show(async () => broken ? JSON.parse("{") : { notes: [], lastComplete: at });
  assert.match(host.textContent!, /Couldn’t read sync history/);
  assert.doesNotMatch(host.textContent!, /unexpected reply/);
  broken = false;
  await act(async () => void window.dispatchEvent(new window.Event("ore:sync-updated")));
  assert.match(host.textContent!, /Last completed sync/);
} else if (mode === "signed-out") {
  await show(async () => Promise.reject(new Error("Sign in to Ore Cloud to sync (Settings › Ore Cloud).")));
  assert.match(host.textContent!, /Sign in to Ore Cloud/);
  assert.doesNotMatch(host.textContent!, /Check your connection/);
} else throw new Error(`unknown mode ${mode}`);
process.exit(0);
