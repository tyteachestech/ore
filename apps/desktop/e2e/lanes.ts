// ORE_E2E_LANES=2: a run's journeys shared between that many processes side by side, each with its own library, ports
// and browsers. One lane keeps two of a runner's four cores busy, so two cost each journey about a tenth more time and
// halve the runners a push takes: with sixteen runners a push, the next one waited in line for them (2026-12-25).
import { build } from "./built";

export async function lanes(n: number): Promise<number> {
  const done = await build();
  const [part, parts] = (process.env.ORE_E2E_SHARD ?? "1/1").split("/").map(Number) as [number, number];
  const codes = await Promise.all(Array.from({ length: n }, (_, i) => {
    const port = Number(process.env.ORE_E2E_PORT ?? 1450) + i * 10;
    const lane = Bun.spawn(["bun", ...process.argv.slice(1)], {
      env: { ...process.env, ORE_E2E_LANES: "", ORE_E2E_SHARD: `${(part - 1) * n + i + 1}/${parts * n}`, ORE_E2E_PORT: `${port}`, ORE_E2E_MOCK_PORT: `${port + 1}`, ORE_E2E_PHONE_PORT: `${port + 2}`, ORE_PHONE_CACHE: `node_modules/.vite-phone${i ? `-${i + 1}` : ""}` },
      stdout: "inherit",
      stderr: "inherit",
    });
    return lane.exited;
  }));
  done();
  return codes.some((c) => c !== 0) ? 1 : 0;
}
