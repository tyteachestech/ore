# Ore

A Mac learning app that turns what you read into things you remember. Capture anything (articles, PDFs, EPUBs, YouTube, notes), read it in a calm reader, highlight what matters, answer a few AI-written questions, and do AI-drafted exercises on a spaced schedule (FSRS). Every design choice is checked against learning science; the evidence lives in [`docs/research/`](docs/research/).

![The reader: prequestions at the top, highlights in the text, the source note on the right](docs/images/reader.png)

**The core promise:** whatever you learn from comes in whole. Articles, YouTube and other video, podcasts, every kind of PDF, EPUB books, slides, documents and screenshots all import as robustly as Ore can make them, into one format built for learning: the content's own title and outline, its images, tables, math and code, and timestamps for anything that plays. If something can't come in, Ore says why and what to do instead, and never saves half of it.

It's a personal, single-user tool built by Tyler, mostly with Claude Code. On the Mac it runs locally, with no accounts or API keys: your library is a folder of plain files (`~/Ore`), and AI runs through the `claude` or `codex` CLI you're already signed in to. An iPhone app reads the same library through iCloud Drive or Ore Sync, and Ore Cloud, an optional hosted server ([D355](docs/DECISIONS.md)), imports sources and runs AI when no Mac is at hand or no AI plan is.

## Try it in 5 minutes

You need a Mac with Apple Silicon (M1 or later, macOS 13 or newer) and a paid Claude plan (Pro or Max) or a ChatGPT plan for the AI parts.

1. **Install Ore.** Download `Ore-<version>.dmg` from the [latest release](https://github.com/tyteachestech/ore/releases/latest), open it, and drag Ore into Applications.
2. **Open it.** Double-click Ore in Applications. If macOS says it can't check Ore for malware, click Done, open System Settings › Privacy & Security, scroll down and click **Open Anyway** next to Ore, then enter your Mac password. You only do this once.
3. **Give it an AI.** Open Terminal (press ⌘ Space, type Terminal, press Return), paste this line and press Return:
   ```
   curl -fsSL https://claude.ai/install.sh | bash
   ```
   Then type `claude`, press Return, and sign in with your Claude account in the browser window it opens. Close Terminal when it says you're signed in. (Using ChatGPT instead: install [Codex](https://github.com/openai/codex), sign in, and pick Codex in Ore's Settings › AI.)
4. **Add 5 sources.** In Ore press ⌘N, paste a link to an article or a YouTube video, and press Return. Do it 5 times, or drop PDFs, EPUBs, Word files or slides onto the window. Each one lands in **To read**, and after a few seconds the AI adds a few questions to think about before you read it.
5. **Read one and mark a key point.** Open a source, select a sentence worth remembering, and pick **Key point**. When you reach the end, press ⇧⌘Return to finish it: write what you remember and answer its questions. The AI then writes exercises from your highlights, in about a minute.
6. **Do a review.** Press ⌘R. Type an answer, draw one or do both. Saying how sure you are is optional. Choose **Check** for text or **Compare** if you drew anything. Then rate how it went (1 Again to 4 Easy). Ore brings it back just before you'd forget it.

Your library is the folder `Ore` in your home folder: plain files you own. Nothing leaves your Mac except what the AI reads to help you.

## The loop

1. **Capture.** Paste a URL or drop a file. AI drafts 2 to 4 broad *prequestions* and tags the source with your skills.
2. **Read.** Try the prequestions first, then read. Select text to highlight it, and mark it a Key point, a Question or Try it if you want, with an optional note.
3. **Finish.** The source blurs; you write what you remember, then answer each prequestion and check it against the passages it came from.
4. **Review.** Exercises from your highlights and notes come back on an FSRS schedule. Both kinds are typed: a Fact on one line, checked by code; an Explain checked against its key points by AI. You always set the rating.
5. **Grow.** Each skill shows its *strength* as gems: one cut gem per memory you'd still recall three weeks out. No streaks, XP or leaderboards.

Glossary: [`GLOSSARY.md`](GLOSSARY.md).

## Running it

