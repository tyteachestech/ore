# Building on what exists

Before a major build (a new screen or system, or more than a day's work), look before you write. Most of what Ore needs has been built well somewhere; the job is to find it, take the smallest piece that fits, and say what you took. Tyler, 2026-12-07: threads kept building from scratch what proven projects had already solved.

## How

1. **A library.** What Ore already uses first (`package.json`), then npm and the shadcn registries (the `shadcn` MCP in `.mcp.json`). Adopt or wrap before writing. Before adding one: its license (below), a release in the last 6 months, and real use (downloads, dependents).
2. **Code: how one or two projects below built it.** Clone and read: `git clone --depth 1 <repo> /tmp/ref-<name>`, then `git -C /tmp/ref-<name> log -1 --format=%cs` for its last commit. Read the files for the feature, not the whole app.
3. **Look and flow.** Mobbin (the connector: `search_flows`, `search_screens`) shows how shipped apps look and move; the best-app list in `apps/desktop/CLAUDE.md` names which app to match.
4. **A skill for the process.** `.claude/skills/` first; a new outside skill follows `.claude/skills-licenses/README.md`.

The PR says what it used in one line, `Built on: <project or library>, <what was taken>`, or `Built on: nothing fit, because <reason>`.

## Licenses

Copy code only from MIT, BSD, ISC, Apache-2.0 or MPL-2.0 (per file) sources, keeping their notice. The iPhone app is built from `apps/desktop` and `packages/` and may hold only permissive code (`CLAUDE.md`, D120), so AGPL and GPL projects are read for how they work, never pasted. A project marked "out" below is not read for code at all.

## When a reference hurts

- **Their product calls.** None of these is a learning app. A dense developer tool or a show-every-feed reader breaks the purpose rule here. Ore's rules win over any reference.
- **Their architecture.** Effect, Electron, a sync engine: take the idea, not the framework, unless the feature truly needs it (smallest complete solution).
- **Stale code.** A project stays on this list only while it has a commit in the last 3 months; check when you clone, and drop or mark it here when it fails.
- **Anchoring.** Decide what the learner needs first (`docs/design/daily-session.md`, the research briefs), then look at how others built it.

Reopen this page if the `Built on` line turns into boilerplate, or if Tyler rejects two designs in a row for following a reference too closely.

## The list

Checked 2026-12-07 (license and last push on GitHub). Stars are a rough sign of use, not quality.

| Area | Project | Learn from it | Stack | License |
|---|---|---|---|---|
| Reading, highlights | [Readest](https://github.com/readest/readest) | The closest twin: a reader with highlights, notes, read-aloud and sync, on Mac and iPhone | Tauri 2 + React (Next) | AGPL, ideas only |
| Reading, highlights | [Zotero](https://github.com/zotero/zotero) | PDF annotation, citations, a long-lived library | JS (pdf.js) | AGPL, ideas only |
| Saving, read later | [Karakeep](https://github.com/karakeep-app/karakeep) | Save anything, AI tags, full-text search, phone share sheet | Next.js + React Native | AGPL, ideas only |
| Feeds, reading | [Folo](https://github.com/RSSNext/Folo) | Feeds, AI summaries, Mac and mobile | Electron + React, Expo | AGPL-3.0-only, ideas only |
| Import | [defuddle](https://github.com/kepano/defuddle) | A page's main content as Markdown (Obsidian's web clipper) | TS library | MIT |
| Notes, editor | [Milkdown](https://github.com/Milkdown/milkdown) | Ours already; its examples and plugins | TS library | MIT |
| Notes, editor | [BlockSuite](https://github.com/toeverything/blocksuite) | Block editing, Notion-style blocks | TS library | MPL-2.0 |
| Notes, editor | [SiYuan](https://github.com/siyuan-note/siyuan) | Local-first Markdown notes, blocks, backlinks | TS + Go | AGPL, ideas only |
| Diagrams | [Excalidraw](https://github.com/excalidraw/excalidraw) | Canvas editing, selection, undo | React | MIT |
| Review | [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | Ours already; its tests and edge cases | TS library | MIT |
| Review | [Anki](https://github.com/ankitects/anki) | Review edge cases, scheduling at scale | Rust + Svelte | AGPL, ideas only |
| AI chat, agents | [T3 Code](https://github.com/pingdotgg/t3code) | Agent chat, settings search, long-run status, phone | Electron + React | MIT |
| AI chat, agents | [OpenBot](https://github.com/CopilotKit/OpenBot) | Agent UI, generative UI | React | MIT |
| AI chat, agents | [assistant-ui](https://github.com/assistant-ui/assistant-ui) | Chat primitives: streaming, retries, branches | React library | MIT |
| AI chat, agents | [Jan](https://github.com/janhq/jan) | AI chat in Tauri, model settings, local-first | Tauri + React | Apache-2.0 |
| Mac app polish | [Ardia](https://github.com/ardia-browser/ardia) | A calm Mac window: pinned tiles, a tinted frame, the page as cards (D-new-ardia-look) | Chromium, Rust (GPUI) | GPL-3.0 as shipped, ideas only |
| Mac app polish | [Yaak](https://github.com/mountain-loop/yaak) | A polished Tauri Mac app: settings, toasts, ⌘K, updates | Tauri 2 + React | MIT |
| Sync, encryption | [Notesnook](https://github.com/streetwriters/notesnook) | End-to-end encrypted sync of notes, conflicts | Electron + React, React Native | GPL-3.0, ideas only |
| Sync, encryption | [Standard Notes](https://github.com/standardnotes/app) | End-to-end encrypted sync, key handling | React | AGPL, ideas only |
| Files, sync | [Spacedrive](https://github.com/spacedriveapp/spacedrive) | A library of files across devices | Rust + React | Apache-2.0 |

Left out, and why: Outline (Business Source License), Open WebUI, LobeHub, Anytype and AFFiNE (licenses of their own beyond open source), GitButler (Functional Source License), Omnivore (the product shut down in 2024), foliate-js (no commit since May 2026; Readest keeps its own copy), Logseq (Clojure, far from our stack).
