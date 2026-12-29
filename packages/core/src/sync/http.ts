import { SyncError, TOO_BIG, type Entry, type Old, type Put, type Remote } from "./client.ts";

// The library's log on Ore Sync over HTTPS (packages/cloud/src/library.ts has the routes), signed in with the
// session from Sign in with Apple. Anything but the server's own answers throws, and the sync tries again later.

export { SyncError } from "./client.ts";

/** `device`: this device's id for Ore Sync's silent push (from /sync/devices), sent with its writes so the server
 *  never wakes it for its own. */
export function httpRemote(server: string, session: string, go: typeof fetch = fetch, device?: string): Remote {
  const mine = device ? `&device=${encodeURIComponent(device)}` : "";
  const call = async (path: string, init: RequestInit = {}) => {
    const res = await go(`${server}${path}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${session}` } });
    return res;
  };
  const fail = async (res: Response): Promise<never> => {
    const body = (await res.json().catch(() => ({}))) as { error?: string; refused?: string };
    throw new SyncError(body.refused ?? body.error ?? `Ore Sync answered ${res.status}.`, res.status);
  };
  return {
    async changes(since) {
      const res = await call(`/sync/changes?since=${since}`);
      if (!res.ok) return fail(res);
      return (await res.json()) as { entries: Entry[]; seq: number; log?: string };
    },
    async versions() {
      const res = await call("/sync/versions");
      if (!res.ok) return fail(res);
      return ((await res.json()) as { versions: Old[] }).versions;
    },
    async blob(name) {
      const res = await call(`/sync/blobs/${name}`);
      if (!res.ok) return fail(res);
      return new Uint8Array(await res.arrayBuffer());
    },
    async put(id, base, sealed): Promise<Put> {
      const res = await call(`/sync/files/${id}?base=${base}${mine}`, sealed ? { method: "PUT", body: sealed as Uint8Array<ArrayBuffer>, headers: { "content-type": "application/octet-stream", "content-length": String(sealed.byteLength) } } : { method: "DELETE" });
      const body = (await res.json().catch(() => ({}))) as { entry?: Entry; current?: Entry; refused?: string; error?: string };
      if (res.ok && body.entry) return { ok: true, entry: body.entry };
      if (res.status === 409 && body.current) return { ok: false, current: body.current };
      if (res.status === 507 && body.refused) return { ok: false, refused: body.refused };
      if (res.status === 429 && body.error) return { ok: false, refused: body.error, wait: true };
      // Cloudflare's own 413 (over its 100 MB) carries none of Ore's words.
      if (res.status === 413) return { ok: false, refused: body.refused ?? TOO_BIG };
      throw new SyncError(body.error ?? `Ore Sync answered ${res.status}.`, res.status);
    },
  };
}
