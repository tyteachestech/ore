import { pageNodes } from "./json-ld.ts";

/** A recipe whose ingredients stayed behind (King Arthur's sit in a box beside the steps): the list the page's own data
 *  holds, over the steps. */
export function withIngredients(md: string, html: string): string {
  const recipe = [...pageNodes(html)].find((n) => [n["@type"]].flat().includes("Recipe"));
  const list = [recipe?.recipeIngredient ?? []].flat().filter((i): i is string => typeof i === "string").map((i) => i.replace(/<[^>]+>/g, "").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "’").replace(/\s+/g, " ").trim()).filter(Boolean);
  if (list.length < 2) return md;
  const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""), text = flat(md);
  // The text may hold them in other words or amounts: any third of them there, or a heading over some, and it has its own.
  const last = (i: string) => flat(i.replace(/\([^)]*\)|,.*$/g, "").split(" ").at(-1)!);
  if (/^#+ (?:the )?ingredients\b/im.test(md) || list.filter((i) => text.includes(flat(i))).length > list.length / 3) return md;
  if (!list.some((i) => text.includes(last(i).slice(0, 5)))) return md; // another page's recipe
  const box = `## Ingredients\n\n${list.map((i) => `- ${i}`).join("\n")}\n\n`;
  const steps = /^#+ (?:instructions|directions|method|preparation|steps)\b.*$/im.exec(md);
  return steps ? md.slice(0, steps.index) + box + md.slice(steps.index) : `${box}${md}`;
}
