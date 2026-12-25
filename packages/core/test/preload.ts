// Each test's time limit, preloaded for every `bun test` (bunfig.toml). Bun's own default is 5 s, which measured how
// busy the machine was, not the test: a test that starts the `ore` CLI five times, or adds its first PDF cold, took
// 1 to 3 s alone and ran past 5 s on a Mac running three testers or a CI runner at full load (F348, F575: both
// reproduced by running twelve copies of the intake tests beside them). A test that hangs still fails, at 30 s.
// Reopen if a run of the whole suite gets slow because a hanging test now waits 30 s to fail.
import { setDefaultTimeout } from "bun:test";
import { tmpdir } from "node:os";
import { delimiter, resolve } from "node:path";

// Tests put their simulated commands first on PATH. A relative folder stops
// working as soon as a child changes directory. A colon splits the PATH entry.
process.env.TMPDIR = resolve(tmpdir());
if (process.env.TMPDIR.includes(delimiter)) throw new Error("Choose a TMPDIR without a PATH separator before running tests.");

setDefaultTimeout(30_000);

// Turndown picks its HTML parser once at import. Load it as the CLI does, before
// an editor test installs a happy-dom window and changes how tables parse (F1422).
import "turndown";
