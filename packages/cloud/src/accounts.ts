import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { bearer } from "better-auth/plugins/bearer";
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
  /** Signs in with Apple's identity token and the nonce it was asked with, both checked by `verify`; null when
   *  they don't check out. The account is made, on the free plan, the first time. */
  signInApple(token: string, nonce: string): Promise<{ session: string; account: Account } | null>;
  /** The account a session is for; null when it isn't one of ours, has expired, or its account was deleted. */
  open(session: string): Promise<Account | null>;
  /** Ends one session (signing out on one device). */
  end(session: string): Promise<void>;
  /** Deletes the account: all the server holds about the person. Their sessions stop working with it. */
  remove(account: Account): Promise<void>;
}

const SESSION_DAYS = 30;

/** `verify` checks Apple's token and spends the nonce (auth.ts). `secret` signs the sessions. */
export function accounts(db: Sql, secret: string, verify: (token: string, nonce: string | undefined) => Promise<boolean>, baseURL = "https://api.getore.app"): Accounts {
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
      apple: {
        // Only the app's own sign-in (an identity token), never Apple's web flow, which would need these.
        clientId: "com.tylerpoelking.ore",
        clientSecret: "unused",
        verifyIdToken: (token: string, nonce?: string) => verify(token, nonce),
        // better-auth wants an email for every account; Apple's isn't kept (above), so this stands in for it.
        mapProfileToUser: (p: { sub?: unknown }) => ({ email: `${String(p.sub)}@apple.users.getore.app`, name: "", emailVerified: false }),
      },
    },
    databaseHooks: {
      account: {
        create: { before: async (a: Record<string, unknown>) => ({ data: { ...a, idToken: null, accessToken: null } }) },
        update: { before: async (a: Record<string, unknown>) => ({ data: { ...a, idToken: null, accessToken: null } }) },
      },
      session: { create: { before: async (s: Record<string, unknown>) => ({ data: { ...s, userAgent: null } }) } },
    },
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
  return {
    async signInApple(token, nonce) {
      await ready();
      try {
        const res = await auth.api.signInSocial({ body: { provider: "apple", idToken: { token, nonce } }, returnHeaders: true });
        const session = res.headers.get("set-auth-token");
        const user = res.response && "user" in res.response ? res.response.user : undefined;
        if (!session || !user) return null;
        const id = await person(user.id);
        return id ? { session, account: { id, plan: (user as { plan?: string }).plan ?? "free", user: user.id } } : null;
      } catch (e) {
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
    async end(session) {
      await ready();
      await auth.api.signOut({ headers: new Headers({ authorization: `Bearer ${session}` }) });
    },
    async remove(account) {
      await ready();
      await (await auth.$context).internalAdapter.deleteUser(account.user);
    },
  };
}
