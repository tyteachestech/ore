import { afterEach, expect, setSystemTime, test } from "bun:test";
import { decodeJwt, decodeProtectedHeader } from "jose";
import { appleSecret } from "../src/accounts.ts";
import { appleWebFromEnv } from "../src/handler.ts";
import { makeHandler } from "../src/server.ts";
import { sqlite } from "../src/sqlite.ts";
import { limiter } from "../src/auth.ts";
import { sha, testAuth, token } from "./apple.ts";

// The Mac's sign-in (D404): Apple's page in the browser, then a one-time code to the app on 127.0.0.1, traded with
// the app's secret for the session. Apple here is a stand-in: its token endpoint answers with a token made by the test.
const real = globalThis.fetch;
afterEach(() => (globalThis.fetch = real));

const key = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey("pkcs8", key.privateKey)).toString("base64")}\n-----END PRIVATE KEY-----`;
const WEB = { clientId: "com.tylerpoelking.ore.web", teamId: "229SB9CKNF", keyId: "KEY123" };

/** A browser: keeps cookies by name, follows nothing by itself. */
function browser(handle: (r: Request) => Promise<Response>) {
  const jar = new Map<string, string>();
  return async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (jar.size) headers.set("cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "));
    const res = await handle(new Request(url, { ...init, headers, redirect: "manual" }));
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const [k, ...v] = kv!.split("=");
      if (/max-age=0/i.test(c)) jar.delete(k!.trim());
      else jar.set(k!.trim(), v.join("="));
    }
    return res;
  };
}

async function setUp(sub = "001.mac", closed = false) {
  const db = sqlite(":memory:");
  const { auth } = testAuth({ db, closed, web: { clientId: WEB.clientId, clientSecret: appleSecret({ ...WEB, key: pem }) } });
  // Apple's token endpoint, as Apple answers a code: an identity token for the person.
  const asked: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("https://appleid.apple.com/auth/token")) {
      asked.push(String(init?.body ?? ""));
      return Response.json({ access_token: "a", token_type: "Bearer", expires_in: 3600, refresh_token: "r", id_token: await token({ sub, aud: WEB.clientId }) });
    }
    return real(input, init);
  }) as typeof fetch;
  const handle = makeHandler(auth, () => true);
  return { db, auth, handle, asked, go: browser((r) => handle(r)) };
}

const verifier = "v".repeat(43);

async function signInOnMac(s: Awaited<ReturnType<typeof setUp>>, port = 51234) {
  const start = await s.go(`http://localhost/auth/apple/web?challenge=${await sha(verifier)}&port=${port}`);
  expect(start.status).toBe(302);
  const apple = new URL(start.headers.get("location")!);
  expect(apple.origin).toBe("https://appleid.apple.com");
  // Apple isn't asked for his email or name: Ore keeps neither (D404), so Apple's page shouldn't offer to share them.
  expect(apple.searchParams.get("scope") ?? "").toBe("");
  // Apple posts the code back to the server (form_post); better-auth turns that into a GET with the browser's cookies.
  const posted = await s.go("http://localhost/api/auth/callback/apple", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code: "c", state: apple.searchParams.get("state")! }).toString() });
  let res = posted;
  for (let i = 0; i < 5 && res.status >= 300 && res.status < 400; i++) {
    const next = new URL(res.headers.get("location")!, "http://localhost");
    if (next.hostname === "127.0.0.1") break;
    res = await s.go(next.href);
  }
  return res;
}

test("Apple's page signs the Mac in: the app gets a code on 127.0.0.1, and only its secret trades it for a session", async () => {
  const s = await setUp();
  const back = await signInOnMac(s);
  const to = new URL(back.headers.get("location")!);
  expect([to.origin, to.pathname]).toEqual(["http://127.0.0.1:51234", "/done"]);
  const code = to.searchParams.get("code")!;
  // The browser kept no session of Ore's.
  expect(back.headers.getSetCookie().some((c) => /session_token=;.*Max-Age=0/i.test(c))).toBe(true);
  const trade = (v: string, c = code) => s.handle(new Request("http://localhost/auth/exchange", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: c, verifier: v }) }));
  // Someone who read the code but hasn't the secret gets nothing, and the code is spent.
  expect((await trade("not-the-secret")).status).toBe(401);
  expect((await trade(verifier)).status).toBe(401);
  // A fresh sign-in, traded properly.
  const again = new URL((await signInOnMac(s)).headers.get("location")!).searchParams.get("code")!;
  const got = (await (await trade(verifier, again)).json()) as { session: string };
  expect(await s.auth.accounts.open(got.session)).toMatchObject({ id: "apple:001.mac", plan: "free" });
  // Same person as the iPhone's sign-in (Apple's id for them is the team's), and none of Apple's tokens kept.
  expect(s.db.all("SELECT * FROM account").length).toBe(1);
  // A signed token has a dot between two parts that start "eyJ". A bare "eyJ" also turns up by chance in a random id (F-new-apple-test-chance-id).
  expect(JSON.stringify(s.db.all("SELECT * FROM account"))).not.toMatch(/eyJ[\w-]+\.eyJ|"r"|"a"/);
  expect(s.db.all("SELECT * FROM account")[0]).toMatchObject({ accessToken: null, refreshToken: null, idToken: null });
  // The client secret Apple was sent is Ore's key's, for this Services ID.
  const secret = new URLSearchParams(s.asked[0]).get("client_secret")!;
  expect(decodeProtectedHeader(secret)).toMatchObject({ alg: "ES256", kid: "KEY123" });
  expect(decodeJwt(secret)).toMatchObject({ iss: "229SB9CKNF", sub: WEB.clientId, aud: "https://appleid.apple.com" });
  // A code is good for two minutes.
  const late = new URL((await signInOnMac(s)).headers.get("location")!).searchParams.get("code")!;
  try {
    setSystemTime(new Date(Date.now() + 121_000));
    expect((await trade(verifier, late)).status).toBe(401);
  } finally {
    setSystemTime();
  }
});

