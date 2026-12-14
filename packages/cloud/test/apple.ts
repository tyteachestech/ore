import type { AppleWeb } from "../src/accounts.ts";
import { cloudAuth, type Auth } from "../src/auth.ts";
import { sqlite } from "../src/sqlite.ts";
import type { Sql } from "../src/sql.ts";

/** Sign in with Apple for the tests: Apple's keys are a pair made here, and `token` writes what Apple's
 *  identity token would hold. `as(sub)` signs a person in the way the app does and gives their session. */
const b64 = (v: unknown) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const RSA = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
export const pair = (await crypto.subtle.generateKey(RSA, true, ["sign", "verify"])) as CryptoKeyPair;
export const other = (await crypto.subtle.generateKey(RSA, true, ["sign", "verify"])) as CryptoKeyPair;
export const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "test-key" };
/** A time in Apple's tokens; the tests' Auth reads its clock. */
export const NOW = Math.floor(Date.now() / 1000);

export async function token(claims: Record<string, unknown> = {}, by = pair, header: Record<string, unknown> = {}) {
  const head = b64({ alg: "RS256", kid: "test-key", ...header });
  const body = b64({ iss: "https://appleid.apple.com", aud: "com.tylerpoelking.ore.phone", sub: "001.abc", iat: NOW - 10, exp: NOW + 600, ...claims });
  const sig = await crypto.subtle.sign(RSA.name, by.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${Buffer.from(sig).toString("base64url")}`;
}

export const sha = async (v: string) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))).toString("hex");

export function testAuth(o: { db?: Sql; now?: () => number; keys?: Auth["keys"]; secret?: string; web?: AppleWeb; closed?: boolean } = {}) {
  const auth = cloudAuth({ web: o.web, closed: o.closed, db: o.db ?? sqlite(":memory:"), secret: o.secret ?? "s".repeat(32), audience: ["com.tylerpoelking.ore", "com.tylerpoelking.ore.phone"], keys: o.keys ?? (async () => [jwk]), now: o.now ?? (() => NOW), baseURL: "http://localhost" });
  /** The person `sub` signed in: their session. */
  const as = async (sub = "001.abc") => {
    const nonce = await auth.nonces.issue();
    const done = await auth.accounts.signInApple(await token({ sub, nonce: await sha(nonce) }), nonce);
    if (!done || done === "closed") throw new Error(`${sub} couldn't sign in`);
    return done.session;
  };
  return { auth, as };
}
