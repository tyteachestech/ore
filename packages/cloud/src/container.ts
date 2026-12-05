import { guarded } from "./guard.ts";
import { importRoute, json, MAX_UPLOAD, reply } from "./handler.ts";
import { isolated } from "./isolate.ts";
import { unsafeTools } from "./server.ts";

/** The import Container on Cloudflare (D402, #550): the Worker sends it an import it has already let in (a
 *  signed-in account, within its limits) and it reads it, each in a process of its own (isolate.ts). It holds
 *  none of the server's secrets and nothing outlives a job: it is started for imports and sleeps between them.
 *  Only the Worker can reach it; Cloudflare gives a Container no address of its own. */

const tools = unsafeTools();
if (tools.length) throw new Error(`Remove ${tools.join(", ")} from the image: it opens links itself, past Ore's guard on private addresses.`);
globalThis.fetch = guarded(globalThis.fetch);

const server = Bun.serve({
  port: Number(process.env.PORT ?? 8080),
  hostname: "0.0.0.0",
  maxRequestBodySize: MAX_UPLOAD + 1,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/import" && req.method === "POST") return importRoute(req, url, async (job) => reply(await isolated(job)));
    // Cloudflare's check that the Container has started, and CI's.
    return json({ ok: true });
  },
});
console.log(`Ore Cloud imports on port ${server.port}`);
