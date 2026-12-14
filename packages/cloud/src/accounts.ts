import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { bearer } from "better-auth/plugins/bearer";
import { importPKCS8, SignJWT } from "jose";
import { randomBytes } from "node:crypto";
import { dialect, type Sql } from "./sql.ts";

/** Accounts and sessions for Ore Cloud, kept by better-auth (the open-source auth library Folo uses) in the
 *  server's own SQLite, so adding email or Google sign-in later is a setting, not a rewrite. Today the one way
 *  in is Sign in with Apple from the app (#551): `handler.ts` asks for Apple's token, this makes the account
 *  and a session. Only better-auth's own calls are used, from inside the server: none of its web routes are
 *  served, so nothing about sign-in is reachable that `handler.ts` doesn't name.
 *
 *  What is kept about a person (#551: their account, plan and month's spend, nothing else): Apple's id for them,
 *  their plan and their sessions. Apple's email and token are never stored, nor the caller's address or browser.
 *  Reopen the email when email or Google sign-in comes: linking a person's ways in by email needs their real one. */

/** Who a session is for. `id` is the person, the same each time they sign in, also after deleting the
 *  account (the AI's monthly allowance is kept by it, ai.ts); `user` is this making of their account. */
export interface Account {
  id: string;
  plan: string;
  user: string;
}

export interface Accounts {
  /** `"closed"` when the sign-in was Apple's but the person has no account and none are being made (`closed`).
   *  Signs in with Apple's identity token and the nonce it was asked with, both checked by `verify`; null when
   *  they don't check out. The account is made, on the free plan, the first time. */
  signInApple(token: string, nonce: string): Promise<{ session: string; account: Account } | "closed" | null>;
  /** The account a session is for; null when it isn't one of ours, has expired, or its account was deleted. */
  open(session: string): Promise<Account | null>;
  /** The Mac's sign-in (D404): Apple's page in the browser, through Apple's web flow, which comes back to
   *  `callbackURL`; null when that flow isn't set up (`web`). `cookies` keep its state until Apple calls back. */
  webStart(callbackURL: string, errorURL: string): Promise<{ url: string; cookies: string[] } | null>;
  /** better-auth's own answer to Apple calling back (`/api/auth/callback/apple`), and only that. */
  callback(req: Request): Promise<Response>;
  /** The session the browser was given by Apple's web flow, from its cookies; null when there is none. */
  fromBrowser(headers: Headers): Promise<string | null>;
  /** Hands the browser's session to the Mac app: a one-time code, good for two minutes, which only the holder of
   *  the verifier whose SHA-256 is `challenge` can trade for the session (`exchange`). */
  handOff(session: string, challenge: string): string;
  exchange(code: string, verifier: string): Promise<string | null>;
  /** Ends one session (signing out on one device). */
  end(session: string): Promise<void>;
  /** Deletes the account: all the server holds about the person. Their sessions stop working with it. */
  remove(account: Account): Promise<void>;
}

/** Apple's keys couldn't be had: the server's trouble (or Apple's), not a bad sign-in. */
export class KeysUnavailable extends Error {}

const SESSION_DAYS = 30;
/** Apple's tokens are never kept: Ore Cloud doesn't call Apple for anyone later. */
const NO_TOKENS = { idToken: null, accessToken: null, refreshToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null };

/** Apple's web flow, for the Mac (D404): a Services ID and the client secret Apple's sign-in key signs (`appleSecret`). */
export interface AppleWeb {
  clientId: string;
  clientSecret: () => Promise<string>;
}

/** The client secret Apple's web flow wants: a short JWT signed by Ore's Sign in with Apple key (a .p8 from
 *  Apple's developer site, only ever in the server's secrets). Made again each day; Apple takes up to six months. */
export function appleSecret(o: { teamId: string; keyId: string; key: string; clientId: string }, now = () => Math.floor(Date.now() / 1000)): () => Promise<string> {
  let kept: { at: number; jwt: string } | undefined;
  return async () => {
    const t = now();
    if (kept && t - kept.at < 86400) return kept.jwt;
    const key = await importPKCS8(o.key.replace(/\\n/g, "\n"), "ES256");
    const jwt = await new SignJWT({}).setProtectedHeader({ alg: "ES256", kid: o.keyId }).setIssuer(o.teamId).setIssuedAt(t).setExpirationTime(t + 30 * 86400).setAudience("https://appleid.apple.com").setSubject(o.clientId).sign(key);
    kept = { at: t, jwt };
    return jwt;
  };
}

