// A Worker for library-worker.test.ts only: the `Library` Durable Object and R2 as Cloudflare runs them, reached without a
// session (which needs Apple), each test naming its own library in `x-library`. Never deployed.
import { Library } from "../../src/worker.ts";

export { Library };

interface Env {
  LIBRARY: DurableObjectNamespace<Library>;
}

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const lib = env.LIBRARY.getByName(req.headers.get("x-library") ?? "test");
    return lib.fetch(new Request(`http://library${url.pathname}${url.search}`, { method: req.method, headers: req.headers, body: req.body }));
  },
} satisfies ExportedHandler<Env>;