test("a start without a proper challenge or port, or with the flow not set up, goes nowhere", async () => {
  const s = await setUp();
  const c = await sha(verifier);
  for (const q of [`challenge=short&port=51234`, `challenge=${c}&port=80`, `challenge=${c}&port=x`, `challenge=${c}`]) expect((await s.go(`http://localhost/auth/apple/web?${q}`)).status).toBe(400);
  const off = makeHandler(testAuth().auth, () => true);
  expect((await off(new Request(`http://localhost/auth/apple/web?challenge=${c}&port=51234`))).status).toBe(503);
  // Landing on /auth/done without having signed in hands nothing out.
  expect((await s.go(`http://localhost/auth/done?challenge=${c}&port=51234`)).status).toBe(400);
});

test("starts and trades count toward the sign-in limit of the caller's address", async () => {
  const s = await setUp();
  const handle = makeHandler(s.auth, limiter(2, 900));
  const c = await sha(verifier);
  const start = () => handle(new Request(`http://localhost/auth/apple/web?challenge=${c}&port=51234`), "1.2.3.4");
  expect([(await start()).status, (await start()).status, (await start()).status]).toEqual([302, 302, 429]);
});

test("the Mac's flow is on only with all four of Apple's settings", () => {
  expect(appleWebFromEnv({ ORE_APPLE_SERVICE_ID: "x", ORE_APPLE_TEAM_ID: "t", ORE_APPLE_KEY_ID: "k" })).toBeUndefined();
  expect(appleWebFromEnv({ ORE_APPLE_SERVICE_ID: "x", ORE_APPLE_TEAM_ID: "t", ORE_APPLE_KEY_ID: "k", ORE_APPLE_KEY: pem })?.clientId).toBe("x");
});

test("when Apple's side fails, the app on 127.0.0.1 is told, so it stops waiting", async () => {
  const s = await setUp();
  const start = await s.go(`http://localhost/auth/apple/web?challenge=${await sha(verifier)}&port=51234`);
  const state = new URL(start.headers.get("location")!).searchParams.get("state")!;
  let res = await s.go(`http://localhost/api/auth/callback/apple?error=user_cancelled_authorize&state=${state}`);
  for (let i = 0; i < 5 && res.status >= 300 && res.status < 400; i++) {
    const next = new URL(res.headers.get("location")!, "http://localhost");
    if (next.hostname === "127.0.0.1") break;
    res = await s.go(next.href);
  }
  expect(res.headers.get("location")).toBe("http://127.0.0.1:51234/failed");
});

// F1382: these two take a body from anyone, signed in or not, in the one object everyone signs in through.
test("a sign-in body far bigger than a sign-in is refused, not read: the code trade and Apple's call back", async () => {
  const s = await setUp();
  const code = new URL((await signInOnMac(s)).headers.get("location")!).searchParams.get("code")!;
  const pad = "x".repeat(200_000);
  // Said up front, or not said and sent in pieces: refused either way, and the pieces after the limit are never asked for.
  const big = await s.handle(new Request("http://localhost/auth/exchange", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, verifier, pad }) }));
  expect(big.status).toBe(413);
  let pulled = 0;
  const endless = new ReadableStream<Uint8Array>({
    pull(c) {
      if (++pulled > 2000) return c.close();
      c.enqueue(new TextEncoder().encode(" ".repeat(1024)));
    },
  });
  const streamed = await s.handle(new Request("http://localhost/auth/exchange", { method: "POST", headers: { "content-type": "application/json" }, body: endless }));
  expect(streamed.status).toBe(413);
  expect(pulled).toBeLessThan(200);
  // The refused trade didn't spend his code.
  expect((await s.handle(new Request("http://localhost/auth/exchange", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, verifier }) }))).status).toBe(200);
  const back = await s.handle(new Request("http://localhost/api/auth/callback/apple", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code: "c", state: "s", pad }).toString() }));
  expect(back.status).toBe(413);
});

test("with sign-ups closed, Apple's page in the browser makes no account for a new Apple ID: the app is told it failed", async () => {
  const s = await setUp("001.stranger", true);
  const back = await signInOnMac(s);
  // Said as itself to the app waiting on 127.0.0.1, so he isn't told to try again.
  expect(back.headers.get("location")).toBe("http://127.0.0.1:51234/failed?why=closed");
  expect(s.db.all("SELECT 1 FROM user").length).toBe(0);
  expect(s.db.all("SELECT 1 FROM session").length).toBe(0);
});
