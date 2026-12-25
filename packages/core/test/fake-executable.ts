import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, isAbsolute, join } from "node:path";

// Fresh executables can take seconds to start on macOS. Use one read-only program per
// command in this suite. A hard link can make the Mac report another name in argv[1].
// Each case puts its private data directory first on PATH, even through a different link.
export function fakeExecutable(source: string) {
  const root = mkdtempSync(join(tmpdir(), "ore-fake-executable-"));
  return {
    link(path: string) {
      if (!isAbsolute(path) || path.includes(delimiter)) throw new Error("A test command needs one absolute PATH entry.");
      const file = join(root, basename(path));
      if (!existsSync(file)) writeFileSync(file, source, { mode: 0o555 });
      symlinkSync(file, path);
      if (Bun.which(basename(path), { PATH: dirname(path) }) !== path) throw new Error("Test command missing from its private PATH.");
    },
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}
