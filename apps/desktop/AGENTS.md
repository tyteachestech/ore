# Ore desktop app: UI rules

Read with the root `AGENTS.md`. What a screen is for comes first: `docs/design/what-ore-optimizes-for.md`, and a new or redesigned screen checks its "Must-haves" in the PR (pass, fail or n/a, with proof). These apply to every change to the app's screens, Mac and iPhone (`src/phone`). How to look at a change, and why each rule exists: `docs/guides/ui-checks.md`.

## UI quality bar
- **Match the best app that already does it** (Notion, Raindrop, Linear, Raycast, ChatGPT). Name the app and how it behaves there. Before building toward it, audit its behaviour into a tested checklist (`test/notion-parity.test.ts` is the model). Ask Tyler only about clashes with Markdown or the purpose rule, in one list.
- **The mole and his chat copy Notion AI** (Tyler, 2026-12-29, D492, D-new-mole-right): a circle at the bottom right on every screen, a floating chat, a side panel by choice. Before changing either, see how Notion AI does it and check `docs/reviews/2026-12-29-notion-ai-parity.md`; update its row in the same PR.
- **Proven controls.**
  - Radix primitives for popovers, tabs and menus; cmdk for command lists.
  - Icons only from `src/icons.tsx` (MingCute: line for what a control does, solid for what a thing is, D466; a missing one is a row in `scripts/line-icons.ts`). Skill icons only from `src/skill-icon-set.ts` (no emoji).
  - A text field is never a stand-in for a picker, a menu, a colour or a date.
- **Inputs.** Constrain input to valid values, validated in `packages/core` on write. An in-place edit saves on Enter and on a click away; Esc throws it away (D211). One click opens a row, card or link; arrows move and Enter opens.
- **Shortcuts.** A control whose action has a shortcut shows it on hover with `<Hint keys=…>` (`src/Hint.tsx`), never `title=`. A binding with no control goes in `NO_CONTROL` in `test/hints.test.ts`, with why.
- **Style.** Read `docs/design/signature-style.md` (D129) and `DESIGN.md` (tokens, states, "Style rules", "Motion") before style work:
  - one level of boxes, with no line round a raised surface unless a line does a job space can't (D451);
  - smooth, flat shapes in light and dark, never dots, gradients or a loud colour (D467); look at both themes;
  - Geist for the interface (system font for notes), mono only for code and keys (D409), Charter for a source's text;
  - colour only for intents, skills, progress and focus (and the colours he picks for his note text);
  - one `paper` primary per view.

  CI fails on a new style finding (`style-check.ts`, `impeccable-gate.ts`; `--update` accepts one, say why in the PR).
- **Taste calls.** A real one (a new look, or a choice between directions) gets two or three mocks with `scripts/mock/ab.ts` for Tyler to pick. Anything else is built on your best guess and shown to him (Tyler 2026-11-20: waiting on a pick stalls the thread).
- **Motion.** Speeds and curves come only from the motion tokens (D185). A new or changed animation follows `.claude/skills/emil-design-eng`, checked against `.claude/skills/review-animations/STANDARDS.md`. An action he repeats all day never waits on its animation.
- **Look at it before calling it done**, as `docs/guides/ui-checks.md` says:
  - 2× shots and 4× crops of every component changed, in the PR;
  - three libraries: the demo seed, `big` and an empty one;
  - `/break-ui` for worst-case data.

## Checks over every control
- **Every control** (Tyler 2026-11-29): `e2e/controls.ts` runs inside every journey and checks every control on each screen it reaches (tap size, VoiceOver name, focus ring, contrast, words that fit, a press that shows something). A UI bug that a rule over every control could have seen adds that rule there, in the PR that fixes it. Reopen if its `KNOWN` list grows.
- **Every slow action shows its status** (Tyler 2026-12-05). A wait for one screen is `<Working>` where its result lands. A wait he may leave (an add, an audiobook, a reimport) is a `progress` toast, with its bar and Cancel when it can stop. `test/waits.test.ts` lists every slow `ore` call; the sweep's `silent wait` rule fails a press that leaves a call out two seconds with nothing in view.
- **Interaction checklist:** every UI change runs `.claude/skills/interaction-check/SKILL.md` before it is done. When Tyler has to ask for something obvious, add it to its Conventions table in the same PR.
