/** Whether a file is a feed, by its own first tag: a server may call it plain XML, under an address that says nothing. */
export const isFeedText = (text: string) => /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*|<\?xml-stylesheet[^>]*>\s*)*<(?:[\w.-]+:)?(?:rss|feed|RDF)\b/.test(text.slice(0, 3000));

/** Why a feed's own link can't be a source. An error reaches the app as its words, and the Add box follows a link refused
 *  with these. */
export const FEED_REFUSAL = "That’s a podcast or blog feed, not one episode or post. Add the link of the episode or post you want instead.";

/** YouTube's feed server answers 404 or 500 about half the time (2026-11): its feeds get a second try,
 *  then are read through yt-dlp from the channel's Videos tab (`channelVideos`). */
export const YT_FEED = /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?channel_id=([\w-]+)/;

/** keep.md's feed of an X account answers 404 "X profile not found." at random for an account that is there
 *  (2026-12-04: 1 to 4 of 5 asks, half a second apart): its feeds get three tries. */
export const KEEP_FEED = /^https:\/\/keep\.md\/api\/x-rss\//;
