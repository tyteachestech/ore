import { readFileSync } from "node:fs";

export const RUNNER = "runner: fixed work";
type Budget = { ms: number; open?: string; now?: number };

const positive = (ms: unknown) => typeof ms === "number" && Number.isFinite(ms) && ms > 0;

// A successful comparison must cover some actual work in Ore. Measuring the
// runner alone, or comparing milliseconds with NaN, would let any build pass.
export function readLimits<K extends "baseline" | "budgets">(path: string, kind: K): Record<string, K extends "baseline" ? number : Budget> {
  const limits = JSON.parse(readFileSync(path, "utf8"));
  if (!limits || typeof limits !== "object" || Array.isArray(limits) || !Object.keys(limits).some((key) => key !== RUNNER))
    throw new Error(`No timed steps in ${path}`);
  for (const name of Object.keys(limits)) {
    const limit = limits[name];
    const valid = kind === "baseline" ? positive(limit) : positive(limit?.ms)
      && (limit.now === undefined || positive(limit.now)) && (limit.open === undefined || typeof limit.open === "string");
    if (!valid) throw new Error(`Invalid ${kind} for ${name} in ${path}`);
  }
  return limits;
}
