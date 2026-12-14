import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/** Ore Cloud fetches the links people send it, so a link must never reach the server's own network: its
 *  loopback, the LAN, or the cloud's metadata address (#549 review, `/security-and-hardening`). Every
 *  fetch the import makes (the page, its images, a redirect's next hop) goes through this: the host is
 *  resolved first, and any private address refuses it. Left open: a name that resolves to a public address
 *  here and a private one a moment later (DNS rebinding). On Cloudflare (D402) the import Container runs alone, with
 *  nothing of Ore's on a network beside it and none of its secrets; the live-server pass checks what it can reach. */

/** Whether an address is one only the server's own network can reach. */
export function isPrivate(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split(".").map(Number) as [number, number, number];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19))
      // Reserved, never public: IETF protocol assignments and the three documentation blocks.
      || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
  }
  const g = groups(ip);
  if (!g) return true;
  const v4 = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255].join(".");
  // An IPv4 address mapped into IPv6 (`::ffff:127.0.0.1`, which a URL writes `::ffff:7f00:1`) is that IPv4 one.
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPrivate(v4(g[6]!, g[7]!));
  // 6to4 (2002::/16) carries an IPv4 address in its next 32 bits.
  if (g[0] === 0x2002) return isPrivate(v4(g[1]!, g[2]!));
  // Only global unicast (2000::/3) goes out. That leaves out loopback, unique-local, link-local, multicast, and the
  // other ways an IPv4 address hides in IPv6 (NAT64 64:ff9b::, IPv4-compatible ::7f00:1). Teredo (2001::/32) hides
  // one too, and 2001:db8::/32 is for documentation.
  return g[0]! < 0x2000 || g[0]! > 0x3fff || (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8));
}

/** An IPv6 address as its eight 16-bit groups, or undefined if it isn't one. */
function groups(ip: string): number[] | undefined {
  if (isIP(ip) !== 6) return undefined;
  let s = ip.toLowerCase().replace(/%.*$/, "");
  // A dotted IPv4 tail (`::ffff:127.0.0.1`) is two groups.
  s = s.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) => `${((+a << 8) | +b).toString(16)}:${((+c << 8) | +d).toString(16)}`);
  const [head, tail] = s.split("::") as [string, string | undefined];
  const part = (p: string | undefined) => (p ? p.split(":").map((h) => parseInt(h, 16)) : []);
  const h = part(head), t = part(tail);
  return tail === undefined ? h : [...h, ...Array(8 - h.length - t.length).fill(0), ...t];
}

/** A link the guard won't open. Named, so core's add keeps these words instead of "Couldn't reach…" (F764). */
const refused = (why: string) => Object.assign(new Error(why), { name: "Refused" });

type Resolve = (host: string) => Promise<string[]>;
const dns: Resolve = async (host) => (await lookup(host, { all: true })).map((a) => a.address);

const MAX_HOPS = 5;

/** `fetch`, but only to public addresses, following redirects itself so each hop is checked. */
export function guarded(real: typeof fetch, resolve: Resolve = dns): typeof fetch {
  const check = async (url: URL) => {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw refused(`Ore's server only opens web links, not ${url.protocol}`);
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const ips = isIP(host) ? [host] : await resolve(host);
    if (!ips.length || ips.some(isPrivate)) throw refused(`Ore's server can't open ${url.host}: it isn't on the public web.`);
  };
  return (async (input: string | URL | Request, init?: RequestInit) => {
    let url = new URL(input instanceof Request ? input.url : String(input));
    const follow = (init?.redirect ?? "follow") === "follow";
    for (let hop = 0; ; hop++) {
      await check(url);
      const res = await real(url, { ...init, redirect: "manual" });
      const to = res.headers.get("location");
      if (!follow || res.status < 300 || res.status >= 400 || !to) return res;
      if (hop >= MAX_HOPS) throw refused("That link redirects too many times.");
      await res.body?.cancel().catch(() => {});
      url = new URL(to, url);
    }
  }) as typeof fetch;
}
