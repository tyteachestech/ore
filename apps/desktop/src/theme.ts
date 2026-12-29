import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useSyncExternalStore } from "react";
import { load, save } from "./util";

/** Light or dark for the whole app: as the Mac or iPhone is (Auto), or always one. */
export const THEMES = [
  { id: "auto", label: "Auto" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
] as const;
export type Theme = (typeof THEMES)[number]["id"];

const PHONE = import.meta.env?.VITE_PHONE === "1";
const device = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : undefined;
const listeners = new Set<() => void>();

const saved = load("ore.theme");
let theme: Theme = THEMES.find((t) => t.id === saved)?.id ?? "auto";
/** False on the first run of an Ore that has a light look: nothing was picked, or offered, before it. */
export const offered = saved !== null;
// The iPhone app's own window overrides what the page is told, so there the app asks iOS instead (phone/appearance.ts);
// until it answers, the first frame is drawn as the last one was.
let systemDark = PHONE && load("ore.system") ? load("ore.system") === "dark" : (device?.matches ?? true);

/** Auto resolved to Light or Dark. */
export const themeShown = (): "dark" | "light" => (theme === "auto" ? (systemDark ? "dark" : "light") : theme);

function paint() {
  if (typeof document !== "undefined") document.documentElement.dataset.theme = themeShown();
}
paint();
if (!offered) save("ore.theme", theme);

/** The Mac window's own parts (its buttons, menus and the ground behind the page) in the look he picked. */
function paintWindow() {
  if (PHONE || !isTauri()) return;
  const w = getCurrentWindow();
  void w.setTheme(theme === "auto" ? null : theme).catch(() => {});
  if (w.label === "main") void w.setBackgroundColor(themeShown() === "light" ? "#f1f1f3" : "#0a0a0c").catch(() => {});
}
if (theme !== "auto") paintWindow();

function changed() {
  paint();
  paintWindow();
  listeners.forEach((l) => l());
}

export function setTheme(next: Theme) {
  theme = next;
  save("ore.theme", next);
  changed();
}
// Picked in the main window while the quick quiz's waits behind it, or the other way round.
if (typeof addEventListener === "function")
  addEventListener("storage", (e: StorageEvent) => {
    const next = e.key === "ore.theme" && THEMES.find((t) => t.id === e.newValue);
    if (!next || next.id === theme) return;
    theme = next.id;
    changed();
  });

/** The device's own mode came in or changed. */
export function setSystemDark(dark: boolean) {
  if (PHONE) save("ore.system", dark ? "dark" : "light");
  if (dark === systemDark) return;
  systemDark = dark;
  changed();
}
if (!(PHONE && isTauri())) device?.addEventListener?.("change", (e) => setSystemDark(e.matches));

/** `heard` runs on every change, after the page has its new colours. */
export function onTheme(heard: () => void): () => void {
  listeners.add(heard);
  return () => void listeners.delete(heard);
}
export const useTheme = (): Theme => useSyncExternalStore(onTheme, () => theme);
