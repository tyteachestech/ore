// The Codex sweep runner and its Mac load guard (retro 2026-11-15: five testers at once froze Tyler's Mac).
import { describe, expect, test } from "bun:test";
import { freePercent, isClaude, isTylers, parsePs, refusal, testers, toStop, type Proc } from "../scripts/mac-load";
import { alone, codexCommand, copyLibrary, fill, next, pickPorts, portFree, seedLabel, type Tester } from "../scripts/sweep";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const proc = (pid: number, ppid: number, command: string, cwd?: string, pgid = pid): Proc => ({ pid, ppid, pgid, command, cwd });

describe("mac load", () => {
  test("reads free memory from memory_pressure", () => {
    expect(freePercent("The system has 38654705664 (2359296 pages with a page size of 16384).\nSystem-wide memory free percentage: 80%\n")).toBe(80);
    expect(freePercent("garbage")).toBeNull();
  });

  test("a Codex wrapper and the binary it starts count as one tester", () => {
    const ps = [
      proc(10, 1, "node /usr/local/bin/codex exec -m gpt-6-astra prompt"),
      proc(11, 10, "/x/codex-darwin-arm64/vendor/aarch64-apple-darwin/codex/codex exec -m gpt-6-astra prompt"),
      proc(12, 1, "/x/codex-darwin-arm64/vendor/aarch64-apple-darwin/codex/codex exec other"),
      proc(13, 11, "node codex-out/notes/session.cjs"),
      proc(14, 1, "grep codex exec"),
    ];
    expect(testers(ps)).toBe(2);
  });

  test("the app's own AI calls to Codex are no testers (a real-AI bridge spawns them while a tester runs)", () => {
    const ps = [
      proc(10, 1, "/x/codex/codex exec -m gpt-6-astra -c sandbox_workspace_write.network_access=true --sandbox workspace-write -C /wt prompt"),
      proc(20, 1, "/x/codex/codex exec --json --output-schema /tmp/a/schema.json -o /tmp/a/last-message.json --skip-git-repo-check -s read-only -C /lib hi"),
      proc(21, 1, "/x/codex/codex --search exec --json --output-schema /tmp/b/schema.json -o /tmp/b/out.json -s read-only -C /lib hi"),
    ];
    expect(testers(ps)).toBe(1);
  });

  // F746: with the app's AI on Codex (ORE_AI=codex), every grade, draft and tutor reply is a `codex exec`; three
  // testers read as up to eight. Canned from `ps -axww -o pid=,ppid=,pgid=,command=` as the Mac prints it.
  test("with the app's AI on Codex, only the testers count, not its grades, drafts and tutor replies", () => {
    const bin = "/opt/homebrew/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/codex/codex";
    const tester = (pid: number, name: string) => [
      `${pid} 900 ${pid} node /opt/homebrew/bin/codex exec -m gpt-6-astra -c model_reasoning_effort=high You are ${name}, a learner.`,
      `${pid + 1} ${pid} ${pid} ${bin} exec -m gpt-6-astra -c model_reasoning_effort=high You are ${name}, a learner.`,
    ];
    const app = (pid: number, ppid: number, args: string) => [
      `${pid} ${ppid} ${ppid} node /opt/homebrew/bin/codex ${args}`,
      `${pid + 1} ${pid} ${ppid} ${bin} ${args}`,
    ];
    const ps = [
      "  900     1   900 bun apps/desktop/scripts/sweep.ts real-use",
      ...tester(1000, "bookworm"), ...tester(2000, "tutor"), ...tester(3000, "feeder"),
      "  4000  1001  1000 bun packages/cli/src/main.ts serve --port 4471",
      // A grade, a draft with web search, a tutor turn picked up again with its prompt piped, under the testers' bridges.
      ...app(4100, 4000, "exec --json --output-schema /var/folders/x/T/ore-codex-a/schema.json -o /var/folders/x/T/ore-codex-a/last-message.json --skip-git-repo-check --ephemeral -s read-only -C /tmp/lib <instructions>"),
      ...app(4200, 4000, "--search exec --json --output-schema /var/folders/x/T/ore-codex-b/schema.json -o /var/folders/x/T/ore-codex-b/last-message.json --skip-git-repo-check -s read-only -C /tmp/lib hi"),
      ...app(4300, 2001, "exec --json --output-schema /var/folders/x/T/ore-codex-c/schema.json -o /var/folders/x/T/ore-codex-c/last-message.json --skip-git-repo-check -s read-only -C /tmp/lib resume 0199a -"),
      "  4400  1001  1000 grep -c codex exec",
    ].join("\n");
    expect(parsePs(ps)).toHaveLength(15);
    expect(testers(parsePs(ps))).toBe(3);
  });

  // Tyler 2026-11-26, after three at once held at 25% free (docs/reviews/2026-11-26-simulated-learner-3x/): three.
  test("refuses on tight memory, three testers, or a run that must go alone", () => {
    expect(refusal(24, 0)).toContain("24%");
    expect(refusal(null, 0)).toContain("Couldn't read");
    expect(refusal(80, 3)).toContain("at most 3");
    expect(refusal(80, 2)).toBeNull();
    expect(refusal(80, 1, true)).toContain("alone");
    expect(refusal(80, 0, true)).toBeNull();
  });

  test("clean leaves a status check from another worktree running when it only mentions the test folder (F1969)", () => {
    const dir = "/u/test run/ore";
    const ps = [
      proc(10, 1, `bun mac-load.ts clean ${dir}`, dir, 10),
      proc(21, 1, `/bin/zsh -lc tail -3 /tmp/report; git -C '${dir}' status`, "/u/other"),
      proc(22, 1, `git -C ${dir} log -1`, "/u/other"),
      proc(23, 1, `bun /u/other/check.ts ${dir}/log`, "/u/other"),
      proc(24, 1, `/opt/homebrew/bin/bun ${dir}/serve.ts`, "/u/other"),
      proc(25, 1, `${dir}/app/ore-cli ls`, "/u/other"),
      proc(26, 1, `bun ${dir}-next/serve.ts`, "/u/other"),
      proc(27, 1, `bun ${dir}/../other/check.ts`, "/u/other"),
      proc(28, 1, `bun -e 'console.log("${dir}")'`, "/u/other"),
      proc(29, 1, `bun run ${dir}/test.ts`, "/u/other"),
    ];
    expect(toStop(ps, dir, 10)).toEqual([24, 25, 29]);
  });

  // F1618
  test("clean stops what a worktree started, never itself, its shells, a Claude session or a sibling folder", () => {
    const dir = "/u/Developer/ore-wt/sweep4";
    const ps = [
      proc(1, 0, "launchd"),
      proc(100, 1, "/bin/zsh", "/u"),
      proc(101, 100, `bun ${dir}/../retro/apps/desktop/scripts/mac-load.ts clean ${dir}`, dir, 101),
      proc(200, 1, "bunx vite --port 1763", `${dir}/apps/desktop`),
      proc(201, 1, `bun ${dir}/codex-out/serve.ts`, "/u"),
      proc(202, 1, "claude --resume", dir),
      proc(207, 1, "/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node --experimental-vm-modules", dir),
      proc(208, 1, "/u/.local/share/uv/tools/activitywatch-mcp-server-py/bin/python /u/.local/bin/activitywatch-mcp-server", dir),
      proc(203, 1, "bun serve.ts", `${dir}2`),
      proc(204, 101, `sh -c pgrep -f ${dir}`, dir, 101),
      proc(205, 1, `bun ${dir}-retry/codex-out/serve.ts`, "/u"),
      proc(206, 1, `codex exec -C ${dir} "read CLAUDE.md first"`, dir),
    ];
    expect(toStop(ps, dir, 101).sort()).toEqual([200, 201, 206]);
    expect(toStop(ps, dir, 101, false).sort()).toEqual([200, 201, 204, 206]);
    expect(isTylers("/u/Developer/ore", "/u")).toBe(true);
    expect(isTylers("/u/Ore/items", "/u")).toBe(true);
    expect(isTylers("/u/Developer/ore/apps", "/u")).toBe(true);
    expect(isTylers("/u/Developer", "/u")).toBe(true);
    expect(isTylers("/u", "/u")).toBe(true);
    expect(isTylers("/u/Developer/ore-wt/sweep4", "/u")).toBe(false);
    expect(isTylers("/u/Developer/ore-wt", "/u")).toBe(false);
  });
});

