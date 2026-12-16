import { expect, test } from "bun:test";
import { join } from "node:path";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { listItems, readAnnotations } from "../../../packages/core/src/index.ts";
import { TITLES } from "../scripts/mock/intl-text";

// F-new-seed-startup. A second Bun process can trap before its first line.
// The international seed also creates the entire ordinary library.
test("the journeys can prepare their recordings, image and highlights without starting Bun again", () => {
  const tmp = mkdtempSync(join(tmpdir(), "ore-seed-check-"));
  const root = join(tmp, "library");
  try {
    writeFileSync(join(tmp, "bun"), '#!/bin/sh\necho "extra Bun process for $2" >&2\nexit 133\n', { mode: 0o755 });
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, "../scripts/mock/seed-intl.ts"), root], {
      env: { ...process.env, PATH: `${tmp}:${process.env.PATH}`, TMPDIR: tmp, ORE_LIBRARY: root, ORE_NO_ENRICH: "1" },
    });
    if (result.exitCode !== 0) throw new Error(result.stderr.toString());
    const items = listItems({ root });
    const marks = items.flatMap(item => readAnnotations(item));
    expect(marks).toContainEqual(expect.objectContaining({ exact: "the memory gets stronger", intent: "keep" }));
    expect(marks).toContainEqual(expect.objectContaining({ exact: "this is called the hypercorrection effect", note: "Does this hold for kids?" }));
    const episode = items.find(item => item.meta.title === TITLES.podcast)!;
    expect(readAnnotations(episode)).toContainEqual(expect.objectContaining({ exact: "لأننا لم نحاول استرجاعه", note: "جرّب هذا غدًا ✅" }));
    expect(items.find(item => item.meta.title === TITLES.photo)?.body).toContain("思い出すことは");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 30_000);
