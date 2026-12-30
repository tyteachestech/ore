/** Whether a file is a feed, by its own first tag: a server may call it plain XML, under an address that says nothing. */
export const isFeedText = (text: string) => /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*|<\?xml-stylesheet[^>]*>\s*)*<(?:[\w.-]+:)?(?:rss|feed|RDF)\b/.test(text.slice(0, 3000));

/** Why a feed's own link can't be a source. An error reaches the app as its words, and the Add box follows a link refused
 *  with these. */
export const FEED_REFUSAL = "That’s a podcast or blog feed, not one episode or post. Add the link of the episode or post you want instead.";

/** Whether an address reads as a feed's ("/feed", "feeds.site.com", "/rss.xml"): one whose server turned Ore away is still
 *  worth asking as a feed, which YouTube's and others answer at the second try or to the right question. */
export const feedAddress = (url: string) => /[/._-](?:feeds?|rss|atom)(?:[/.?]|$)|\.xml\b/i.test(url);