Requirements: macOS, [Bun](https://bun.sh) at the version in `.bun-version` (1.4.4, the one CI uses), and for the desktop app [Rust and the Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/). For the AI features, the [`claude`](https://code.claude.com) or [`codex`](https://github.com/openai/codex) CLI, signed in.

```bash
bun install                     # workspace deps
bun test                        # all tests
bun run typecheck               # tsc strict, whole workspace

cd packages/cli && bun link     # puts `ore` on PATH
ORE_LIBRARY=/tmp/lib ore init   # a scratch library to play with
ore --help                      # every command accepts --json
```

The desktop app, against that scratch library:

```bash
cd apps/desktop
ORE_LIBRARY=/tmp/lib ORE_SYNC_HOME=/tmp/lib/.ore/sync-home ORE_CLOUD_URL=http://127.0.0.1:9 bun run tauri dev
```

`bun run app:build` builds and verifies the Mac bundle locally. Commits, pulls and Nightly leave the everyday apps unchanged. See [promotion and rollback](docs/WORKFLOW.md#promote-the-everyday-mac-build) for the maintainer’s Mac and the pause on physical iPhone installs.

No Mac or no Rust? The UI also runs in a plain browser against a seeded fake library: see [`apps/desktop/scripts/mock/README.md`](apps/desktop/scripts/mock/README.md).

Pick the AI vendor with `ai: claude` or `ai: codex` in the library's `skills.yaml` (or `ORE_AI=codex`). One job (the tutor, checking answers, writing exercises, Ask your library) can run on a different one: Settings › AI › By job.

## Releasing

Push a version tag and GitHub builds the app and attaches `Ore-<version>.dmg` to a release (`.github/workflows/release.yml`): set `version` in `apps/desktop/src-tauri/tauri.conf.json`, then `git tag v0.1.0 && git push origin v0.1.0`. **Actions › release › Run workflow** builds one to try without releasing. The release app carries its own `ore` (a compiled single file, `apps/desktop/scripts/bundle-cli.ts`), so it needs no Bun or checkout. The everyday app requires its own compiled CLI. `tauri dev` can use the linked checkout.

The workflow signs the app and its helper separately, then mounts the disk image read-only and runs the packaged helper against a temporary library. Pull requests use local signatures. Without Apple secrets, a download needs the extra confirmation in step 2.

For Developer ID signing and notarization, configure all six repository secrets in Settings › Secrets and variables › Actions. A partial configuration blocks the release. A version tag or a manual release build with these settings sends the signed disk image to Apple for notarization.

| Secret | What it is |
| --- | --- |
| `APPLE_CERTIFICATE` | Your *Developer ID Application* certificate exported from Keychain Access as a `.p12`, then `base64 -i cert.p12 \| pbcopy` |
| `APPLE_CERTIFICATE_PASSWORD` | The password you gave the `.p12` |
| `APPLE_SIGNING_IDENTITY` | Its name, e.g. `Developer ID Application: Your Name (TEAMID)` (`security find-identity -v -p codesigning`) |
| `APPLE_ID` | The Apple Account email of your developer membership |
| `APPLE_PASSWORD` | An app-specific password for it, made at [account.apple.com](https://account.apple.com) › Sign-In and Security |
| `APPLE_TEAM_ID` | Your 10-character Team ID ([developer.apple.com/account](https://developer.apple.com/account) › Membership details) |

## Repo layout

```
packages/core    domain, storage, ingest, anchoring, scheduling, AI adapter and prompts
packages/cli     the `ore` command-line tool (thin over core)
packages/cloud   Ore Cloud: the optional server for the iPhone's imports and AI (packages/cloud/README.md)
apps/desktop     Tauri 2 + React app; its iPhone screens in src/phone
apps/phone       the iPhone app's shell (Tauri 2 for iOS, its Swift and share extension)
labs/            experiments kept out of the app
skills/ore       Claude Code skill: quizzing and library work from the terminal
docs/            decisions, spec, research, design docs, reviews
```

## Docs

Start with **DECISIONS** (what was decided and why) and **SPEC** (how it's built).

| Doc | What it is |
| --- | --- |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Every settled decision, D1 onward. The source of truth |
| [`docs/SPEC.md`](docs/SPEC.md) | Data model, library layout, CLI, scheduling, AI adapter |
| [`GLOSSARY.md`](GLOSSARY.md) | Glossary: source, highlight, intent, prequestion, finish, skill… |
| [`PRODUCT.md`](PRODUCT.md) · [`DESIGN.md`](DESIGN.md) | Product brief and design system (tokens, components, states) |
| [`AGENTS.md`](AGENTS.md) | Working agreement for AI coding agents: rules, commands, where things are; the UI quality bar and interaction checklist are in [`apps/desktop/AGENTS.md`](apps/desktop/AGENTS.md) |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Reporting a broken import, setting up, and what a pull request needs |
| [`docs/WORKFLOW.md`](docs/WORKFLOW.md) | How the maintainer merges, promotes and rolls back a build |
| [`docs/references.md`](docs/references.md) | Projects worth reading before a major build, with their licenses |

**Research** ([`docs/research/`](docs/research/)): the evidence behind the decisions.

| Doc | Topic |
| --- | --- |
| [`brief-learning-science.md`](docs/research/brief-learning-science.md) | The main evidence brief: retrieval, spacing, feedback, prequestions, motivation, what doesn't work |
| [`brief-ai-tutor.md`](docs/research/brief-ai-tutor.md) | The tutor chat: when AI help helps learning, products and code to borrow, design calls |
| [`skill-strength.md`](docs/research/skill-strength.md) | Which growth metric motivates without gaming (led to D63) |
| [`skill-metrics-motivation.md`](docs/research/skill-metrics-motivation.md) | Round 2: a near goal for strength (led to the gems, D90) |
| [`rewarding.md`](docs/research/rewarding.md) | What makes review rewarding: mechanics and measures in the mining world (led to gem grades and depth, D197) |
| [`brief-notetaking.md`](docs/research/brief-notetaking.md) | Active note-taking, with [evidence](docs/research/brief-notetaking-evidence.md), [practice](docs/research/brief-notetaking-practice.md), and checks against [Ahrens](docs/research/brief-notetaking-check-ahrens.md) and [Fiorella & Mayer](docs/research/brief-notetaking-check-fiorella-mayer.md) |
| [`brief-diagramming.md`](docs/research/brief-diagramming.md) | Learner-made diagrams and maps: [evidence](docs/research/brief-diagramming-evidence.md), [tools](docs/research/brief-diagramming-tools.md) |
| [`brief-landscape.md`](docs/research/brief-landscape.md) | Existing apps (Readwise, Anki, RemNote…) and what to take from them |
| [`brief-tech.md`](docs/research/brief-tech.md) | Stack options: Tauri vs others, FSRS, ingest, local AI |
| [`brief-notionrpg-engram.md`](docs/research/brief-notionrpg-engram.md) · [`brief-notetaking-notionrpg.md`](docs/research/brief-notetaking-notionrpg.md) | Tyler's earlier tools, and what carried over |
| [`tp-learn-reference-map.md`](docs/research/tp-learn-reference-map.md) | Open-source projects studied as references |
| [`brief-exercise-types.md`](docs/research/brief-exercise-types.md) | How an exercise is written: the process, each type, what to avoid (led to D182) |
| [`brief-diagram-editor.md`](docs/research/brief-diagram-editor.md) | Ore's own diagram editor: what the evidence asks of it (led to D103) |
| [`brief-answer-grading.md`](docs/research/brief-answer-grading.md) · [`brief-grading-methods.md`](docs/research/brief-grading-methods.md) | How a typed answer is graded, and the methods raced against today's grader (led to D400) |
| [`brief-conflicting-sources.md`](docs/research/brief-conflicting-sources.md) | Sources in one skill that disagree |
| [`brief-pdf-inline-math.md`](docs/research/brief-pdf-inline-math.md) · [`pdf-boxes-first/`](docs/research/pdf-boxes-first/) | PDFs: formulas inside a line, and finding a page's boxes before reading it (D357) |
| [`ore-cloud-spike.md`](docs/research/ore-cloud-spike.md) | Ore Cloud's first spike: where PDFs are read off the Mac, and YouTube captions on the phone |
| [`gems-pm-review.md`](docs/research/gems-pm-review.md) | A PM-style review loop on the gems design (D90) |
| [`reward-loop-audit.md`](docs/research/reward-loop-audit.md) | The reward loop: an audit of what Ore shows and ranked proposals, with what Tyler decided |

**Design docs** ([`docs/design/`](docs/design/)): proposals Tyler picked from, with the reasoning. Its [index](docs/design/README.md) lists each by area with the decisions it became.

**Reviews** ([`docs/reviews/`](docs/reviews/)): audits, sweeps and tester reports, each a dated file or folder that records the app on that day. Every bug they found is a row in [`findings.md`](docs/reviews/findings.md), with the PR that fixed it and the test that guards it; [`sweeps.md`](docs/reviews/sweeps.md) lists every tester sweep, its angle and what it found.

**Guidebooks** ([`docs/guidebooks/`](docs/guidebooks/)): four evidence-based books the research briefs draw on (Learning Science, Teaching, Gamification, UX and UI Design), each with its paper summaries and source lists.

**Guides**: [`docs/guides/ai-user-testing.md`](docs/guides/ai-user-testing.md) (usability testing with ChatGPT driving the app, retired 2026-11-13) and its [iPhone version](docs/guides/ai-user-testing-iphone.md), the AI evals ([grading](docs/guides/grading-eval.md), [Ask your library](docs/guides/ask-library.md), [tutor](docs/guides/tutor-eval.md), [question quality](docs/guides/question-eval.md), [transcripts](docs/guides/transcript-eval.md)), the [speed bench](docs/guides/bench.md), the [test libraries](docs/guides/test-libraries.md), the [nightly run](docs/guides/nightly.md), [`skills/ore/README.md`](skills/ore/README.md) (the `/ore` Claude Code skill), [`apps/desktop/scripts/mock/README.md`](apps/desktop/scripts/mock/README.md) (the mocked app for screenshots).

## Contributing

A link or file that didn't come in whole is the most useful report: open an issue with the **A source came in broken** form. Setup and what a pull request needs: [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

Ore is free software under the [GNU AGPL v3.0 or later](LICENSE) (D120). You may use, change and share it; a copy you share or run for others must stay open under the same license.

"Ore" and its icon name this project. A fork is welcome but must use another name.
