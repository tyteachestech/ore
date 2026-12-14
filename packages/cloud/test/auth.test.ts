import { expect, setSystemTime, test } from "bun:test";
import { sqlite } from "../src/sqlite.ts";
import { appleKeys, KeysUnavailable, limiter, verifyApple, type Auth } from "../src/auth.ts";
import { caller, makeHandler } from "../src/server.ts";
import { jwk, NOW, other, pair, sha, testAuth, token as apple } from "./apple.ts";

// Sign in with Apple (#551): the server takes Apple's identity token, checks it is Apple's and meant for
// Ore, and gives the device a session (better-auth's, accounts.ts). Apple's keys here are a pair made for the test.
const { auth } = testAuth();

const post = (handle: ReturnType<typeof makeHandler>, path: string, body?: unknown, who?: string) =>
  handle(new Request(`http://x${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), who);
/** What the app does: asks for a nonce, asks Apple with its hash, sends both. */
async function signedIn(handle: ReturnType<typeof makeHandler>, claims: Record<string, unknown> = {}) {
  const { nonce } = (await (await post(handle, "/auth/nonce")).json()) as { nonce: string };
  const identityToken = await apple({ nonce: await sha(nonce), ...claims });
  return { nonce, identityToken, res: await post(handle, "/auth/apple", { identityToken, nonce }) };
}
type SignedIn = { session: string; account: { id: string; plan: string } };
const people = (db: ReturnType<typeof sqlite>) => db.all<{ accountId: string; plan: string }>('SELECT a.accountId, u.plan FROM account a JOIN user u ON u.id = a.userId ORDER BY a.accountId');

test("Apple's token for Ore is accepted and names the account", async () => {
  expect((await verifyApple(await apple(), auth)).sub).toBe("001.abc");
});

test("a token that is expired, for another app, from another issuer, signed by another key, unsigned or garbled is refused", async () => {
  const bad = [
    await apple({ exp: NOW - 1 }),
    await apple({ aud: "com.someone.else" }),
    await apple({ iss: "https://evil.example" }),
    await apple({}, other),
    await apple({}, pair, { alg: "none" }),
    await apple({}, pair, { alg: "HS256" }),
    await apple({}, pair, { kid: "unknown" }),
    await apple({}, pair, { kid: undefined }),
    await apple({ sub: "" }),
    (await apple()).split(".").slice(0, 2).join(".") + ".",
    "not.a.token",
    "",
  ];
  for (const t of bad) expect([t.slice(0, 20), await verifyApple(t, auth).catch(() => null)]).toEqual([t.slice(0, 20), null]);
  // A key with no name is never picked by a token with none.
  expect(await verifyApple(await apple({}, pair, { kid: undefined }), { ...auth, keys: async () => [{ ...jwk, kid: undefined }] }).catch(() => null)).toBeNull();
});

test("a session names its account until it expires; one that was changed or made with another secret is refused", async () => {
  const { auth: a, as } = testAuth();
  const s = await as("001.abc");
  expect(await a.accounts.open(s)).toMatchObject({ id: "apple:001.abc", plan: "free" });
  try {
    setSystemTime(new Date(Date.now() + 31 * 86400_000));
    expect(await a.accounts.open(s)).toBeNull();
  } finally {
    setSystemTime();
  }
  expect(await testAuth({ secret: "t".repeat(32) }).auth.accounts.open(s)).toBeNull();
  const [token, sig] = s.split(".");
  expect(await a.accounts.open(`${token}x.${sig}`)).toBeNull();
  expect(await a.accounts.open(`${token}.`)).toBeNull();
  expect(await a.accounts.open(token!)).toBeNull();
  expect(await a.accounts.open("")).toBeNull();
  // A nonce is signed by the same secret but is never a session.
  expect(await a.accounts.open(await a.nonces.issue())).toBeNull();
});

test("signing in makes the account once, on the free plan, and nothing else is kept about it", async () => {
  const db = sqlite(":memory:");
  const { auth: a } = testAuth({ db });
  const handle = makeHandler(a);
  const first = (await (await signedIn(handle, { email: "me@privaterelay.appleid.com" })).res.json()) as SignedIn;
  expect(first.account).toEqual({ id: "apple:001.abc", plan: "free" });
  expect(await a.accounts.open(first.session)).toMatchObject({ id: "apple:001.abc", plan: "free" });
  await signedIn(handle);
  expect(people(db)).toEqual([{ accountId: "001.abc", plan: "free" }]);
  // Nothing else: not Apple's email or token, not the caller's address or browser.
  const kept = JSON.stringify(["user", "account", "session"].map((t) => db.all(`SELECT * FROM "${t}"`)));
  expect(kept).not.toContain("privaterelay");
  // A token's shape, not the three letters "eyJ": a session's random token held them by chance once (F-new-eyj-by-chance).
  expect(kept).not.toMatch(/eyJ[\w-]+\.eyJ/);
  expect((await signedIn(handle, { exp: NOW - 1 })).res.status).toBe(401);
  expect((await post(handle, "/auth/apple", {})).status).toBe(400);
  expect((await post(handle, "/auth/apple", { identityToken: await apple() })).status).toBe(400);
  expect(people(db).length).toBe(1);
});

test("Apple's token answers one request: sent again, with another nonce, a made-up one or a stale one, it gets no session", async () => {
  const { auth: a } = testAuth();
  const handle = makeHandler(a, () => true);
  const good = await signedIn(handle);
  expect(good.res.status).toBe(200);
  // The same token and nonce again (read from a log, say).
  expect((await post(handle, "/auth/apple", { identityToken: good.identityToken, nonce: good.nonce })).status).toBe(401);
  // The same token and nonce twice at once: one session, not two.
  const { nonce: n2 } = (await (await post(handle, "/auth/nonce")).json()) as { nonce: string };
  const t2 = await apple({ nonce: await sha(n2) });
  const both = await Promise.all([post(handle, "/auth/apple", { identityToken: t2, nonce: n2 }), post(handle, "/auth/apple", { identityToken: t2, nonce: n2 })]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 401]);
  // A token asked with no nonce, or with another one's hash.
  const { nonce } = (await (await post(handle, "/auth/nonce")).json()) as { nonce: string };
  expect((await post(handle, "/auth/apple", { identityToken: await apple(), nonce })).status).toBe(401);
  expect((await post(handle, "/auth/apple", { identityToken: await apple({ nonce: await sha("another") }), nonce })).status).toBe(401);
  // A nonce the server never gave.
  expect((await post(handle, "/auth/apple", { identityToken: await apple({ nonce: await sha("n1.made.up") }), nonce: "n1.made.up" })).status).toBe(401);
  // One it gave more than five minutes ago.
  let now = NOW;
  const late = makeHandler(testAuth({ now: () => now }).auth, () => true);
  const asked = (await (await post(late, "/auth/nonce")).json()) as { nonce: string };
  now += 301;
  expect((await post(late, "/auth/apple", { identityToken: await apple({ nonce: await sha(asked.nonce), exp: now + 600 }), nonce: asked.nonce })).status).toBe(401);
});

test("every route but sign-in needs a session: none, a bad one or an expired one is refused before anything is read", async () => {
  const handle = makeHandler(auth);
  const imp = (authz?: string, a = auth) => makeHandler(a)(new Request("http://x/import", { method: "POST", headers: { "content-type": "application/json", ...(authz ? { authorization: authz } : {}) }, body: JSON.stringify({ url: "file:///etc/passwd" }) }));
  expect((await imp()).status).toBe(401);
  expect((await imp("Bearer nope")).status).toBe(401);
  const { auth: a, as } = testAuth();
  const s = await as("001.abc");
  expect((await imp(`Bearer ${await testAuth().as("001.abc")}`, a)).status).toBe(401);
  // Signed in, the request is read (and this one refused for what it asks).
  expect((await imp(`Bearer ${s}`, a)).status).toBe(400);
  try {
    setSystemTime(new Date(Date.now() + 31 * 86400_000));
    expect((await imp(`Bearer ${s}`, a)).status).toBe(401);
  } finally {
    setSystemTime();
  }
  expect((await handle(new Request("http://x/nope", { method: "POST" }))).status).toBe(404);
});

test("Apple's keys are fetched once and kept for an hour; a failed fetch isn't kept, and later the old keys serve through one", async () => {
  let calls = 0;
  let fail = true;
  const real = (async () => {
    calls++;
    if (fail) return new Response("no", { status: 500 });
    return Response.json({ keys: [jwk] });
  }) as unknown as typeof fetch;
  let now = NOW;
  const keys = appleKeys(real, () => now);
  await expect(keys()).rejects.toBeInstanceOf(KeysUnavailable);
  fail = false;
  expect((await keys()).length).toBe(1);
  await keys();
  expect(calls).toBe(2);
  now += 3601;
  await keys();
  expect(calls).toBe(3);
  now += 3601;
  fail = true;
  expect((await keys()).length).toBe(1);
  expect(calls).toBe(4);
});

test("a token signed with a key Apple just started using is accepted: the keys are fetched again, at most once a minute", async () => {
  const next = { ...(await crypto.subtle.exportKey("jwk", other.publicKey)), kid: "new-key" };
  let served = [jwk];
  let calls = 0;
  let now = NOW;
  const real = (async () => (calls++, Response.json({ keys: served }))) as unknown as typeof fetch;
  const a: Auth = { ...auth, keys: appleKeys(real, () => now), now: () => now };
  await verifyApple(await apple(), a);
  served = [jwk, next];
  now += 61;
  expect((await verifyApple(await apple({ exp: now + 600 }, other, { kid: "new-key" }), a)).sub).toBe("001.abc");
  expect(calls).toBe(2);
  // An unknown key asked for over and over doesn't hammer Apple.
  for (let i = 0; i < 5; i++) await verifyApple(await apple({ exp: now + 600 }, pair, { kid: "nobody" }), a).catch(() => null);
  expect(calls).toBe(2);
});

test("when Apple's keys can't be had, sign-in says to try again shortly, not that the sign-in was bad", async () => {
  const handle = makeHandler(testAuth({ keys: async () => { throw new KeysUnavailable("down"); } }).auth);
  expect((await signedIn(handle)).res.status).toBe(503);
});

test("when Apple's keys can't be fetched again for a new key, sign-in still says to try again shortly", async () => {
  // The cached keys answer, but the token is signed by a key they don't hold, and fetching again fails.
  const keys = (async (fresh?: boolean) => {
    if (fresh) throw new KeysUnavailable("down");
    return [jwk];
  }) as Auth["keys"];
  const handle = makeHandler(testAuth({ keys }).auth);
  expect((await signedIn(handle, {})).res.status).toBe(200);
  const { nonce } = (await (await post(handle, "/auth/nonce")).json()) as { nonce: string };
  const identityToken = await apple({ nonce: await sha(nonce) }, other, { kid: "new-key" });
  expect((await post(handle, "/auth/apple", { identityToken, nonce })).status).toBe(503);
});

test("a sign-in body is read only up to its limit, whatever its length header says", async () => {
  const handle = makeHandler(auth, () => true);
  let sent = 0;
  const big = new ReadableStream<Uint8Array>({
    pull(c) {
      sent += 4096;
      if (sent > 10 * 1024 * 1024) c.close();
      else c.enqueue(new Uint8Array(4096).fill(97));
    },
  });
  const res = await handle(new Request("http://x/auth/apple", { method: "POST", body: big, duplex: "half" } as RequestInit));
  expect(res.status).toBe(413);
  expect(sent).toBeLessThan(64 * 1024);
});

test("deleting the account removes all the server holds, and its sessions stop working for good, also once the person signs in anew", async () => {
  const db = sqlite(":memory:");
  const { auth: a, as } = testAuth({ db });
  const handle = makeHandler(a);
  await as("001.stays");
  const s = await as("001.gone");
  const del = () => handle(new Request("http://x/account", { method: "DELETE", headers: { authorization: `Bearer ${s}` } }));
  expect((await handle(new Request("http://x/account", { method: "DELETE" }))).status).toBe(401);
  expect(await (await del()).json()).toEqual({ deleted: true });
  expect(people(db)).toEqual([{ accountId: "001.stays", plan: "free" }]);
  expect(db.all("SELECT * FROM session").length).toBe(1);
  expect((await del()).status).toBe(401);
  const again = await as("001.gone");
  expect(await a.accounts.open(s)).toBeNull();
  expect(await a.accounts.open(again)).toMatchObject({ id: "apple:001.gone", plan: "free" });
});

test("signing out ends that session only: the person's other devices stay signed in", async () => {
  const { auth: a, as } = testAuth();
  const handle = makeHandler(a);
  const phone = await as("001.me");
  const mac = await as("001.me");
  const out = () => handle(new Request("http://x/session", { method: "DELETE", headers: { authorization: `Bearer ${phone}` } }));
  expect(await (await out()).json()).toEqual({ signedOut: true });
  expect(await a.accounts.open(phone)).toBeNull();
  expect(await a.accounts.open(mac)).toMatchObject({ id: "apple:001.me" });
  expect((await out()).status).toBe(401);
});

test("one address gets ten sign-in tries in a quarter hour; another address, or a later hour, is not held back", async () => {
  let now = NOW;
  const handle = makeHandler(auth, limiter(10, 900, () => now));
  const tryIt = (who: string) => post(handle, "/auth/apple", {}, who);
  for (let i = 0; i < 10; i++) expect((await tryIt("1.2.3.4")).status).toBe(400);
  expect((await tryIt("1.2.3.4")).status).toBe(429);
  expect((await tryIt("5.6.7.8")).status).toBe(400);
  now += 901;
  expect((await tryIt("1.2.3.4")).status).toBe(400);
});

test("the limit counts an IPv6 network as one caller, and forgets the oldest callers past its cap", () => {
  const ok = limiter(2, 900, () => NOW, 3);
  expect([ok("2001:db8:1:2::1"), ok("2001:db8:1:2:ffff::9"), ok("2001:db8:1:2::3")]).toEqual([true, true, false]);
  expect(ok("2001:db8:1:3::1")).toBe(true);
  const short = limiter(1, 900, () => NOW);
  expect([short("2001:db8::1"), short("2001:0db8:0:0::2"), short("2001:db8:0:1::1")]).toEqual([true, false, true]);
  // Three more callers push the first network out of memory; nothing grows past the cap.
  for (const who of ["a", "b", "c"]) ok(who);
  expect(ok("2001:db8:1:2::1")).toBe(true);
});

test("the caller's address is the socket's; a forwarded header counts only behind Ore's own proxy, and then its last entry", () => {
  const req = new Request("http://x/", { headers: { "x-forwarded-for": "9.9.9.9, 7.7.7.7" } });
  expect(caller(req, "1.1.1.1", false)).toBe("1.1.1.1");
  expect(caller(req, "127.0.0.1", true)).toBe("7.7.7.7");
  expect(caller(new Request("http://x/"), "127.0.0.1", true)).toBe("127.0.0.1");
  expect(caller(new Request("http://x/"), undefined, false)).toBe("unknown");
});

test("the health check answers without a session and tells nothing", async () => {
  const res = await makeHandler(auth)(new Request("http://x/health"));
  expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
});

test("answers are never cached or sniffed", async () => {
  const res = await makeHandler(auth)(new Request("http://x/nope"));
  expect([res.headers.get("cache-control"), res.headers.get("x-content-type-options")]).toEqual(["no-store", "nosniff"]);
});

test("kept in the database, the sign-in limit holds across a restart (a Durable Object put to sleep forgets its memory)", () => {
  const db = sqlite(":memory:");
  let now = 1_000;
  const make = () => limiter(10, 900, () => now, undefined, { sql: db, name: "sign-in" });
  const first = make();
  for (let i = 0; i < 10; i++) expect(first("203.0.113.9")).toBe(true);
  const woken = make();
  expect(woken("203.0.113.9")).toBe(false);
  expect(woken("198.51.100.1")).toBe(true);
  now += 900;
  expect(woken("203.0.113.9")).toBe(true);
});

// F1385 (D421): until launch only the accounts there already are may sign in.
test("with sign-ups closed, a person who has an account signs in as ever, and a new Apple ID gets no account and is told why", async () => {
  const db = sqlite(":memory:");
  await testAuth({ db }).as("001.tyler");
  const closed = testAuth({ db, closed: true });
  const handle = makeHandler(closed.auth, () => true);
  expect(await closed.auth.accounts.open(await closed.as("001.tyler"))).toMatchObject({ id: "apple:001.tyler" });
  const nonce = await closed.auth.nonces.issue();
  const res = await post(handle, "/auth/apple", { identityToken: await apple({ sub: "001.stranger", nonce: await sha(nonce) }), nonce });
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: "Ore Cloud isn’t open to new accounts yet." });
  expect(people(db).map((p) => p.accountId)).toEqual(["001.tyler"]);
  expect(db.all("SELECT 1 FROM user").length).toBe(1);
});