test("a Claude session is known by its program, not by words in its arguments", () => {
  expect(isClaude("/Users/t/Library/Application Support/Claude/claude-code/2.1/x/claude.app/Contents/MacOS/claude --output-format stream-json")).toBe(true);
  expect(isClaude("claude --resume")).toBe(true);
  expect(isClaude("/Applications/Claude.app/Contents/MacOS/Claude")).toBe(true);
  expect(isClaude("/bin/zsh -c source /Users/t/.claude/shell-snapshots/snapshot-zsh-1.sh && bun test")).toBe(true);
  expect(isClaude("codex exec -C /u/Developer/ore-wt/claude-x read CLAUDE.md")).toBe(false);
});

describe("sweep runner", () => {
  test("ports skip the ones WebKit refuses and the ones in use", () => {
    expect(pickPorts(4, 1719, (p) => p !== 1722)).toEqual([1721, 1724, 1725, 1726]);
  });

  test("a port held on one address only is not free", () => {
    for (const hostname of ["127.0.0.1", "::1"]) {
      let held: ReturnType<typeof Bun.serve>;
      try {
        held = Bun.serve({ port: 0, hostname, fetch: () => new Response() });
      } catch (e) {
        if ((e as { code?: string }).code === "EAFNOSUPPORT") continue; // the cloud has no IPv6
        throw e;
      }
      expect(portFree(held.port!)).toBe(false);
      held.stop(true);
      expect(portFree(held.port!)).toBe(true);
    }
  });

  test("prompts get this run's ports and folders, and other braces stay", () => {
    expect(fill("page {{mac}}, bridge {{bridge}}, {{unknown}}, { a: 1 }", { mac: 1761, bridge: 1762 })).toBe("page 1761, bridge 1762, {{unknown}}, { a: 1 }");
  });

  test("three testers at most, each two minutes after the last, and a big library alone", () => {
    const t = (name: string, extra: Partial<Tester> = {}): Tester => ({ name, seed: "seed", ...extra });
    const big = t("scale", { seed: "big", scale: 5 });
    expect(alone(big)).toBe(true);
    expect(alone(t("settings", { seed: "big" }))).toBe(false);
    expect(alone(t("limits", { seed: "stress" }))).toBe(true);
    expect(next([t("a"), t("b")], [])?.name).toBe("a");
    expect(next([t("d")], [t("a"), t("b"), t("c")])).toBeUndefined();
    // Started together, all three passed the load check before the first had taken its memory (2026-11-26):
    // the next waits until the last has run two minutes, so the check sees what it took.
    expect(next([t("b")], [t("a")], 119_000)).toBeUndefined();
    expect(next([t("b")], [t("a")], 120_000)?.name).toBe("b");
    expect(next([t("c")], [t("a"), t("b")], 120_000)?.name).toBe("c");
    expect(next([big, t("b")], [t("a")])?.name).toBe("b");
    expect(next([big], [])?.name).toBe("scale");
    expect(next([t("b")], [big])).toBeUndefined();
  });
});

