import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { dots } from "./src/dots";
import { FIXES } from "./src/skill-icon-fixes";
import { boldFontWeights, scaleFontSizes } from "./src/phone/dynamic-type";

// Skill icons (D157) on the UI icons' 16-pixel grid (D129), each pixel a round dot (2026-11-08): each MingCute icon of
// src/skill-icon-set.ts as redrawn by scripts/pixel-skill-icons.ts, or by hand in src/skill-icon-fixes.ts, served as
// /mingcute-px/<name>.svg in dev and written into the build.
const pixelSvg = (rows: readonly string[]) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="${dots(rows)}"/></svg>`;
let pixelCache: Record<string, string> | undefined;
function pixelIcons(): Record<string, string> {
  if (pixelCache) return pixelCache;
  const auto: Record<string, string[]> = JSON.parse(readFileSync(new URL("./src/skill-icons.json", import.meta.url), "utf8"));
  const out: Record<string, string> = {};
  for (const [name, hex] of Object.entries(auto))
    out[name] = pixelSvg(FIXES[name] ?? hex.map((h) => parseInt(h, 16).toString(2).padStart(16, "0").replace(/1/g, "#").replace(/0/g, ".")));
  return (pixelCache = out);
}
// pdf.js's image decoders (packages/core/src/ingest/pdf-data.ts) as files with their URL, as the CMaps are: Vite would
// otherwise load a .wasm import as a WebAssembly module, which pdf.js fetches itself.
const pdfWasm: Plugin = {
  name: "ore-pdf-wasm",
  enforce: "pre",
  load(id) {
    if (!/pdfjs-dist\/wasm\/[\w-]+\.wasm$/.test(id)) return;
    if (this.meta.watchMode) return `export default ${JSON.stringify(`/@fs${id}`)};`;
    const ref = this.emitFile({ type: "asset", name: id.split("/").pop(), source: readFileSync(id) });
    return `export default import.meta.ROLLUP_FILE_URL_${ref};`;
  },
};

const pixelSkillIcons: Plugin = {
  name: "pixel-skill-icons",
  configureServer(server) {
    server.middlewares.use("/mingcute-px", (req, res, next) => {
      const svg = pixelIcons()[decodeURIComponent(req.url ?? "").replace(/^\//, "").replace(/\.svg$/, "")];
      if (!svg) return next();
      res.setHeader("Content-Type", "image/svg+xml");
      res.end(svg);
    });
  },
  generateBundle() {
    for (const [name, svg] of Object.entries(pixelIcons())) this.emitFile({ type: "asset", fileName: `mingcute-px/${name}.svg`, source: svg });
  },
};

// pdf.js imports these by filename from its wasmUrl when a web view can't run the Wasm decoder.
const pdfDecoders = ["jbig2", "openjpeg"];
const pdfFallbacks = new Map(pdfDecoders.map((decoder) => {
  const name = `${decoder}_nowasm_fallback.js`;
  return [name, createRequire(import.meta.url).resolve(`pdfjs-dist/wasm/${name}`)];
}));
const pdfDecoderFallbacks: Plugin = {
  name: "pdf-decoder-fallbacks",
  configureServer(server) {
    server.middlewares.use("/pdf-decoders", (req, res, next) => {
      const file = pdfFallbacks.get((req.url ?? "").slice(1));
      if (!file) return next();
      res.setHeader("Content-Type", "text/javascript");
      res.end(readFileSync(file));
    });
  },
  generateBundle() {
    for (const [name, file] of pdfFallbacks) {
      this.emitFile({ type: "asset", fileName: `pdf-decoders/${name}`, source: readFileSync(file) });
    }
  },
};

// The iPhone build (ORE_PHONE=1, apps/phone): the same UI with the core running inside the app
// (src/phone/core.ts), so the Node and Bun modules the core imports get phone stand-ins.
const PHONE = process.env.ORE_PHONE === "1";
const BUILD = process.argv.includes("build");
// The iPhone's text size (F70, src/phone/dynamic-type.ts): the app's own CSS sizes its text times --type, and
// weighs it one step heavier under Bold Text (--bold, F409).
const dynamicType: Plugin = {
  name: "dynamic-type",
  enforce: "pre",
  transform(code, id) {
    if (!/src\/(styles|retro)\.css($|\?)/.test(id)) return;
    return { code: scaleFontSizes(boldFontWeights(code)), map: null };
  },
};
// The shadcn trial: the app's own stylesheets sit in the `legacy` cascade layer (declared in src/index.css), under
// Tailwind's utilities, so a screen moved to shadcn components and utility classes wins over the old rules.
const legacyLayer: Plugin = {
  name: "legacy-layer",
  transform(code, id) {
    if (!/src\/(styles|retro|home)\.css($|\?)/.test(id) || id.includes("?inline")) return;
    return { code: `@layer legacy {\n${code}\n}`, map: null };
  },
};
const phone = (f: string) => fileURLToPath(new URL(`./src/phone/${f}`, import.meta.url));
const phoneAliases = [
  // The CLI's command table (src/phone/core.ts), aliased so only the iPhone build bundles the core.
  { find: /^ore-commands$/, replacement: fileURLToPath(new URL("../../packages/cli/src/commands.ts", import.meta.url)) },
  { find: /^(node:)?fs$/, replacement: phone("fs.ts") },
  { find: /^(node:)?path$/, replacement: createRequire(import.meta.url).resolve("path-browserify") },
  { find: /^(node:)?os$/, replacement: phone("os.ts") },
  { find: /^(node:)?(util|child_process|crypto)$/, replacement: phone("node.ts") },
  { find: /^bun:sqlite$/, replacement: phone("sqlite.ts") },
  { find: /^@tauri-apps\/api\/core$/, replacement: phone("tauri-core.ts") },
  // The FSRS optimizer is a native module; `ore optimize` stays on the Mac.
  { find: /^@open-spaced-repetition\/binding$/, replacement: phone("node.ts") },
];

// The phone's library in a browser (the e2e journeys, `vite` at phone size): the text files of ORE_PHONE_LIBRARY
// (a demo library, or a copy of his), served as /library.json. Binaries (PDFs, audio, the index, git) stay behind,
// named with null as the phone's folder listing names them (`unread`); thumbnails go as data URLs. The iPhone app reads Ore's iCloud Drive folder instead (src/phone/fs.ts), so its
// build ships no library unless ORE_PHONE_LIBRARY is set.
const phoneLibrary: Plugin = {
  name: "phone-library",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => html.replace("/src/main.tsx", "/src/phone/start.ts"),
  },
  configureServer(server) {
    server.middlewares.use("/library.json", (_req, res) => res.end(JSON.stringify(snapshot())));
    // A source's own files (its images, audio, PDF) for a browser standing in for the phone, as the shell's asset
    // protocol serves them from the folder: the e2e journeys point convertFileSrc here.
    server.middlewares.use("/library-file", (req, res) => {
      const rel = decodeURIComponent((req.url ?? "").split("?")[0]!).replace(/^\/lib\//, "");
      const root = process.env.ORE_PHONE_LIBRARY!;
      const file = join(root, rel);
      if (rel.split("/").includes("..") || !existsSync(file)) return void ((res.statusCode = 404), res.end());
      const type: Record<string, string> = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", pdf: "application/pdf", wav: "audio/wav", m4a: "audio/mp4", mp3: "audio/mpeg" };
      const ext = file.split(".").pop()!.toLowerCase();
      if (type[ext]) res.setHeader("content-type", type[ext]);
      // WebKit seeks in a recording with a single byte range. A 200 with the whole file instead
      // of the requested part stops playback in the Linux WebKit used for the phone journeys.
      const { size } = statSync(file);
      res.setHeader("Accept-Ranges", "bytes");
      const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
      let start = 0, end = size - 1;
      if (range && (range[1] || range[2])) {
        start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
        if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
        if (start > end) {
          res.writeHead(416, { "Content-Range": `bytes */${size}` });
          return void res.end();
        }
        res.statusCode = 206;
        res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
      }
      res.setHeader("Content-Length", end - start + 1);
      if (!size || req.method === "HEAD") return void res.end();
      const stream = createReadStream(file, { start, end });
      res.on("close", () => stream.destroy());
      stream.on("error", () => res.destroy()).pipe(res);
    });
  },
  generateBundle() {
    if (process.env.ORE_PHONE_LIBRARY) this.emitFile({ type: "asset", fileName: "library.json", source: JSON.stringify(snapshot()) });
  },
};
function snapshot(): Record<string, string | null> {
  const root = process.env.ORE_PHONE_LIBRARY;
  if (!root) throw new Error("ORE_PHONE_LIBRARY: the library folder to put on the phone");
  const out: Record<string, string | null> = {};
  const walk = (dir: string) => {
    for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!e.name.startsWith(".")) walk(rel);
      } else if (/\.(md|ya?ml|jsonl?|excalidraw|vtt)$/.test(e.name)) out[rel] = readFileSync(join(root, rel), "utf8");
      // A source's picture (D77), small by design (480px): it goes along as a data URL so lists show it.
      else if (/^(thumbnail|course-cover)\.(jpe?g|png|webp|gif)$/.test(e.name))
        out[rel] = `data:image/${e.name.split(".")[1]!.replace("jpg", "jpeg")};base64,${readFileSync(join(root, rel)).toString("base64")}`;
      else if (!e.name.startsWith(".")) out[rel] = null;
    }
  };
  walk("");
  return out;
}

// The core imports its prompts, the library's AGENTS.md and its Swift helpers as text (`with { type: "text" }`),
// which Bun understands and Vite doesn't.
const textImports: Plugin = {
  name: "text-imports",
  enforce: "pre",
  load(id) {
    if (!/\.(md|swift)$/.test(id)) return;
    return { code: `export default ${JSON.stringify(readFileSync(id, "utf8"))};`, moduleType: "js" };
  },
};

// The ambience radio's sounds (D254): ElevenLabs output may ship inside the app but not as loose files in this public
// repo, so they live on his Mac, in ~/Library/Application Support/Ore/sounds (ORE_SOUNDS overrides; the e2e journeys
// point it at their own tones). Served as /sounds/<id>.mp3 in dev and written into the build when they are there;
// a channel with no file says so in the app.
const SOUNDS = process.env.ORE_SOUNDS ?? join(homedir(), "Library/Application Support/Ore/sounds");
// The `fx-` ones are Review's sounds and the `vo-` ones the mole's voice (src/sfx.ts): the iPhone build carries
// those and leaves the radio's loops, which it has no player for.
const FX_IDS = [...["tap", "right", "missed", "goal", "cart", "pop", "done"].map((id) => `fx-${id}`), ...["cheer", "happy", "proud", "surprised", "curious"].map((id) => `vo-${id}`)];
const SOUND_IDS = [...(PHONE ? [] : ["cave", "rain", "lamp", "deep", "focus"]), ...FX_IDS];
const soundFile = (id: string) => join(SOUNDS, `${id}.mp3`);
const ambienceSounds: Plugin = {
  name: "ambience-sounds",
  // Review's sounds ask only for the files that are here (src/sfx.ts): a build without them asks for none.
  config: () => ({ define: { __ORE_FX__: JSON.stringify(FX_IDS.filter((id) => existsSync(soundFile(id))).map((id) => id.slice(3))) } }),
  configureServer(server) {
    server.middlewares.use("/sounds", (req, res, next) => {
      const id = (req.url ?? "").split("?")[0]!.replace(/^\//, "").replace(/\.mp3$/, "");
      if (!SOUND_IDS.includes(id) || !existsSync(soundFile(id))) return next();
      res.setHeader("Content-Type", "audio/mpeg");
      res.end(readFileSync(soundFile(id)));
    });
  },
  generateBundle() {
    for (const id of SOUND_IDS) if (existsSync(soundFile(id))) this.emitFile({ type: "asset", fileName: `sounds/${id}.mp3`, source: readFileSync(soundFile(id)) });
  },
};

// Tauri expects a fixed dev port and no screen clearing (it prints its own logs).
// The icon picker's icons ship with the app, so it works offline: the pixel skill icons (pixelSkillIcons, D157).
export default defineConfig({
  // The CMaps the core's PDF reader carries (packages/core/src/ingest/pdf-cmaps.ts): files the phone fetches.
  assetsInclude: ["**/*.bcmap"],
  resolve: {
    alias: [
      // Bun's compiler embeds the decoders through the file import. Vite serves their URLs to the same loader.
      ...pdfDecoders.map((name) => {
        const file = `pdfjs-dist/wasm/${name}.wasm`;
        return { find: file, replacement: `${file}?url` };
      }),
      ...(PHONE ? phoneAliases : []),
      { find: /^@\//, replacement: fileURLToPath(new URL("./src/", import.meta.url)) },
    ],
  },
  plugins: [
    pdfWasm,
    react(),
    pixelSkillIcons,
    pdfDecoderFallbacks,
    ambienceSounds,
    ...(PHONE ? [dynamicType] : []),
    legacyLayer,
    tailwindcss(),
    ...(PHONE ? [phoneLibrary, textImports] : []),
  ],
  clearScreen: false,
  // Imported only by the lazy diagram chunk: found late, Vite would re-bundle and reload the page the
  // first time a diagram opens in dev (it lost the reader in the e2e diagram journey on a fresh checkout).
  // Named here so the dev server bundles them at start: one found later (a lazy chunk's) reloads the page mid-use.
  optimizeDeps: { include: ["react-dom/server", "react-colorful", "pdfjs-dist/legacy/build/pdf.mjs", "@diceui/pptx"], rolldownOptions: { external: PHONE ? [] : ["ore-commands"] } },
  // Its own cache of bundled dependencies, so the phone build and the Mac one can run side by side (the e2e phone journeys).
  cacheDir: PHONE ? "node_modules/.vite-phone" : undefined,
  server: { port: 1420, strictPort: true, host: PHONE ? true : undefined, watch: { ignored: ["**/src-tauri/**"] } },
  // Fonts stay files: one inlined as data: is refused by the release CSP's font-src 'self' (KaTeX_Size3 was), and
  // the dev server, which has no CSP, never shows it (e2e/release-check.ts does).
  build: { target: "safari17", outDir: PHONE ? "dist-phone" : "dist", assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf|eot)$/.test(file) ? false : undefined) },
  ...(PHONE && {
    define: {
      "import.meta.env.VITE_PHONE": JSON.stringify("1"),
      "import.meta.env.VITE_PHONE_PREVIEW": JSON.stringify(!BUILD && !!process.env.ORE_PHONE_LIBRARY),
      global: "globalThis",
      // A build inlines process.env as {}; read it at run time from src/phone/env.ts instead. (Dev leaves it alone.)
      ...(BUILD && { "process.env": "globalThis.process.env" }),
    },
  }),
});
