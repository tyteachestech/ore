import type { Auth } from "./auth.ts";

/** The Mac's sign-in (D404): Apple's page in his browser, then back to Ore. The app listens on a port of its own on
 *  127.0.0.1 and opens /auth/apple/web with that port and the SHA-256 of a secret it keeps (`challenge`). Apple's
 *  web flow (better-auth's, accounts.ts) signs the browser in; /auth/done hands that session to the app as a
 *  one-time code sent only to 127.0.0.1, and the browser forgets it; the app trades the code and its secret for the
 *  session at /auth/exchange. A code read on the way is no use without the secret (RFC 8252, with PKCE). */

export const WEB_ROUTES: Record<string, string[]> = {
  "/auth/apple/web": ["GET"],
  "/api/auth/callback/apple": ["GET", "POST"],
  "/auth/done": ["GET"],
  "/auth/failed": ["GET"],
  "/auth/exchange": ["POST"],
};

const page = (words: string, status = 200, headers: HeadersInit = {}) =>
  new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ore</title><body style="font:16px -apple-system,system-ui,sans-serif;background:#121212;color:#eee;display:grid;place-items:center;min-height:90vh;margin:0"><p>${words}</p>`, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", "referrer-policy": "no-referrer", ...headers },
  });

/** A request's body as text, or null when it is over `max` bytes: refused by the length it says, and a body that
 *  says none (or lies) is read no further than `max`. */
export async function capped(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (req.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > max) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}

/** The most a sign-in sends: the code trade is under 300 bytes, Apple's call back a code, a state and an identity
 *  token of a few kilobytes. Both come from anyone, before any session, into the one object everyone signs in
 *  through, so no more than this is read (F-new-sign-in-body-unread). */
const MAX_BODY = 64 * 1024;
const TOO_BIG = () => Response.json({ error: "too big" }, { status: 413, headers: { "cache-control": "no-store" } });

const FAILED = "Sign-in didn’t finish. Go back to Ore and try again.";
const CLOSED = "Ore Cloud isn’t open to new accounts yet.";
const CHALLENGE = /^[0-9a-f]{64}$/;

/** The port the app listens on: one of the ordinary ones, never a privileged one. */
const portOf = (v: string | null) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : null;
};

export async function web(req: Request, url: URL, auth: Auth, allowed: (who: string) => boolean, who: string): Promise<Response> {
  const path = url.pathname;
  // Not counted toward the address's sign-ins: the start and the trade of each sign-in already are, and what this
  // reads is capped.
  if (path === "/api/auth/callback/apple") {
    if (req.method !== "POST") return auth.accounts.callback(req);
    const form = await capped(req, MAX_BODY);
    if (form === null) return TOO_BIG();
    // Made anew from what was read: the first request's body is spent.
    const headers = new Headers(req.headers);
    headers.delete("content-length");
    return auth.accounts.callback(new Request(req.url, { method: "POST", headers, body: form }));
  }
  const challenge = url.searchParams.get("challenge") ?? "";
  const port = portOf(url.searchParams.get("port"));
  // A failed sign-in tells the app too, so it stops waiting.
  // Sign-ups closed (handler.ts) is said as itself, so a person with no account doesn't keep trying.
  const closed = url.searchParams.get("error") === "signup_disabled";
  if (path === "/auth/failed") return port ? new Response(null, { status: 302, headers: { location: `http://127.0.0.1:${port}/failed${closed ? "?why=closed" : ""}`, "cache-control": "no-store" } }) : page(closed ? CLOSED : FAILED);
  if (path === "/auth/apple/web") {
    if (!CHALLENGE.test(challenge) || !port) return page(FAILED, 400);
    if (!allowed(who)) return page("Too many sign-ins. Wait a few minutes and try again.", 429);
    const back = new URL("/auth/done", url.origin);
    back.search = new URLSearchParams({ challenge, port: String(port) }).toString();
    const failed = new URL("/auth/failed", url.origin);
    failed.search = new URLSearchParams({ port: String(port) }).toString();
    const start = await auth.accounts.webStart(back.href, failed.href);
    if (!start) return page("Signing in from the Mac isn’t set up on Ore Cloud yet.", 503);
    const headers = new Headers({ location: start.url, "cache-control": "no-store", "referrer-policy": "no-referrer" });
    for (const c of start.cookies) headers.append("set-cookie", c);
    return new Response(null, { status: 302, headers });
  }
  if (path === "/auth/done") {
    const session = await auth.accounts.fromBrowser(req.headers);
    if (!session || !CHALLENGE.test(challenge) || !port) return page(FAILED, 400);
    const code = auth.accounts.handOff(session, challenge);
    // The browser keeps no session of Ore's: the app has it now.
    const headers = new Headers({ location: `http://127.0.0.1:${port}/done?code=${code}`, "cache-control": "no-store", "referrer-policy": "no-referrer" });
    for (const name of ["__Secure-better-auth.session_token", "__Secure-better-auth.session_data", "better-auth.session_token", "better-auth.session_data"])
      headers.append("set-cookie", `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${name.startsWith("__Secure") ? "; Secure" : ""}`);
    return new Response(null, { status: 302, headers });
  }
  // /auth/exchange
  if (!allowed(who)) return Response.json({ error: "Too many sign-ins. Wait a few minutes and try again." }, { status: 429, headers: { "cache-control": "no-store" } });
  const raw = await capped(req, MAX_BODY);
  if (raw === null) return TOO_BIG();
  const body = ((): { code?: unknown; verifier?: unknown } | null => {
    try {
      return JSON.parse(raw) as { code?: unknown; verifier?: unknown } | null;
    } catch {
      return null;
    }
  })();
  const { code, verifier } = body ?? {};
  const session = typeof code === "string" && typeof verifier === "string" && code.length < 100 && verifier.length < 200 ? await auth.accounts.exchange(code, verifier) : null;
  return Response.json(session ? { session } : { error: "That sign-in has expired. Sign in again." }, { status: session ? 200 : 401, headers: { "cache-control": "no-store" } });
}
