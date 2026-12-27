// Light or dark for the whole app: as the Mac or iPhone is, unless he picked one.
const dark = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : undefined;
const show = () => {
  let pick: string | null = null;
  try { pick = localStorage.getItem("ore.theme"); } catch { /* as the system is */ }
  document.documentElement.dataset.theme = pick === "light" || pick === "dark" ? pick : dark?.matches === false ? "light" : "dark";
};
show();
dark?.addEventListener("change", show);
