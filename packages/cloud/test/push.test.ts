// Ore Sync's silent push (packages/cloud/src/push.ts): which of a library's iPhones to wake after a write, no more
// often than Apple allows (one now, the last of a burst later), and the call to Apple itself.
import { expect, test } from "bun:test";
import { apns, devices, GAP, RETRY, wroteIt } from "../src/push.ts";
import { sqlite } from "../src/sqlite.ts";

const TOKEN = (n: number) => String(n).padStart(2, "0").repeat(32);

test("a write wakes every other device at once, then the last of a burst once the gap has passed", () => {
  const d = devices(sqlite(":memory:"));
  const phone = d.add(TOKEN(1), 0);
  const ipad = d.add(TOKEN(2), 0);
  // The phone wrote: only the iPad is woken.
  expect(d.wrote(phone, 1000)).toEqual([TOKEN(2)]);
  // The Mac writes twice more within the gap: the phone is woken now, the iPad later, once.
  expect(d.wrote(null, 2000)).toEqual([TOKEN(1)]);
  expect(d.wrote(null, 3000)).toEqual([]);
  expect(d.next()).toBe(1000 + GAP);
  expect(d.due(1000 + GAP - 1)).toEqual([]);
  expect(d.due(1000 + GAP)).toEqual([TOKEN(2)]);
  expect(d.next()).toBe(2000 + GAP);
  expect(d.due(2000 + GAP)).toEqual([TOKEN(1)]);
  expect(d.next()).toBeNull();
  expect(ipad).not.toBe(phone);
});

test("the same token again is the same device; a library keeps its five newest; a device can leave", () => {
  const d = devices(sqlite(":memory:"));
  const first = d.add(TOKEN(1), 0);
  expect(d.add(TOKEN(1), 5)).toBe(first);
  for (let i = 2; i <= 6; i++) d.add(TOKEN(i), i);
  expect(d.wrote(null, 100).sort()).toEqual([2, 3, 4, 5, 6].map(TOKEN));
  const six = d.add(TOKEN(6), 7);
  d.remove(six);
  d.forget(TOKEN(5));
  expect(d.wrote(null, 100 + GAP).sort()).toEqual([2, 3, 4].map(TOKEN));
});

async function p8() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  return { pem: `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g)!.join("\n")}\n-----END PRIVATE KEY-----\n`, pub: pair.publicKey };
}

test("Apple is asked for a background push with a signed token; a token Apple doesn't know is tried on the sandbox", async () => {
  const { pem, pub } = await p8();
  const asked: { url: string; headers: Record<string, string>; body: string }[] = [];
  const go = (async (url: string, init: RequestInit) => {
    asked.push({ url, headers: init.headers as Record<string, string>, body: String(init.body) });
    if (url.startsWith("https://api.push.apple.com")) return Response.json({ reason: "BadDeviceToken" }, { status: 400 });
    return new Response(null, { status: 200 });
  }) as unknown as typeof fetch;
  const send = apns({ keyId: "NXC7KU6U9N", teamId: "229SB9CKNF", key: pem, topic: "com.tylerpoelking.ore.phone" }, go, () => 1_700_000_000_000);
  expect(await send(TOKEN(1))).toBe("sent");
  expect(asked.map((a) => a.url)).toEqual([`https://api.push.apple.com/3/device/${TOKEN(1)}`, `https://api.sandbox.push.apple.com/3/device/${TOKEN(1)}`]);
  const h = asked[0]!.headers;
  expect(h["apns-push-type"]).toBe("background");
  expect(h["apns-priority"]).toBe("5");
  expect(h["apns-topic"]).toBe("com.tylerpoelking.ore.phone");
  expect(JSON.parse(asked[0]!.body)).toEqual({ aps: { "content-available": 1 } });
  const [head, claims, sig] = h.authorization!.replace("bearer ", "").split(".");
  expect(JSON.parse(Buffer.from(head!, "base64url").toString())).toEqual({ alg: "ES256", kid: "NXC7KU6U9N" });
  expect(JSON.parse(Buffer.from(claims!, "base64url").toString())).toEqual({ iss: "229SB9CKNF", iat: 1_700_000_000 });
  expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, Buffer.from(sig!, "base64url"), new TextEncoder().encode(`${head}.${claims}`))).toBe(true);
  // The sandbox is remembered for that token.
  await send(TOKEN(1));
  expect(asked.at(-1)!.url).toStartWith("https://api.sandbox.push.apple.com");
});

