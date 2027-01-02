// A thread on Bluesky or Mastodon, from the address of any of its posts. Their pages are drawn by a script, but both answer
// anyone who asks for a public post. It comes in as the author wrote it: their own posts in a row, with their pictures and
// links, and no one else's replies.

interface Post { html: string; text: string; at: string }
export interface Thread { title: string; author: string; published?: string; html: string }

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const link = (href: string, words: string) => (/^https?:\/\//.test(href) ? `<a href="${esc(href)}">${esc(words)}</a>` : esc(words));
const paragraphs = (html: string) => html.split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p>${p.trim().replace(/\n/g, "<br>")}</p>`).join("");
const picture = (src: string, alt: string) => (/^https:\/\//.test(src) ? `<figure><img src="${esc(src)}" alt="${esc(alt)}"></figure>` : "");

export async function ask<T>(url: string): Promise<T | undefined> {
  const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  return res?.ok && /json/.test(res.headers.get("content-type") ?? "") ? ((await res.json().catch(() => undefined)) as T | undefined) : undefined;
}

/** The thread's first sentence, to call it by. */
function named(text: string, author: string): string {
  const said = text.replace(/https?:\/\/\S+/g, "").replace(/^(?:🧵|\(?1\/\d*\)?|@\S+(?=\s)|\s)+/u, "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).find((l) => /\p{L}/u.test(l)) ?? "";
  const first = /^.{12,90}?[.!?…](?=\s|$)/u.exec(said)?.[0] ?? said;
  const short = first.length > 90 ? `${first.slice(0, 90).replace(/\s+\S*$/, "")}…` : first.replace(/[.:]+$/, "");
  return short || `A post by ${author}`;
}

const page = (posts: Post[], author: string): Thread => ({
  title: named(posts[0]!.text, author), author, published: posts[0]!.at.slice(0, 10) || undefined,
  html: `<html><body><article>${posts.map((p) => p.html).join("\n")}</article></body></html>`,
});

// ---- Bluesky

interface BskyView {
  uri: string;
  author: { did: string; handle: string; displayName?: string; labels?: { val: string }[] };
  record: { text?: string; createdAt?: string; facets?: { index: { byteStart: number; byteEnd: number }; features: { $type: string; uri?: string; did?: string }[] }[] };
  embed?: BskyEmbed;
}
interface BskyEmbed {
  $type: string;
  images?: { fullsize: string; alt?: string }[];
  external?: { uri: string; title?: string; description?: string };
  media?: BskyEmbed;
  record?: { author?: BskyView["author"]; value?: BskyView["record"]; record?: { author?: BskyView["author"]; value?: BskyView["record"] } };
}
interface BskyThread { $type?: string; post?: BskyView; parent?: BskyThread; replies?: BskyThread[] }

/** A post's words with its links in place: Bluesky marks them by bytes, and shows an address cut short. */
function bskyText({ text = "", facets = [] }: BskyView["record"]): string {
  const bytes = new TextEncoder().encode(text), words = (a: number, b?: number) => new TextDecoder().decode(bytes.subarray(a, b));
  let at = 0, out = "";
  for (const f of [...facets].sort((a, b) => a.index.byteStart - b.index.byteStart)) {
    const to = f.features.find((x) => x.uri)?.uri;
    if (!to || f.index.byteStart < at) continue;
    out += esc(words(at, f.index.byteStart)) + link(to, words(f.index.byteStart, f.index.byteEnd));
    at = f.index.byteEnd;
  }
  return paragraphs(out + esc(words(at)));
}

function bskyEmbed(e: BskyEmbed | undefined, text: string, from: string): string {
  if (!e) return "";
  const quoted = e.record?.record ?? e.record;
  return [
    ...(e.images ?? []).map((i) => picture(i.fullsize, i.alt ?? "")),
    e.external && !text.includes(e.external.uri) ? `<p>${link(e.external.uri, e.external.title || e.external.uri)}</p>` : "",
    /video/.test(e.$type) ? `<p>${link(from, "Video in this post")}</p>` : "",
    bskyEmbed(e.media, text, from),
    quoted?.value?.text && quoted.author ? `<blockquote><p><strong>${esc(quoted.author.displayName || quoted.author.handle)}</strong></p>${bskyText(quoted.value)}</blockquote>` : "",
  ].join("");
}

async function bluesky(handle: string, key: string): Promise<Thread | undefined> {
  const api = "https://public.api.bsky.app/xrpc/";
  const did = handle.startsWith("did:") ? handle : (await ask<{ did?: string }>(`${api}com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`))?.did;
  const got = did && (await ask<{ thread?: BskyThread }>(`${api}app.bsky.feed.getPostThread?uri=${encodeURIComponent(`at://${did}/app.bsky.feed.post/${key}`)}&depth=1000&parentHeight=1000`))?.thread;
  // Some people ask that only signed-in readers see their posts.
  if (!got || !got.post || got.post.author.labels?.some((l) => l.val === "!no-unauthenticated")) return undefined;
  const mine = (t?: BskyThread): t is BskyThread & { post: BskyView } => t?.post?.author.did === got.post!.author.did;
  const row: BskyView[] = [got.post];
  let up = got.parent;
  for (; mine(up); up = up.parent) row.unshift(up.post);
  for (let t: BskyThread = got; ; ) {
    const next: BskyThread | undefined = (t.replies ?? []).filter(mine).sort((a, b) => (a.post.record.createdAt ?? "").localeCompare(b.post.record.createdAt ?? ""))[0];
    if (!next) break;
    row.push(next.post!);
    t = next;
  }
  const author = got.post.author.displayName || got.post.author.handle;
  const posts = row.map((p): Post => {
    const html = bskyText(p.record);
    return { html: html + bskyEmbed(p.embed, html, `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split("/").pop()}`), text: p.record.text ?? "", at: p.record.createdAt ?? "" };
  });
  // An answer to someone: what it answers, above it.
  if (up?.post) posts[0]!.html = `<blockquote><p><strong>${esc(up.post.author.displayName || up.post.author.handle)}</strong></p>${bskyText(up.post.record)}</blockquote>${posts[0]!.html}`;
  return page(posts, author);
}

// ---- Mastodon

interface Toot {
  id: string; created_at: string; content: string; visibility: string; in_reply_to_id: string | null;
  account: { id: string; display_name?: string; username: string };
  media_attachments?: { type: string; url?: string; description?: string | null }[];
  card?: { url: string; title?: string } | null;
}

async function mastodon(origin: string, id: string): Promise<Thread | undefined> {
  const api = `${origin}/api/v1/statuses/`, first = await ask<Toot>(api + id);
  if (!first?.account?.id || typeof first.content !== "string" || !/^(?:public|unlisted)$/.test(first.visibility)) return undefined;
  const mine = (t: Toot) => t.account.id === first.account.id;
  const around = (of: string) => ask<{ ancestors: Toot[]; descendants: Toot[] }>(`${api}${of}/context`);
  let near = await around(id);
  const row = [first];
  // A long thread is answered a part at a time, 40 posts back and 60 on.
  for (let back = near, rounds = 0; back && rounds < 20; rounds++) {
    const had = row.length, before = [...back.ancestors];
    while (before.length && mine(before.at(-1)!)) row.unshift(before.pop()!);
    if (row.length === had || before.length || !row[0]!.in_reply_to_id) break;
    back = await around(row[0]!.id);
  }
  for (let rounds = 0; near && rounds < 20; rounds++) {
    const had = row.length;
    for (let next: Toot | undefined; (next = near.descendants.find((t) => mine(t) && t.in_reply_to_id === row.at(-1)!.id)); ) row.push(next);
    if (row.length === had || near.descendants.length < 40) break;
    near = await around(row.at(-1)!.id);
  }
  const author = (first.account.display_name ?? "").replace(/:\w+:/g, "").trim() || first.account.username;
  const plain = (h: string) => h.replace(/<br\s*\/?>|<\/p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  return page(row.map((t): Post => ({
    // An address is shown cut short, with the rest hidden in the page.
    html: t.content.replace(/<span class="(?:invisible|ellipsis)">([^<]*)<\/span>/g, "$1")
      + (t.media_attachments ?? []).map((m) => (m.type === "image" && m.url ? picture(m.url, m.description ?? "") : m.url ? `<p>${link(m.url, "Video in this post")}</p>` : "")).join("")
      + (t.card?.url && !t.content.includes(esc(t.card.url)) ? `<p>${link(t.card.url, t.card.title || t.card.url)}</p>` : ""),
    text: plain(t.content), at: t.created_at,
  })), author);
}

/** The thread a post's address belongs to; none when the address is no post, or the site won't say. */
export async function threadOf(url: string): Promise<Thread | undefined> {
  const sky = /^https:\/\/(?:www\.)?bsky\.app\/profile\/([^/?#]+)\/post\/(\w+)/.exec(url);
  if (sky) return bluesky(decodeURIComponent(sky[1]!), sky[2]!);
  const toot = /^(https:\/\/[^/?#]+)\/(?:@[\w.@-]+|users\/[\w.-]+\/statuses)\/(\d+)\/?(?:[?#].*)?$/.exec(url);
  return toot ? mastodon(toot[1]!, toot[2]!) : undefined;
}
