// Reads a MingCute icon (Apache-2.0, github.com/Richard9394/MingCute; its notice is src/MINGCUTE-LICENSE) from the
// mingcute_icon package: the ink of `<file>.svg` as one path on a 24 grid. The UI icons (line-icons.ts beside this)
// and the skill icons (vite.config.ts) both come through here.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../node_modules/mingcute_icon/svg/", import.meta.url));
let files: Map<string, string> | undefined;

export function ink(file: string): string {
  files ??= new Map(readdirSync(ROOT).flatMap((c) => readdirSync(ROOT + c).map((f) => [f, `${ROOT}${c}/${f}`] as const)));
  const path = files.get(`${file}.svg`);
  if (!path) throw new Error(`no MingCute icon ${file}`);
  // The ink is the path(s) in MingCute's colour; the other path is its 24-grid frame.
  const d = [...readFileSync(path, "utf8").matchAll(/<path[^>]*?fill="#09244[bB]"[^>]*?\sd="([^"]+)"/g)].map((m) => m[1]);
  if (!d.length) throw new Error(`${file}: no ink`);
  return d.join(" ");
}
