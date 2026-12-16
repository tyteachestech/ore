// The release shell stays paired with its bundled CLI (D30, F-new-release-cli).
// Run on the Rust job in release.yml. No Tauri build, real install, login shell or library.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const dir = realpathSync(mkdtempSync(join(tmpdir(), "ore-cli-path-")));
try {
  const cli = resolve(import.meta.dir, "../src-tauri/src/cli.rs");
  // F-new-shell-wait
  writeFileSync(join(dir, "probe.rs"), `
    #[path = ${JSON.stringify(cli)}]
    mod cli;
    fn main() {
        let home = std::env::current_dir().unwrap();
        // Simulate a shell that never finishes. Only a command that may use a third-party binary
        // should ask for its login PATH when there is already a bundled CLI.
        for local in ["ls", "today", "skills", "show", "due", "questions", "tries", "backlinks", "feed", "review", "session"] {
            let _ = cli::for_command(&home, &[local.to_string()], || panic!("waited for PATH on {}", local));
        }
        for external in ["add", "enrich", "grade", "models", "audiobook"] {
            if let Ok((_, path)) = cli::for_command(&home, &[external.to_string()], || "/tools") {
                assert_eq!(path,"/tools");
            }
        }
        match cli::for_command(&home, &["today".into()], || "/tools") {
            Ok((bin, path)) => {
                assert_eq!(path, "");
                let (command, handshake) = cli::command(&bin, &["today".into()]);
                assert_eq!(handshake, bin == home.join("ore-cli") || (cfg!(feature="webdriver") && bin == home.join("Ore.app/Contents/MacOS/ore-cli")));
                let args = command.get_args().collect::<Vec<_>>();
                if handshake { assert_eq!(args, ["--from-app", "today", "--json"]); }
                else { assert_eq!(args, ["today", "--json"]); }
                println!("{}", bin.display())
            },
            Err(_) => std::process::exit(1)
        }
    }
  `);
  const linked = join(dir, ".bun/bin/ore"), bundled = join(dir, "ore-cli"), other = join(dir, "other");
  const candidate = join(dir, "Ore.app/Contents/MacOS/ore-cli");
  mkdirSync(join(dir, "Ore.app/Contents/MacOS"), { recursive: true });
  mkdirSync(join(dir, ".bun/bin"), { recursive: true });
  for (const bin of [linked, bundled, other, candidate]) writeFileSync(bin, "");
  const resolveFrom = (mode: string, flags: string[]) => {
    const bin = join(dir, mode);
    const compile = Bun.spawnSync(["rustc", "--edition=2021", ...flags, "probe.rs", "-o", bin], { cwd: dir });
    assert.equal(compile.exitCode, 0, compile.stderr.toString());
    return (override = other) => {
      const r = Bun.spawnSync([bin], { cwd: dir, env: { HOME: dir, ORE_BIN: override } });
      return r.exitCode === 0 ? r.stdout.toString().trim() : null;
    };
  };
  const release = resolveFrom("release", ["-Cdebug-assertions=no"]);
  const nightly = resolveFrom("nightly", ["-Cdebug-assertions=no", "--cfg", 'feature="webdriver"']);
  const dev = resolveFrom("dev", ["-Cdebug-assertions=yes"]);
  assert.equal(release(), bundled);
  assert.equal(nightly(), other);
  assert.equal(nightly(candidate), candidate); // app:promote checks the actual bundled protocol
  assert.equal(dev(candidate), candidate);
  assert.equal(dev(), other);
  assert.equal(nightly(""), bundled);
  unlinkSync(bundled);
  assert.equal(release(), null);
  assert.equal(dev(""), linked);
  symlinkSync(linked, bundled);
  assert.equal(release(), null);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
