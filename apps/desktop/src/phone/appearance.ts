// Light and dark on the iPhone (D311): the look sets the window's own style, for the clock, the keyboard and iOS's
// sheets, so the web view can't see which mode the iPhone is in; Appearance.swift reads it from the screen.
// Asked at launch, on each return to the app and every two seconds while Ore shows (iOS switches at sunset, or from
// Control Center, with Ore open; once a minute left the page a minute behind, F410).
import { invoke, isTauri } from "@tauri-apps/api/core";
import { onTheme, setSystemDark, themeShown } from "../theme";

/** `call`: the app's commands (a test passes its own). Returns how to stop following: the app never does, a test
 * must, or its question fires inside whichever test runs next (F886). */
export function followAppearance(call: typeof invoke = invoke, inApp = isTauri()): () => void {
  if (!inApp) return () => {};
  const light = () => void call<boolean>("system_dark").then(setSystemDark, () => {});
  const ask = () => {
    light();
    // Bold Text (F409): the CSS weighs every weight one step heavier under --bold (dynamic-type.ts). It is set in
    // the Settings app, so a return to Ore is when it can have changed.
    void call<boolean>("bold_text").then((b) => document.documentElement.style.setProperty("--bold", b ? "1" : "0"), () => {});
  };
  ask();
  appBars();
  const themed = onTheme(appBars);
  // Back from the Settings app, iOS's first answer is still the old Bold Text (Codex verify 2026-11-20): ask again a moment later.
  let again: ReturnType<typeof setTimeout> | undefined;
  const back = () => {
    if (document.visibilityState !== "visible") return;
    ask();
    again = setTimeout(ask, 1000);
  };
  document.addEventListener("visibilitychange", back);
  const every = setInterval(() => document.visibilityState === "visible" && light(), 2000);
  return () => {
    themed();
    document.removeEventListener("visibilitychange", back);
    clearTimeout(again);
    clearInterval(every);
  };
}

/** The window's style, and so its clock, for what is under it: dark text over a light page. */
export function lightBars(light: boolean): void {
  if (isTauri()) void invoke("light_bars", { light }).catch(() => {});
}

/** As the app itself is, wherever no page of its own is up. */
export const appBars = () => lightBars(themeShown() === "light");
