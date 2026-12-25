// What comes back from a page is checked before it becomes a source: a bot check, a login wall or a
// page with next to no text is refused with what to do next, never saved as if it were the content.
// Metadata a page gets wrong (a sentence as the author, a list of dates) is left blank instead.

/** Advice for an unreachable host. A wrapper may have refused the link itself (Ore Cloud's guard on
 *  private addresses names its error "Refused"), so keep its own explanation in that case (F764). */
export const unreachable = (host: string) => (e: unknown): never => {
  throw e instanceof Error && e.name === "Refused" ? e : new Error(`Couldn’t reach ${host}. Check your connection and try again.`);
};

/** Below this many words a page is not something to read: a wall, a shell built in the browser. */
export const MIN_WORDS = 50;

/** Chinese and Japanese letters. */
const CJK_SCRIPTS = "\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}";

/** Thai, Lao, Khmer and Burmese: written without spaces between words, which run to about four letters. */
const UNSPACED = /[\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/gu;

/** Words in any script. Chinese and Japanese put no spaces between words, so each of their characters counts
 *  as one; Thai and its neighbours put none either, so every four of their letters do (Codex sweep 4). */
export function wordCount(md: string): number {
  const text = md.replace(/!\[(?:\\.|[^\]\\\n]|\n(?!\s*\n))*\]\([^)]*\)/g, " ").replace(/\]\([^)]*\)/g, "]");
  const CJK = new RegExp(`[${CJK_SCRIPTS}]`, "gu");
  const spaced = text.replace(CJK, " ").replace(UNSPACED, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return spaced + (text.match(CJK)?.length ?? 0) + Math.round((text.match(UNSPACED)?.length ?? 0) / 4);
}

// Chinese and Japanese letters, punctuation and full-width forms.
const CJK_END = new RegExp(`[${CJK_SCRIPTS}\\u3000-\\u303f\\uff00-\\uffef]$`, "u");
const CJK_START = new RegExp(`^[${CJK_SCRIPTS}\\u3000-\\u303f\\uff00-\\uffef]`, "u");
/** What goes between two lines joined into one paragraph: a space, except where a Chinese or Japanese
 *  sentence wraps, since those scripts put no space between words. */
export const lineBreakSpace = (before: string, after: string): string => (CJK_END.test(before) && CJK_START.test(after) ? "" : " ");

/** Text with Markdown's own characters escaped, so it reads as what it says: a doubled `$` would
 *  open math, a doubled `~` strikethrough or a code fence. */