test("a token Apple says is gone is said so; any other failure is just a failure", async () => {
  const { pem } = await p8();
  let status = 410;
  const go = (async () => Response.json({ reason: status === 410 ? "Unregistered" : "TooManyRequests" }, { status })) as unknown as typeof fetch;
  const send = apns({ keyId: "K", teamId: "T", key: pem, topic: "t" }, go);
  expect(await send(TOKEN(1))).toBe("gone");
  status = 429;
  expect(await send(TOKEN(2))).toBe("failed");
  const broken = (async () => {
    throw new Error("offline");
  }) as unknown as typeof fetch;
  expect(await apns({ keyId: "K", teamId: "T", key: pem, topic: "t" }, broken)(TOKEN(3))).toBe("failed");
});

test("a wake Apple didn't take is tried again no sooner than a minute on; the signed token is kept for the next object", async () => {
  const d = devices(sqlite(":memory:"));
  d.add(TOKEN(1), 0);
  expect(d.wrote(null, 1000)).toEqual([TOKEN(1)]);
  // No sooner than a minute on, however many writes come meanwhile (F-new-refused-wake-every-write): the alarm
  // tries then, and a wake refused again waits for a write.
  d.failed(TOKEN(1), 1000);
  expect(d.wrote(null, 2000)).toEqual([]);
  expect(d.wrote(null, 3000)).toEqual([]);
  expect(d.next()).toBe(1000 + RETRY);
  expect(d.due(1000 + RETRY)).toEqual([TOKEN(1)]);
  d.failed(TOKEN(1), 1000 + RETRY);
  expect(d.next()).toBeNull();
  expect(d.wrote(null, 1000 + 2 * RETRY)).toEqual([TOKEN(1)]);
  // Writes that came while Apple was still being asked booked a later wake: a refusal keeps it, a minute on.
  const at = 1000 + 2 * RETRY;
  expect(d.wrote(null, at + 100)).toEqual([]);
  d.failed(TOKEN(1), at + 200);
  expect(d.next()).toBe(at + 200 + RETRY);
  const { pem } = await p8();
  const store: { v: { jwt: string; at: number } | null } = { v: null };
  const kept = { get: async () => store.v, set: async (v: { jwt: string; at: number }) => void (store.v = v) };
  const auths: string[] = [];
  const go = (async (_: string, init: RequestInit) => (auths.push((init.headers as Record<string, string>).authorization!), new Response(null, { status: 200 }))) as unknown as typeof fetch;
  const k = { keyId: "K", teamId: "T", key: pem, topic: "t" };
  await apns(k, go, () => 1_000_000, kept)(TOKEN(1));
  // A new object (the old one put away) 10 minutes later signs nothing new.
  await apns(k, go, () => 1_000_000 + 10 * 60_000, kept)(TOKEN(1));
  expect(auths[1]).toBe(auths[0]);
  // Past 40 minutes it signs again.
  await apns(k, go, () => 1_000_000 + 41 * 60_000, kept)(TOKEN(1));
  expect(auths[2]).not.toBe(auths[0]);
});

test("only the request that wrote counts as a write: a read that was waiting while another device wrote wakes nobody (F-new-phone-woken-by-own-write)", () => {
  expect(wroteIt("PUT", 200)).toBe(true);
  expect(wroteIt("DELETE", 200)).toBe(true);
  // The Mac's read of a file, or its write the server refused, during which the iPhone's own write landed.
  expect(wroteIt("GET", 200)).toBe(false);
  expect(wroteIt("PUT", 409)).toBe(false);
});
