// Add needs to tell a link to a feed apart from a page that happens to have one.
// Use the same roots as Follow, including a namespaced Atom feed without a .xml URL.
export const isFeedText = (text: string) => /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*|<\?xml-stylesheet[^>]*>\s*)*<(?:[\w.-]+:)?(?:rss|feed|RDF)\b/.test(text.slice(0, 3000));

// CLI errors cross the app bridge as text. Share the exact refusal with the Add box.
export const FEED_LINK_REFUSAL = "That’s a podcast or blog feed, not one episode or post. Add the link of the episode or post you want instead.";
