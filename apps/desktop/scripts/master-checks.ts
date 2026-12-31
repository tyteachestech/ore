import { spawnSync } from "node:child_process";

/** What a speed check exits with when it measured everything and something was too slow. */
export const SLOW = 75;
export const isSlow = (e: unknown) => (e as { status?: number }).status === SLOW;

export type Run = (cmd: string[], opts?: { cwd?: string; env?: NodeJS.ProcessEnv; live?: boolean; timeout?: number }) => string;

export const execute: Run = (cmd, { cwd, env, live, timeout } = {}) => {
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd, env, timeout, encoding: "utf8", stdio: live ? "inherit" : "pipe" });
  if (r.status !== 0) throw Object.assign(new Error(`${cmd.join(" ")} failed. ${r.error?.message ?? r.stderr ?? ""}`.trim()), { status: r.status });
  return (r.stdout ?? "").trim();
};

const repo = "tyteachestech/ore";

/** How GitHub's master compares with a commit: "identical" when it is the newest, "ahead" when master has moved on from it. */
export const masterFrom = (sha: string, run: Run) =>
  run(["gh", "api", "--hostname", "github.com", `repos/${repo}/compare/${sha}...master`, "--jq", ".status"]);

// The PR and the last green run on a moving branch say nothing about this merge.
// Request the latest attempt, including pending or cancelled ones. A successful
// workflow can still contain skipped jobs, so require the jobs themselves.
export function checkMaster(sha: string, run: Run, cloud = false) {
  const gh = (...args: string[]) => JSON.parse(run(["gh", "run", ...args, "--repo", `github.com/${repo}`]));
  const complete = (r?: { status: string; conclusion: string }) => r?.status === "completed" && r.conclusion === "success";
  const checks = {
    "test.yml": ["test", "test (another day)", ...Array.from({ length: 10 }, (_, i) => `e2e (${i + 1}/10)`)],
    "bench.yml": ["bench", "stress (mac)", "stress (phone)"],
    ...(cloud ? { "cloud.yml": ["image"] } : {}),
  };
  for (const [workflow, names] of Object.entries(checks)) {
    const runs = gh("list", "--workflow", workflow, "--branch", "master", "--commit", sha, "--limit", "1", "--json", "databaseId");
    const id = runs?.[0]?.databaseId;
    if (!Number.isSafeInteger(id) || id < 1) throw new Error(`Missing ${workflow} for ${sha}.`);
    const result = gh("view", String(id), "--json", "headSha,headBranch,event,status,conclusion,jobs");
    const events = workflow === "test.yml" ? ["push"] : ["push", "workflow_dispatch", "schedule"];
    if (result?.headSha !== sha || result.headBranch !== "master" || !events.includes(result.event) || !complete(result) || !Array.isArray(result.jobs))
      throw new Error(`${workflow} has not passed on master at ${sha}.`);
    for (const name of names) {
      const jobs = result.jobs.filter((job: { name: string }) => job?.name === name);
      if (jobs.length !== 1 || !complete(jobs[0])) throw new Error(`${workflow} needs a successful ${name} at ${sha}.`);
    }
  }
  // A Mac build may be older than master: its own green runs above prove it, so merges go on while it is checked
  // (they once froze about 12 hours for one promotion, #860). It must still be in master's history. The service both
  // clients share is published from master's tip only.
  const against = masterFrom(sha, run);
  if (against !== "identical" && (cloud || against !== "ahead"))
    throw new Error(cloud ? "Master moved. Check the new candidate before publishing it." : `${sha} is not in master's history.`);
}

/** Whether a commit's own runs on master are going and none has failed: worth building while they finish. A run still in
 *  line may give its place to a newer merge's, so it doesn't count. */
export function underway(sha: string, run: Run) {
  const runs = ["test.yml", "bench.yml"].map((workflow) =>
    JSON.parse(run(["gh", "run", "list", "--workflow", workflow, "--branch", "master", "--commit", sha, "--limit", "1", "--json", "status,conclusion", "--repo", `github.com/${repo}`]))[0] as { status: string; conclusion: string } | undefined);
  return runs.some((r) => r?.status === "in_progress") && runs.every((r) => r?.status === "in_progress" || r?.conclusion === "success");
}

/** The workflow checks the selected SHA again against current master after the image and tests. */
export function checkCloud(candidate: string, checkout: string, run: Run) {
  if (!/^[0-9a-f]{40}$/.test(candidate) || candidate !== checkout)
    throw new Error("Select the full master revision checked out by this workflow.");
  checkMaster(candidate, run, true);
}

if (import.meta.main) checkCloud(process.env.CANDIDATE ?? "", execute(["git", "rev-parse", "HEAD"]), execute);
