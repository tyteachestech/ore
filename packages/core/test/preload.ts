// Each test's time limit, preloaded for every `bun test` (bunfig.toml). Bun's own default is 5 s, which measured how
// busy the machine was, not the test: a test that starts the `ore` CLI five times, or adds its first PDF cold, took
// 1 to 3 s alone and ran past 5 s on a Mac running three testers or a CI runner at full load (F348, F575: both
// reproduced by running twelve copies of the intake tests beside them). A test that hangs still fails, at 30 s.
// In Bun 1.4.4 and 1.4.5 a plain `bun test` keeps this limit only for the first file. Parallel runs keep it for all.
// `bun run test` passes the limit itself, and a test that can take seconds names its own.
// Reopen if a run of the whole suite gets slow because a hanging test now waits 30 s to fail.
import { setDefaultTimeout } from "bun:test";

setDefaultTimeout(30_000);

// Turndown picks its HTML parser once at import. Load it as the CLI does, before
// an editor test installs a happy-dom window and changes how tables parse (F1422).
import "turndown";
