/** Whether a file is a feed, by its own first tag: a server may call it plain XML, under an address that says nothing. */
export const isFeedText = (text: string) => {
  const head = text.slice(0, 3000);
  const root = /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*|<\?xml-stylesheet[^>]*>\s*)*<(?:[\w.-]+:)?(rss|feed|RDF)\b/.exec(head)?.[1];
  // RSS 1.0 is RDF, but so is a vocabulary.
  return root === "RDF" ? /purl\.org\/rss\/|my\.netscape\.com\/rdf\/|<channel\b/.test(head) : !!root;
};

/** Why a feed's own link can't be a source. An error reaches the app as its words, and the Add box follows a link refused
 *  with these. */
export const FEED_REFUSAL = "That’s a podcast or blog feed, not one episode or post. Add the link of the episode or post you want instead.";

/** Whether an address reads as a feed's ("/feed", "feeds.site.com", "/rss.xml"): one whose server turned Ore away is still
 *  worth asking as a feed, which YouTube's and others answer at the second try or to the right question. */
export const feedAddress = (url: string) => /[/._?&=-](?:feeds?|rss2?|atom)(?:[/.?#&=]|$)|\.(?:xml|rdf)\b/i.test(url);

/** A whole podcast's page on Apple Podcasts or Spotify: no one episode to read, so it is followed. */
export const showLink = (url: string) => /^https?:\/\/(?:podcasts\.apple\.com\/(?!.*[?&]i=)(?:.+\/)?id\d+|open\.spotify\.com\/(?:intl-\w+\/)?show\/)/.test(url);

/** Whether what was found is the link itself, which can only be followed: a page that names a feed can also be read. */
export const isItself = (found: { url: string } | null | undefined, link: string | null) => !!found && !!link && (found.url === link || showLink(link));