/** `verify` checks Apple's token and spends the nonce (auth.ts). `secret` signs the sessions. */
export function accounts(db: Sql, secret: string, verify: (token: string, nonce: string | undefined) => Promise<boolean>, baseURL = "https://api.getore.app", web?: AppleWeb, closed = false): Accounts {
  /** Tokens whose check failed because Apple's keys couldn't be had (verifyIdToken below). */
  const down = new Set<string>();
  const options = {
    baseURL,
    secret,
    database: { dialect: dialect(db), type: "sqlite" as const, transaction: false },
    telemetry: { enabled: false },
    logger: { level: "error" as const },
    // Ore's own limits are on its own routes (handler.ts), kept in the database.
    rateLimit: { enabled: false },
    advanced: { ipAddress: { disableIpTracking: true } },
    session: { expiresIn: SESSION_DAYS * 86400, updateAge: 86400 },
    user: { additionalFields: { plan: { type: "string" as const, defaultValue: "free", input: false } } },
    socialProviders: {
      apple: async () => ({
        // The iPhone's sign-in is an identity token, checked by `verify`; the Mac's is Apple's web flow, which needs
        // a Services ID and its secret (`web`). Without them that flow is off (webStart) and these are never used.
        clientId: web?.clientId ?? "com.tylerpoelking.ore",
        clientSecret: web ? await web.clientSecret() : "unused",
        // better-auth turns a throw here into a refusal; Apple's keys being out of reach is kept apart (`down`), so
        // the caller is told to try again rather than that the sign-in was bad.
        // No email or name asked of Apple (better-auth asks for both by default): Ore keeps neither (D404).
        disableDefaultScope: true,
        // Sign-ups closed (D-new-sign-ups-closed): a person with an account signs in, nobody new gets one, from the app or the browser.
        disableSignUp: closed,
        verifyIdToken: (token: string, nonce?: string) =>
          verify(token, nonce).catch((e) => {
            if (e instanceof KeysUnavailable) down.add(token);
            throw e;
          }),
        // better-auth wants an email for every account; Apple's isn't kept (above), so this stands in for it.
        mapProfileToUser: (p: { sub?: unknown }) => ({ email: `${String(p.sub)}@apple.users.getore.app`, name: "", emailVerified: false }),
      }),
    },
    databaseHooks: {
      account: {
        create: { before: async (a: Record<string, unknown>) => ({ data: { ...a, ...NO_TOKENS } }) },
        update: { before: async (a: Record<string, unknown>) => ({ data: { ...a, ...NO_TOKENS } }) },
      },
      session: { create: { before: async (s: Record<string, unknown>) => ({ data: { ...s, userAgent: null } }) } },
    },
    // A failed web sign-in lands on Ore's own page, which tells him to try again in the app.
    onAPIError: { errorURL: `${baseURL}/auth/failed` },
    plugins: [bearer({ requireSignature: true })],
  };
  const auth = betterAuth(options);
  // The tables are made, or brought up to better-auth's version, before the first sign-in or session is read.
  let made: Promise<void> | undefined;
  const ready = () =>
    (made ??= getMigrations(options).then((m) => m.runMigrations()).catch((e: unknown) => {
      made = undefined;
      throw e;
    }));
  const person = async (user: string) => {
    const ways = await (await auth.$context).internalAdapter.findAccounts(user);
    const first = ways.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))[0];
    return first ? `${first.providerId}:${first.accountId}` : null;
  };
  db.run("CREATE TABLE IF NOT EXISTS handoffs (code TEXT PRIMARY KEY, challenge TEXT NOT NULL, session TEXT NOT NULL, exp INTEGER NOT NULL)");
  const seconds = () => Math.floor(Date.now() / 1000);
  const self: Accounts = {
    handOff(session, challenge) {
      db.run("DELETE FROM handoffs WHERE exp <= ?", seconds());
      const code = randomBytes(24).toString("base64url");
      db.run("INSERT INTO handoffs (code, challenge, session, exp) VALUES (?, ?, ?, ?)", code, challenge, session, seconds() + 120);
      return code;
    },
    async exchange(code, verifier) {
      const row = db.get<{ challenge: string; session: string; exp: number }>("SELECT challenge, session, exp FROM handoffs WHERE code = ?", code);
      // Spent whatever happens next: a code is tried once.
      db.run("DELETE FROM handoffs WHERE code = ?", code);
      if (!row || row.exp <= seconds()) return null;
      const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))).toString("hex");
      return hash === row.challenge && (await self.open(row.session)) ? row.session : null;
    },
    async signInApple(token, nonce) {
      await ready();
      down.delete(token);
      try {
        const res = await auth.api.signInSocial({ body: { provider: "apple", idToken: { token, nonce } }, returnHeaders: true });
        const session = res.headers.get("set-auth-token");
        const user = res.response && "user" in res.response ? res.response.user : undefined;
        if (!session || !user) return null;
        const id = await person(user.id);
        return id ? { session, account: { id, plan: (user as { plan?: string }).plan ?? "free", user: user.id } } : null;
      } catch (e) {
        if (down.delete(token)) throw new KeysUnavailable("Apple's keys couldn't be fetched");
        // better-auth's words for a sign-in that would have made an account.
        if (closed && e instanceof Error && /signup disabled/i.test(e.message)) return "closed";
        // Why is the server's to know (its log), not the caller's.
        console.error("sign-in refused:", e instanceof Error ? e.message : e);
        return null;
      }
    },
    async open(session) {
      await ready();
      const found = await auth.api.getSession({ headers: new Headers({ authorization: `Bearer ${session}` }) }).catch(() => null);
      if (!found) return null;
      const id = await person(found.user.id);
      return id ? { id, plan: (found.user as { plan?: string }).plan ?? "free", user: found.user.id } : null;
    },
    async webStart(callbackURL, errorURL) {
      if (!web) return null;
      await ready();
      const res = await auth.api.signInSocial({ body: { provider: "apple", callbackURL, errorCallbackURL: errorURL }, returnHeaders: true });
      const url = res.response && "url" in res.response ? res.response.url : undefined;
      return url ? { url, cookies: res.headers.getSetCookie() } : null;
    },
    async callback(req) {
      await ready();
      return auth.handler(req);
    },
    async fromBrowser(headers) {
      await ready();
      const cookie = (headers.get("cookie") ?? "").split(";").map((c) => c.trim().split("=")).find(([k]) => k === "__Secure-better-auth.session_token" || k === "better-auth.session_token");
      const token = cookie && decodeURIComponent(cookie.slice(1).join("="));
      return token && (await self.open(token)) ? token : null;
    },
    async end(session) {
      await ready();
      await auth.api.signOut({ headers: new Headers({ authorization: `Bearer ${session}` }) });
    },
    async remove(account) {
      await ready();
      await (await auth.$context).internalAdapter.deleteUser(account.user);
    },
  };
  return self;
}
