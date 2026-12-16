// The server's image is built from a handful of copied files, not the whole repo. `bun install` needs every
// file the root package.json names, so a path left out breaks the build and the deploy (F1214).
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const pkg = JSON.parse(read("package.json")) as { patchedDependencies?: Record<string, string> };
const needed = [...new Set(Object.values(pkg.patchedDependencies ?? {}).map((p) => p.split("/")[0]!))];

test("the cloud image carries every file bun install needs (patches)", () => {
  expect(needed.length).toBeGreaterThan(0);
  const copied = read("packages/cloud/deploy/Dockerfile").split("\n").filter((l) => l.startsWith("COPY ")).map((l) => l.split(/\s+/)[1]);
  for (const p of needed) expect(copied).toContain(p);
});

// F-new-ci-cloud-image-pull. Run the build step with a stand-in for Docker so
// neither the machine's registry credentials nor a running daemon are needed.
test("the cloud image build leaves the runner’s Docker login out of its public pull", () => {
  const workflow = Bun.YAML.parse(read(".github/workflows/cloud.yml")) as { jobs: { image: { steps: { run?: string }[] } } };
  const build = workflow.jobs.image.steps.find(step => step.run?.includes("packages/cloud/deploy/Dockerfile"))?.run;
  expect(build).toBeDefined();
  const dir = mkdtempSync(join(tmpdir(), "ore image "));
  try {
    const config = join(dir, "config.json");
    writeFileSync(config, "{}");
    const result = Bun.spawnSync(["/bin/sh", "-ec", `
      docker() {
        test "$1" = build
        test -d "$DOCKER_CONFIG"
        test -z "$(ls -A "$DOCKER_CONFIG")"
        echo "$DOCKER_CONFIG"
      }
      ${build}
    `], { env: { PATH: "/usr/bin:/bin", RUNNER_TEMP: dir, DOCKER_CONFIG: dir } });
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString().trim()).toStartWith(dir + "/");
    expect(readFileSync(config, "utf8")).toBe("{}");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Cloudflare builds the import Container from that image, and the Worker talks to it on the port it listens on", () => {
  const config = read("packages/cloud/wrangler.jsonc");
  expect(config).toContain('"image": "./deploy/Dockerfile"');
  const docker = read("packages/cloud/deploy/Dockerfile");
  const port = docker.match(/^ENV PORT=(\d+)$/m)![1];
  expect(docker).toMatch(/^CMD \["bun", "packages\/cloud\/src\/container.ts"\]$/m);
  expect(read("packages/cloud/src/worker.ts")).toContain(`defaultPort = ${port};`);
});

test("the cloud image runs the Bun in .bun-version, the one CI and the Mac use", () => {
  const want = read(".bun-version").trim();
  expect(read("packages/cloud/deploy/Dockerfile")).toMatch(new RegExp(`^FROM oven/bun:${want.replaceAll(".", "\\.")}-slim@sha256:`, "m"));
});
