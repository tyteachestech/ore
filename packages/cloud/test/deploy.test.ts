// The server's image is built from a handful of copied files, not the whole repo. `bun install` needs every
// file the root package.json names, so a path left out breaks the build and the deploy (F-new-cloud-image-patches).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const pkg = JSON.parse(read("package.json")) as { patchedDependencies?: Record<string, string> };
const needed = [...new Set(Object.values(pkg.patchedDependencies ?? {}).map((p) => p.split("/")[0]!))];

test("the cloud image and deploy.sh carry every file bun install needs (patches)", () => {
  expect(needed.length).toBeGreaterThan(0);
  const copied = read("packages/cloud/deploy/Dockerfile").split("\n").filter((l) => l.startsWith("COPY ")).map((l) => l.split(/\s+/)[1]);
  const archived = read("packages/cloud/deploy/deploy.sh").match(/git archive HEAD ([^|]+)\|/)![1]!.trim().split(/\s+/);
  for (const p of needed) {
    expect(copied).toContain(p);
    expect(archived).toContain(p);
  }
});

test("the cloud image runs the Bun in .bun-version, the one CI and the Mac use", () => {
  const want = read(".bun-version").trim();
  expect(read("packages/cloud/deploy/Dockerfile")).toMatch(new RegExp(`^FROM oven/bun:${want.replaceAll(".", "\\.")}-slim@sha256:`, "m"));
});
