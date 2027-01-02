/** What a search asks for: `"spaced repetition"` the words side by side, `-electrical` nothing that holds the word
 *  (Google, Obsidian, Readwise). `text` is the rest and the phrases without their marks. A search of only words to
 *  leave out asks for those words, and a quote not closed yet is a word still being typed. */
export function asked(query: string): { text: string; phrases: string[]; not: string[] } {
  const phrases: string[] = [], not: string[] = [];
  const text = query
    .replace(/(^|\s)-(?:["“”]([^"“”]+)["“”]|([\p{L}\p{N}][^\s"“”>]*))(?=\s|$)/gu, (_, gap: string, phrase?: string, word?: string) => (not.push((phrase ?? word)!.trim()), gap))
    .replace(/(^|\s)["“”]([^"“”]+)["“”](?=\s|$)/gu, (_, gap: string, phrase: string) => (phrases.push(phrase.trim()), `${gap}${phrase}`));
  return /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(text) ? { text: text.trim(), phrases, not } : { text: query, phrases: [], not: [] };
}
