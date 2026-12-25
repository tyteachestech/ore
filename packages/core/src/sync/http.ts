import { MAX_FILE, MAX_REPLACEMENT_FILES, SyncError, TOO_BIG, type Entry, type Old, type Rejected, type Remote } from "./client.ts";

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
  const write = (path: string, sealed: Uint8Array | null) =>
    call(path + mine, sealed ? { method: "PUT", body: sealed as Uint8Array<ArrayBuffer>, headers: { "content-type": "application/octet-stream", "content-length": String(sealed.byteLength) } } : { method: "DELETE" });
  const rejected = async (res: Response): Promise<Rejected> => {
    const body = (await res.json().catch(() => ({}))) as { current?: Entry; refused?: string; room?: true; error?: string };
    if (res.status === 409 && body.current) return { ok: false, current: body.current };
    if (res.status === 507 && body.refused) return { ok: false, refused: body.refused, ...(body.room === true && { room: true }) };
    // Cloudflare's own 413 (over its 100 MB) carries none of Ore's words.
    if (res.status === 413) return { ok: false, refused: body.refused ?? TOO_BIG };
    throw new SyncError(body.error ?? `Ore Sync answered ${res.status}.`, res.status);
  };
  return {
    async changes(since) {
      const res = await call(`/sync/changes?since=${since}`);
      if (!res.ok) return fail(res);
      return (await res.json()) as Awaited<ReturnType<Remote["changes"]>>;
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
    async put(id, base, sealed) {
      const res = await write(`/sync/files/${id}?base=${base}`, sealed);
      if (!res.ok) return rejected(res);
      const { entry } = (await res.json()) as { entry: Entry };
      if (!entry) throw new SyncError("Ore Sync didn’t confirm the file. Sync again.", res.status);
      return { ok: true, entry };
    },
    async replace(files, sources) {
      if (!files.length || !sources.length || files.length + sources.length > MAX_REPLACEMENT_FILES) throw new SyncError("Check the number of files in this replacement.", 400);
      const total = files.reduce((n, f) => n + f.sealed.byteLength, 0);
      if (total > MAX_FILE) return { ok: false, refused: TOO_BIG };
      // The phone forwards the URL and body but drops custom headers. Reuse a single file as-is.
      const params = new URLSearchParams();
      for (const { id, base } of sources) params.append("from", `${id}.${base}`);
      const bytes = files.length === 1 ? files[0]!.sealed : new Uint8Array(total);
      let offset = 0;
      for (const { id, base, sealed } of files) {
        params.append("file", `${id}.${base}.${sealed.byteLength}`);
        if (files.length > 1) bytes.set(sealed, offset);
        offset += sealed.byteLength;
      }
      const res = await write(`/sync/replace?${params}`, bytes);
      if (!res.ok) return rejected(res);
      const { entries } = (await res.json()) as { entries: Entry[] };
      const expected = [...sources, ...files];
      const confirmed = Array.isArray(entries) && entries.length === expected.length && entries.every((entry, i) => {
        const { id, base } = expected[i]!;
        if (!entry || entry.id !== id || entry.version !== base + 1 || !Number.isSafeInteger(entry.seq) || entry.seq < 1 || entry.seq !== entries[0]!.seq + i) return false;
        return i < sources.length
          ? entry.blob === null && entry.size === 0
          : typeof entry.blob === "string" && !!entry.blob && entry.size === files[i - sources.length]!.sealed.byteLength;
      });
      if (!confirmed) throw new SyncError("Ore Sync didn’t confirm all the files. Sync again.", res.status);
      return { ok: true, entries };
    },
  };
}
