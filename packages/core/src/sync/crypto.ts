// Ore Sync's encryption (docs/design/ore-sync.md): one random library key that only his devices hold. Each file
// travels sealed with AES-256-GCM, its path inside the seal, under an id the server can't turn back into a name.
// WebCrypto only, so the same code runs in Bun, on the Mac and in the iPhone's WebKit with no dependency.

export interface Keys {
  seal: CryptoKey;
  name: CryptoKey;
}

const text = new TextEncoder();
/** WebCrypto's types want bytes over a plain ArrayBuffer; every Uint8Array here is one. */
const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;
const words = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** A new library key: 32 random bytes, made once, on the first device that turns Ore Sync on. */
export const newLibraryKey = (): Uint8Array => crypto.getRandomValues(new Uint8Array(32));

/** The two working keys, one for sealing files and one for naming them, drawn apart from the library key (HKDF),
 *  so neither use can weaken the other. */
export async function keysFrom(raw: Uint8Array): Promise<Keys> {
  if (raw.byteLength !== 32) throw new Error("A library key is 32 bytes.");
  const root = await crypto.subtle.importKey("raw", buf(raw), "HKDF", false, ["deriveKey"]);
  const draw = (info: string, alg: Parameters<typeof crypto.subtle.deriveKey>[2], use: Parameters<typeof crypto.subtle.deriveKey>[4]) =>
    crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: text.encode(info) }, root, alg, false, use);
  return {
    seal: await draw("ore-sync seal v1", { name: "AES-GCM", length: 256 }, ["encrypt", "decrypt"]),
    name: await draw("ore-sync name v1", { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign"]),
  };
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A file's id on the server: the same path always gives the same id, and the id says nothing of the path. */
export async function fileId(keys: Keys, path: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", keys.name, text.encode(path))));
}

const VERSION = 1;

/** Seals a file's path and bytes. The file's id is bound in (GCM's extra data), so a sealed file handed back
 *  under another id doesn't open. Layout: version byte, 12-byte nonce, then the sealed path length, path and bytes. */
export async function seal(keys: Keys, id: string, path: string, bytes: Uint8Array): Promise<Uint8Array> {
  const name = text.encode(path);
  const plain = new Uint8Array(4 + name.byteLength + bytes.byteLength);
  new DataView(plain.buffer).setUint32(0, name.byteLength);
  plain.set(name, 4);
  plain.set(bytes, 4 + name.byteLength);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: text.encode(id) }, keys.seal, plain));
  const out = new Uint8Array(1 + 12 + sealed.byteLength);
  out[0] = VERSION;
  out.set(iv, 1);
  out.set(sealed, 13);
  return out;
}

/** Opens what `seal` made for this id; throws if it was made under another key or id, or changed on the way. */
export async function open(keys: Keys, id: string, sealed: Uint8Array): Promise<{ path: string; bytes: Uint8Array }> {
  if (sealed[0] !== VERSION || sealed.byteLength < 13 + 16 + 4) throw new Error("This isn't a file Ore Sync sealed.");
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf(sealed.subarray(1, 13)), additionalData: text.encode(id) }, keys.seal, buf(sealed.subarray(13))));
  const length = new DataView(plain.buffer).getUint32(0);
  return { path: words.decode(plain.subarray(4, 4 + length)), bytes: plain.subarray(4 + length) };
}

// The recovery code: the library key in Crockford's base 32 (no I, L, O or U to misread), in groups of four.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** The library key written out to keep on paper: 52 letters and digits in groups of four. */
export function recoveryCode(raw: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of raw) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) out += ALPHABET[(value << (5 - bits)) & 31];
  return out.match(/.{1,4}/g)!.join("-");
}

/** The library key back from a recovery code, forgiving case, spaces and the letters people mix up. */
export function fromRecoveryCode(code: string): Uint8Array {
  const clean = code.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (clean.length !== 52 || /[^0-9A-HJKMNP-TV-Z]/.test(clean)) throw new Error("That isn't a recovery code: it has 52 letters and digits.");
  const out = new Uint8Array(32);
  let bits = 0;
  let value = 0;
  let at = 0;
  for (const ch of clean) {
    value = (value << 5) | ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      if (at < 32) out[at++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return out;
}

/** A file's fingerprint, to tell whether it changed since it last synced. */
export async function hashOf(bytes: Uint8Array): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", buf(bytes))));
}

/** Bytes as text when they are UTF-8 with no NUL, else null (a picture, a PDF). */
export function asText(bytes: Uint8Array): string | null {
  try {
    const s = words.decode(bytes);
    return s.includes("\0") ? null : s;
  } catch {
    return null;
  }
}