// Review of #442 (F360): `cp -R from lib` into a lib left by an earlier run made lib/<from's name>.
describe("a tester from a library folder (F360)", () => {
  test("its library is a copy of the folder, even where an earlier run left one", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-sweep-"));
    const from = join(dir, "old-ore");
    mkdirSync(from);
    writeFileSync(join(from, "skills.yaml"), "ai: claude\n");
    const lib = join(dir, "lib");
    await copyLibrary(from, lib);
    await copyLibrary(from, lib);
    expect(existsSync(join(lib, "skills.yaml"))).toBe(true);
    expect(existsSync(join(lib, "old-ore"))).toBe(false);
  });
  test("is said as its folder, with no seed or scale", () => {
    expect(seedLabel({ name: "old", seed: "seed", scale: 5, from: "libs/old" })).toBe("from libs/old");
    expect(seedLabel({ name: "big", seed: "big", scale: 5 })).toBe("seed big ×5");
  });
});

test("a sweep names its own model and Codex settings, and its testers stay in the sandbox with none of Tyler's tools", () => {
  expect(codexCommand({}, "/wt").join(" ")).toContain("-m gpt-6.3-astra -c model_reasoning_effort=high");
  const own = codexCommand({ model: "x", model_reasoning_effort: "xhigh", "agents.max": 6 }, "/wt").join(" ");
  expect(own).toContain("-m x -c model_reasoning_effort=xhigh -c agents.max=6");
  expect(own).toContain("--ignore-user-config");
  expect(own).toContain("web_search=disabled");
  expect(own).toContain("--sandbox workspace-write -C /wt");
});
