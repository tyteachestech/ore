import { closeSync, openSync, readSync, statSync } from "node:fs";

// The language of some text, so speech that goes with it is heard in it: a recording rarely says what it speaks, and
// the Mac otherwise hears every one in its own language, which turns another into nonsense.

/** The old three-letter codes some files write that the standard no longer reads. */
const OLD: Record<string, string> = { fre: "fr", ger: "de", dut: "nl", chi: "zh", cze: "cs", gre: "el", rum: "ro", per: "fa" };

const NAMES = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" });

/** A feed's, page's or file's language tag in its usual spelling ("en-us" → "en-US", "spa" → "es"); none when it isn't one. */
export function languageTag(tag: string | undefined): string | undefined {
  try {
    const t = tag?.trim();
    const full = t && Intl.getCanonicalLocales(OLD[t.toLowerCase()] ?? t)[0];
    // A word ("English") or a stand-in ("XXX", "und") is well formed and names no language.
    return full && !/^(?:und|mul|zxx|mis)\b/.test(full) && NAMES.of(full.split("-")[0]!) ? full : undefined;
  } catch {
    return undefined;
  }
}

/** The language a text's script names; none for one written mostly in letters many languages share ("Learn kanji: 日"),
 *  where a word counts as one such letter does. */
export function scriptLanguage(text: string): string | undefined {
  const count = (re: RegExp) => text.match(re)?.length ?? 0;
  const kana = count(/[\p{sc=Hiragana}\p{sc=Katakana}]/gu), hangul = count(/\p{sc=Hangul}/gu), han = count(/\p{sc=Han}/gu);
  const own = kana + hangul + han;
  if (!own || own <= count(/[^\P{L}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Han}ー]+/gu)) return undefined;
  if (hangul > own / 2) return "ko";
  // Japanese is written with Han too, a few kana between; a Chinese text may quote one.
  return kana > own * 0.05 ? "ja" : "zh-CN";
}

/** Each language's commonest little words, which any page of it is full of. */
const COMMON: Record<string, Set<string>> = Object.fromEntries(
  Object.entries({
    en: "the of and to in is that it was for with as his her not i you they this have but my are be or by an from which",
    es: "el la los las de que y en un una por con para como más pero su del se al lo no es sus le ha",
    fr: "le la les des du et est une un dans que pour pas qui sur avec il de en à par ce se au on",
    de: "der die das und ist nicht ein eine mit den dem auf zu sich von war",
    it: "i il lo gli di che e non una un per con del della sono era si la le al da in è nel",
    pt: "o os as do da de que e não uma um para com em no na mais ao seu se por é dos foi",
    // Neighbours of those, or a Dutch book was heard in Spanish ("de", "en", "la", "un" are common to many).
    nl: "de het een en van in is dat die op te niet met zijn er hij aan voor was",
    ca: "el la els les de que i en un una per amb no és del dels més va seu al",
    gl: "o os as do da de que e non unha un para con en no na máis ao seu se por é dos foi",
    ro: "și în de la cu un o nu pe care din că mai să se este pentru lui fost au",
    sv: "och att det som en på är av för med inte den till ett han var jag efter sig från upp vad",
    da: "og at det som en på er af for med ikke den til et han var jeg blev der efter ud nogen mod fra sig hvad op",
    nb: "og at det som en på er av for med ikke den til et han var jeg der ble etter fra ut noen mot å seg hva opp",
  }).map(([k, v]) => [k, new Set(v.split(" "))]),
);

/** How much each of those words says: one several languages share ("de", "la") less than one that is a language's own. */
const WEIGHT = new Map(Object.values(COMMON).flatMap((set) => [...set]).map((w) => [w, 1 / Object.values(COMMON).filter((s) => s.has(w)).length]));

/** The language a text is written in, from its script or its commonest words; none when neither says. */
export function textLanguage(text: string): string | undefined {
  // An address is letters no language has.
  const said = text.slice(0, 50_000).replace(/https?:\S+/g, " ");
  const words = said.toLowerCase().match(/\p{L}+/gu) ?? [];
  const own = words.filter((w) => scriptLanguage(w)).length;
  if (own > words.length / 2) return scriptLanguage(said);
  const says = (lang: string, not?: string) => words.reduce((n, w) => (COMMON[lang]!.has(w) && !(not && COMMON[not]!.has(w)) ? n + WEIGHT.get(w)! : n), 0);
  const [first, second] = Object.keys(COMMON).map((lang) => [lang, says(lang)] as const).sort((a, b) => b[1] - a[1]).map(([lang]) => lang) as [string, string];
  // Neighbours share most of them (Danish and Norwegian): the words only one of the two has say which it is.
  return words.filter((w) => COMMON[first]!.has(w)).length >= words.length * 0.1 && says(first, second) > says(second, first) * 1.2 ? first : undefined;
}

/** The language to hear a recording of `text` in; none when it is the Mac's own, which it knows better ("en-GB"). */
export function spokenLanguage(text: string): string | undefined {
  const lang = textLanguage(text);
  return lang === new Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0] ? undefined : lang;
}

/** The language an MP4 or QuickTime file (m4a, mp4, mov, m4v) names for its sound; none when it names none, or
 *  English, which many recorders write whatever is spoken. Only its boxes' heads and its index are read, never the
 *  gigabytes between. */
export function soundLanguage(file: string): string | undefined {
  if (!/\.(?:m4a|m4v|mp4|mov)$/i.test(file)) return undefined;
  const fd = openSync(file, "r");
  try {
    const { size } = statSync(file);
    const head = Buffer.alloc(16);
    for (let at = 0; at + 8 <= size; ) {
      head.fill(0);
      readSync(fd, head, 0, 16, at);
      // A size of 1 is written after the name in 64 bits; 0 runs to the end.
      const n = head.readUInt32BE(0);
      const len = n === 1 ? Number(head.readBigUInt64BE(8)) : n || size - at;
      if (head.toString("latin1", 4, 8) === "moov" && len <= 64_000_000) {
        const moov = Buffer.alloc(len);
        readSync(fd, moov, 0, len, at);
        return trackLanguage(moov);
      }
      if (len < 8) return undefined;
      at += len;
    }
  } finally {
    closeSync(fd);
  }
  return undefined;
}

/** The sound track's language in a movie's index: three letters packed in its media header. */
function trackLanguage(moov: Buffer): string | undefined {
  for (let mdhd = moov.indexOf("mdhd"); mdhd >= 0; mdhd = moov.indexOf("mdhd", mdhd + 4)) {
    // The handler that says what the track is comes right after it: "soun" is sound.
    const hdlr = moov.indexOf("hdlr", mdhd);
    if (hdlr < 0 || moov.toString("latin1", hdlr + 12, hdlr + 16) !== "soun") continue;
    const at = mdhd + (moov[mdhd + 4] === 1 ? 36 : 24);
    if (at + 2 > moov.length) return undefined;
    const code = moov.readUInt16BE(at);
    const tag = [10, 5, 0].map((s) => String.fromCharCode(((code >> s) & 31) + 96)).join("");
    return /^[a-z]{3}$/.test(tag) && tag !== "eng" ? languageTag(tag) : undefined;
  }
  return undefined;
}
