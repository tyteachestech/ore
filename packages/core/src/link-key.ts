// When two links are one page, with nothing that needs the disk or the network: the app asks it before he adds a link.

/** The video ID in a YouTube URL (watch, youtu.be, shorts, embed, live), or null. */
export function youtubeId(url: string | URL): string | null {
  // A saved link may lack its scheme (www.youtube.com/watch?v=…, youtu.be/…): read it as https.
  const bare = typeof url === "string" && !/^[a-z][a-z0-9+.-]*:/i.test(url) ? `https://${url.replace(/^\/\//, "")}` : url;
  const link = typeof bare === "string" ? URL.parse(bare) : bare;
  if (!link || (link.protocol !== "http:" && link.protocol !== "https:")) return null;
  const { hostname, pathname, searchParams } = link;
  const host = hostname.replace(/^(www|m|music)\./, "");
  let id: string | null | undefined;
  if (host === "youtube.com" && (pathname === "/watch" || pathname === "/watch/")) id = searchParams.get("v");
  else if (host === "youtube.com") id = pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})\/?$/)?.[1];
  else if (host === "youtube-nocookie.com") id = pathname.match(/^\/embed\/([\w-]{11})\/?$/)?.[1];
  else if (host === "youtu.be") id = pathname.match(/^\/([\w-]{11})\/?$/)?.[1];
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** The paper an arXiv link names: its abstract, its PDF or its page, in any version, with or without an old paper's
 *  subject (`math.GT/0309136` is `math/0309136`, the one arXiv's listing knows). */
export const arxivId = (url: string): string | undefined =>
  url.match(/^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Za-z-]+)?\/\d{7}))(?:v\d+)?(?:\.pdf)?\/?(?:[?#].*)?$/)?.[1]!.replace(/\.[A-Za-z-]+\//, "/");

// Tags a share or an ad adds to a link (utm_source=chatgpt.com, fbclid…): not part of the page, so a link is
// kept without them, as Raindrop does, and the page added again with other tags is the source already here.
const TRACKING = /^(utm_\w+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|mc_cid|mc_eid|igshid|yclid|_hsenc|_hsmi|mkt_tok)$/i;
export function untracked(url: string): string {
  const [, head, query, hash] = url.match(/^([^?#]*)(?:\?([^#]*))?(#.*)?$/)!;
  if (query === undefined) return url;
  // Only the tags go: the rest of the link is kept exactly as written.
  const kept = query.split("&").filter((p) => p && !TRACKING.test(p.split("=")[0]!));
  return `${head}${kept.length ? `?${kept.join("&")}` : ""}${hash ?? ""}`;
}
/** The same page's link, however it was written: with or without tags, the host in any case, a default port,
 *  http or https, with or without `www.`. For YouTube, the video ID is the link's identity;
 *  for arXiv, the paper's (its abstract, page and PDF are one paper). */
export const linkKey = (url: string) => {
  if (!URL.canParse(url)) return url;
  const u = new URL(untracked(url));
  const video = youtubeId(u);
  if (video) return `youtube.com/watch?v=${video}`;
  const paper = arxivId(url);
  if (paper) return `arxiv.org/abs/${paper}`;
  return `${u.host.replace(/^www\./, "")}${u.pathname}${u.search}${u.hash}`;
};
