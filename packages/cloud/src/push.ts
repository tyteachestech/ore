import type { Sql } from "./sql.ts";

// Ore Sync's silent push (docs/design/ore-sync.md, "Keeping in step"): after a write, Ore Cloud asks Apple to wake
// the library's other iPhones so they pull while closed. Apple gives an app few background wakes an hour, so a
// device is woken at once, then no sooner than GAP after, for the last of a burst. The push carries nothing: a
// woken phone asks the log itself. Each library's devices live in its own Durable Object (worker.ts).

/** Least time between two wakes of one device (ms): Apple's guidance is two or three background pushes an hour. */
export const GAP = 20 * 60_000;
/** A wake Apple didn't take is tried again no sooner than this (ms): a wrong key or a busy Apple would otherwise
 *  be asked again at every write of a 900-file send. */
export const RETRY = 60_000;
/** True for the request that made a write: a read, or a write the server refused, that was waiting while another
 *  device's write moved the log is not one, and names no writer. */
export const wroteIt = (method: string, status: number) => (method === "PUT" || method === "DELETE") && status === 200;
/** Devices a library keeps: the newest five. */
const MOST = 5;

export interface Devices {
  /** The device with this push token: its id, which it sends with its writes so it isn't woken by its own. */
  add(token: string, now: number): string;
  remove(id: string): void;
  /** A token Apple says is gone. */
  forget(token: string): void;
  /** A write by `writer` (a device id, null for one with no push): the tokens to wake now. The rest are due later. */
  wrote(writer: string | null, now: number): string[];
  /** A wake Apple didn't take: tried again `RETRY` on if a write came since or comes before then, else at the
   *  next write. So at most one try a minute per device while writes keep coming. */
  failed(token: string, now: number): void;
  /** Tokens whose later wake is due by `now`. */
  due(now: number): string[];
  /** When the next later wake is due, or null. */
  next(): number | null;
}

const newId = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replace(/\+/g, "-").replace(/\//g, "_");

export function devices(db: Sql, gap = GAP): Devices {
  db.run("CREATE TABLE IF NOT EXISTS sync_devices (id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, added INTEGER NOT NULL, pushed INTEGER, due INTEGER)");
  const woke = (token: string, now: number) => db.run("UPDATE sync_devices SET pushed = ?, due = NULL WHERE token = ?", now, token);
  return {
    add(token, now) {
      const had = db.get<{ id: string }>("SELECT id FROM sync_devices WHERE token = ?", token);
      if (had) return had.id;
      const id = newId();
      db.run("INSERT INTO sync_devices (id, token, added) VALUES (?, ?, ?)", id, token, now);
      db.run(`DELETE FROM sync_devices WHERE id NOT IN (SELECT id FROM sync_devices ORDER BY added DESC, rowid DESC LIMIT ${MOST})`);
      return id;
    },
    remove: (id) => db.run("DELETE FROM sync_devices WHERE id = ?", id),
    // A later wake that writes booked while Apple was being asked is kept, brought forward to the retry.
    failed: (token, now) => db.run("UPDATE sync_devices SET pushed = ?, due = CASE WHEN due IS NOT NULL THEN ? END WHERE token = ?", now - gap + RETRY, now + RETRY, token),
    forget: (token) => db.run("DELETE FROM sync_devices WHERE token = ?", token),
    wrote(writer, now) {
      const now_: string[] = [];
      for (const d of db.all<{ id: string; token: string; pushed: number | null; due: number | null }>("SELECT id, token, pushed, due FROM sync_devices")) {
        if (d.id === writer) continue;
        if (d.pushed === null || now - d.pushed >= gap) {
          woke(d.token, now);
          now_.push(d.token);
        } else if (d.due === null) db.run("UPDATE sync_devices SET due = ? WHERE id = ?", d.pushed + gap, d.id);
      }
      return now_;
    },
    due(now) {
      const tokens = db.all<{ token: string }>("SELECT token FROM sync_devices WHERE due IS NOT NULL AND due <= ?", now).map((r) => r.token);
      for (const t of tokens) woke(t, now);
      return tokens;
    },
    next: () => db.get<{ n: number | null }>("SELECT MIN(due) AS n FROM sync_devices")!.n ?? null,
  };
}

export interface ApnsKey {
  keyId: string;
  teamId: string;
  /** The .p8 key's text, as Apple gave it. */
  key: string;
  /** The app's bundle id. */
  topic: string;
}

export type Sent = "sent" | "gone" | "failed";

const b64url = (bytes: Uint8Array | string) => Buffer.from(bytes).toString("base64url");
const PRODUCTION = "https://api.push.apple.com";
const SANDBOX = "https://api.sandbox.push.apple.com";
/** Apple takes a token for an hour and refuses a new one more often than every 20 minutes. */
const TOKEN_LIFE = 40 * 60_000;

/** Where the signed token is kept between wakes: a Durable Object is put away when idle, and Apple refuses a new
 *  token more often than every 20 minutes. */
export interface Kept {
  get(): Promise<{ jwt: string; at: number } | null>;
  set(v: { jwt: string; at: number }): Promise<void>;
}

const inMemory = (): Kept => {
  let v: { jwt: string; at: number } | null = null;
  return { get: async () => v, set: async (x) => void (v = x) };
};

/** A background push to one token through Apple's push service, signed with the key (ES256, as Apple asks). A
 *  token from a development build is Apple's sandbox's: tried there when production doesn't know it, and kept. */
export function apns(k: ApnsKey, go: typeof fetch = fetch, now: () => number = Date.now, kept: Kept = inMemory()): (token: string) => Promise<Sent> {
  let key: Promise<CryptoKey> | null = null;
  const sandbox = new Set<string>();
  const jwt = async () => {
    const signed = await kept.get();
    if (signed && now() - signed.at < TOKEN_LIFE && signed.at <= now()) return signed.jwt;
    key ??= crypto.subtle.importKey("pkcs8", Buffer.from(k.key.replace(/-----[^-]+-----|\s/g, ""), "base64"), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const body = `${b64url(JSON.stringify({ alg: "ES256", kid: k.keyId }))}.${b64url(JSON.stringify({ iss: k.teamId, iat: Math.floor(now() / 1000) }))}`;
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await key, new TextEncoder().encode(body)));
    const made = { jwt: `${body}.${b64url(sig)}`, at: now() };
    await kept.set(made);
    return made.jwt;
  };
  const ask = async (host: string, token: string) =>
    go(`${host}/3/device/${token}`, {
      method: "POST",
      headers: { authorization: `bearer ${await jwt()}`, "apns-push-type": "background", "apns-priority": "5", "apns-topic": k.topic },
      body: JSON.stringify({ aps: { "content-available": 1 } }),
    });
  const reason = async (res: Response) => ((await res.json().catch(() => ({}))) as { reason?: string }).reason;
  return async (token) => {
    try {
      let res = await ask(sandbox.has(token) ? SANDBOX : PRODUCTION, token);
      let why = res.ok ? undefined : await reason(res);
      if (why === "BadDeviceToken" && !sandbox.has(token)) {
        res = await ask(SANDBOX, token);
        why = res.ok ? undefined : await reason(res);
        if (res.ok) sandbox.add(token);
      }
      if (res.ok) return "sent";
      return res.status === 410 || why === "BadDeviceToken" ? "gone" : "failed";
    } catch {
      return "failed";
    }
  };
}