export const escapeMarkdown = (s: string) => s.replace(/([\\`*_[\]<>])/g, "\\$1").replace(/([$~])(?=\1)/g, "\\$1");

/** The next step for a page only his browser can open (D96). */
export const FROM_TAB = "add it from the browser (Browser tab in the add box, or `ore add --tab`)";

/** An interrupted download (including an HTTP/2 reset) doesn't tell us who closed it.
 *  Fetch may report the cause on the error itself or under a generic TypeError (F2307). */
export const pageFailure = (host: string, next = FROM_TAB) => (error: unknown): never => {
  let detail = "";
  for (const cause of [error, error instanceof Error ? error.cause : null]) {
    if (!cause || typeof cause !== "object") continue;
    if ("code" in cause) detail += ` ${cause.code}`;
    if (!(cause instanceof Error)) continue;
    if (cause.name === "Refused" || cause.name === "AbortError") throw cause;
    detail += ` ${cause.name} ${cause.message}`;
  }
  if (/\s(?:ENETDOWN|ENETUNREACH|EHOSTUNREACH|ENOTFOUND|EAI_AGAIN|NetworkUnreachable|network (?:is )?(?:unreachable|down)|offline)\b/i.test(detail))
    return unreachable(host)(error);
  const why = /\s(?:ETIMEDOUT|TimeoutError|timed out)\b/i.test(detail) ? `Loading ${host} timed out.` : `Couldn’t load the page from ${host}.`;
  throw new Error(`${why} Try again, or ${next}.`, { cause: error });
};

export const BOT = /client challenge|just a moment|attention required|verify (?:to continue|you are human)|are you a (?:robot|human)|checking (?:if the site connection is secure|your browser)|security check|access denied|enable javascript and cookies|a required part of this site couldn.t load/i;
const LOGIN = /\b(?:log ?in|sign ?in|sign up|create (?:an|your) account|subscribe to (?:continue|read))\b/i;

/** Why a page can't be kept, as the message to show, or null when it reads as content. */
export function refusal(title: string, markdown: string, host: string): string | null {
  const words = wordCount(markdown);
  if (words < 300 && (BOT.test(title) || BOT.test(markdown.slice(0, 2000))))
    return `${host} showed a bot check instead of the page, so Ore couldn’t read it. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`;
  if (words < MIN_WORDS && LOGIN.test(markdown))
    return `${host} only shows this page to signed-in visitors. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`;
  if (words < MIN_WORDS)
    return `Found almost no text on ${host} (${words} words): the page may be built in the browser or need a sign-in. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`;
  return null;
}

/** A dated post can vanish into a site's home page (F2308). Keep an index he asked for,
 *  a short link, a moved article and even a home page with reading of its own. */
export async function redirectRefusal(html: string, requested: string, final: string): Promise<string | null> {
  if (requested === final) return null;
  const [, date, slug] = new URL(requested).pathname.match(/\/(\d{4}\/\d\d?\/\d\d?)\/([^/]+-[^/]+)\/?$/) ?? [];
  const at = new URL(final);
  if (!slug || !cleanDate(date) || at.search || at.pathname.includes(slug)) return null;

  const { document } = (await import("linkedom")).parseHTML(html);
  const main = document.querySelector('main, [role="main"], [role="feed"]');
  if (!main || document.querySelector('article, [role="article"], [itemprop="articleBody"]')) return null;
  if (document.querySelector('meta[name="author"], meta[property="og:type"][content="article" i], meta[property="article:published_time"]')) return null;
  const home = document.querySelector('link[rel~="home"]')?.getAttribute("href");
  if (at.pathname !== "/" && main.getAttribute("role") !== "feed" && !(home && URL.parse(home, at)?.href === at.href)) return null;

  // Each section sends him to a different page with only a short introduction.
  // Any text outside those links and summaries could be the article itself.
  for (const part of main.querySelectorAll("h1, script, style, nav")) part.remove();
  const targets = new Set<string>();
  for (const heading of main.querySelectorAll("h2, h3, h4")) {
    const anchor = heading.querySelector("a[href]");
    if (!anchor || anchor.textContent?.trim() !== heading.textContent?.trim()) return null;
    const href = anchor.getAttribute("href");
    const link = href && URL.parse(href, at);
    if (!link || !/^https?:$/.test(link.protocol) || (link.origin === at.origin && link.pathname === at.pathname)) return null;
    const intro = heading.nextElementSibling;
    if (intro?.tagName !== "P" || wordCount(intro.textContent ?? "") >= MIN_WORDS) return null;
    targets.add(link.origin + link.pathname);
    heading.remove();
    intro.remove();
  }
  return targets.size >= 3 && !main.textContent?.trim()
    ? `That article link led to a page of links. Find the article in your browser and ${FROM_TAB}, or paste its text here instead.`
    : null;
}

/** A file's author unless it is only a tool's or a template's default name ("anonymous" is ReportLab's). */
export const fileAuthor = (a: string | undefined): string | undefined =>
  a?.trim() && !/^(python-(docx|pptx)|openpyxl|microsoft office user|windows user|user|owner|author|unknown|anonymous|administrator|admin)$/i.test(a.trim()) ? a.trim() : undefined;

/** Authors as a reader names them, from a book's creators or a file's author field. A creator a tool left as its default ("Unknown") is no one, and a
 *  library manager's sort form, several in one ("Lovett, Marsha C.;Bridges, Michael W."), is turned back
 *  to the names on the cover (corpus run 2026-11-28). */
export function authorList(creators: string[], { field = false } = {}): string | undefined {
  // An EPUB creator is one person, so "Last, First" is its sort form. A PDF's Author field is free text: "Strunk,
  // White" there is two people, so it is turned only when it is surely one name in sort form (an initial, as in
  // "Brewer, William F.", or names a library manager joined with ";").
  const sorted = (c: string, given: string) => !field || c.includes(";") || /(?:^|\s)\p{Lu}\.(?:\s|$)/u.test(given);
  const names = creators
    .flatMap((c) => c.split(/\s*;\s*/).map((n) => [c, n] as const))
    .map(([c, n]) => {
      const m = /^([\p{Lu}][\p{L}'’-]+),\s*([\p{Lu}][\p{L}.'’ -]*?)$/u.exec(n.trim());
      return m && m[2]!.split(" ").length <= 3 && sorted(c, m[2]!) && !/^(?:jr|sr|ii|iii|iv|md|phd|inc|ltd|llc)\.?$/i.test(m[2]!) ? `${m[2]} ${m[1]}` : n.trim();
    })
    .filter((n) => fileAuthor(n));
  return names.length ? [...new Set(names)].join(", ") : undefined;
}

/** An author as a page names one, or undefined when it isn't a name: a sentence fragment, a list of initials, a long blurb. */
export function cleanAuthor(a: string | undefined): string | undefined {
  const s = fileAuthor(a?.replace(/\s+/g, " "));
  if (!s || s.length > 120 || !/^[\p{Lu}\p{Lo}\d@]/u.test(s)) return undefined;
  const parts = s.split(/\s*,\s*/);
  if (parts.length > 1 && parts.every((p) => p.replace(/\W/g, "").length <= 3)) return undefined;
  return s;
}

/** A file's metadata title, or undefined when it is only a tool's default or a file name ("Document1",
 *  "Untitled", "Microsoft Word - draft.docx", "1706"): the text's own heading is a better title than those.
 *  Real titles that look alike stay: "Microsoft Word 2019 Step by Step", "Untitled Goose Game", and with
 *  `numbers` (an EPUB, whose title a publisher wrote) a book's bare number, "1984" or "2666". */
export function cleanTitle(t: string | undefined, { numbers = false } = {}): string | undefined {
  const s = t?.replace(/\s+/g, " ").trim();
  if (!s) return undefined;
  if (numbers && /^\d+$/.test(s)) return s;
  // An export link's id or a file name with no spaces ("1diPCNuI9me_eH…?format=pdf&dat=…", a Google Docs PDF's,
  // 1,004 letters long: corpus run 2026-11-28) names no one's work.
  // ASCII only: a long Chinese or Japanese title has no spaces either, and may hold a number.
  if (/^[\x21-\x7e]{25,}$/.test(s) && /[\d?&=_]/.test(s)) return undefined;
  // A file's name left in the title field ("MIT6_0001F16_Welcome", lecture slides saved as a PDF): one word
  // with an underscore and a number.
  if (/^[\x21-\x7e]+$/.test(s) && /_/.test(s) && /\d/.test(s)) return undefined;
  const junk = /^(?:\d+|[\w.-]+\.(?:docx?|pptx?|pdf|dvi|e?ps|tex|indd|qxd|qxp|p65|md|txt|pages|key|xlsx?|csv|numbers|png|jpe?g|tiff?|svg)|arxiv:\S+.*|book\s*\d+|sheet\s*\d+|microsoft (?:word|powerpoint) - .*|powerpoint presentation|untitled(?:[ -]+(?:document|presentation|deck|\d+))*|(?:new )?(?:document|presentation|slide)\s*\d*)$/i;
  return junk.test(s) ? undefined : s;
}

/** A date as a page gives one, or undefined unless it is one real date ("1 month ago", "Elapsed00:00" and lists are dropped). */
export function cleanDate(d: string | undefined): string | undefined {
  const s = d?.trim();
  if (!s || s.length > 40 || (s.match(/\d{4}/g) ?? []).length !== 1 || Number.isNaN(Date.parse(s))) return undefined;
  return s;
}

/** Ruby (a reading set over Japanese or Chinese letters) as the letters with their reading after them in
 *  brackets, 東京（とうきょう）, the way books without ruby print it: the reader shows no raw HTML (Codex sweep 4). */
export const flattenRuby = (html: string): string =>
  html.replace(/<ruby\b[^>]*>([\s\S]*?)<\/ruby>/gi, (_, inner: string) => {
    const parts = inner.replace(/<rp\b[^>]*>[\s\S]*?<\/rp>/gi, "").split(/<rt\b[^>]*>([\s\S]*?)<\/rt>/i);
    const text = (s = "") => s.replace(/<[^>]+>/g, "").trim();
    let out = "";
    for (let i = 0; i < parts.length; i += 2) out += text(parts[i]) + (parts[i + 1] !== undefined && text(parts[i + 1]) ? `（${text(parts[i + 1])}）` : "");
    return out;
  });
