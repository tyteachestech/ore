// The release shell stays paired with its bundled CLI (D30, F-new-release-cli).
// Run on the Rust job in release.yml. No Tauri build, real install, login shell or library.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const dir = realpathSync(mkdtempSync(join(tmpdir(), "ore-cli-path-")));
try {
  const cli = resolve(import.meta.dir, "../src-tauri/src/cli.rs");
  writeFileSync(join(dir, "probe.rs"), `
    #[path = ${JSON.stringify(cli)}]
    mod cli;
    fn main() {
        let home = std::env::current_dir().unwrap();
        match cli::resolve(&home, home.to_str().unwrap()) {
            Ok(bin) => println!("{}", bin.display()),
            Err(_) => std::process::exit(1)
        }
    }
  `);
  const linked = join(dir, ".bun/bin/ore"), bundled = join(dir, "ore-cli"), other = join(dir, "other");
  mkdirSync(join(dir, ".bun/bin"), { recursive: true });
  for (const bin of [linked, bundled, other]) writeFileSync(bin, "");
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
