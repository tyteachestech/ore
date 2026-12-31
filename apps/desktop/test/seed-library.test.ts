import { expect, test } from "bun:test";
import { join } from "node:path";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createItem, initLibrary, listItems, readAnnotations, readReviews, recordReview, writeNewCard } from "../../../packages/core/src/index.ts";
import { recordMany } from "../scripts/mock/seed-reviews";
import { TITLES } from "../scripts/mock/intl-text";

// F2086. A second Bun process can trap before its first line.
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

test("the big libraries' reviews are the lines recordReview writes", async () => {
  const day = 86400_000, now = Date.now();
  const lines = async (fast: boolean) => {
    const root = mkdtempSync(join(tmpdir(), "ore-seed-reviews-")), lib = { root };
    try {
      await initLibrary(root);
      const item = await createItem(lib, { type: "article", title: "A source", body: "Words.\n", skills: ["learning"] });
      const cards = ["Why?", "How?"].map((question) => writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question, answer: "So.", rubric: [] }));
      const reviews = ([[90, 0, 3], [80, 1, 1], [79.5, 0, 4], [60, 1, 2], [30, 0, 1], [29, 0, 3]] as const).map(([ago, card, rating]) => ({ card: cards[card]!, rating, now: new Date(now - ago * day) }));
      if (fast) recordMany(lib, reviews);
      else for (const r of reviews) await recordReview(lib, r.card.meta.id, { rating: r.rating, confidence: 2, now: r.now });
      return readReviews(lib).map((r) => ({ ...r, card: cards.findIndex((c) => c.meta.id === r.card) }));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  const slow = await lines(false);
  expect(slow.length).toBe(6);
  expect(await lines(true)).toEqual(slow);
});
