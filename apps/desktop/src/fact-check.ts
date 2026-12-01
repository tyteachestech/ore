/** Whether what he typed for a Fact exercise is its answer (D359), so ↵ suggests Good only then.
 *  Strict on purpose: a right answer worded differently says no and he rates it himself, but a wrong one never
 *  says yes. Case, spacing, punctuation, accents and a leading article don't count; what the answer puts in
 *  brackets is optional; one slip of the keys is forgiven in each word of 5 letters or more, two from 10, never in
 *  a number or a formula. */
export function factMatches(typed: string, answer: string): boolean {
  // A number is the same with or without its thousands separators ("1,000", "1 000", "1000"; Tyler, 2026-12-01).
  // Not in a formula or code, whose commas are its own ("f(1,000)"). Tried beside the answer as written, never in
  // its place: "100 200 300" is three numbers, and still matches "100, 200, 300" (code review).
  return matches(typed, answer) || (!exactOnly(answer) && matches(ungroup(typed), ungroup(answer)));
}
function matches(typed: string, answer: string): boolean {
  const said = norm(typed);
  if (!said) return false;
  // An equation, a formula or code (D388): its signs are part of the answer. Read as words alone, "m / a" was
  // "m * a". What it puts in brackets is optional only as a gloss at its end ("1/3 (one third)"), never the
  // brackets of the formula itself ("(a + b)^2").
  const strict = exactOnly(answer);
  const gloss = strict ? /\s\(([^()]*)\)\s*\.?\s*$/ : /\(([^)]*)\)/g;
  const brackets = [...answer.matchAll(new RegExp(gloss.source, "g"))].map((m) => m[1]!);
  const forms = [answer, answer.replace(new RegExp(gloss.source, "g"), " "), ...brackets].filter((f) => norm(f));
  // No slip of the keys is forgiven in one: "width * weight" is another formula than "width * height" (real-use round 9).
  // A flipped minus or a unit's other case is another answer in prose too: "5" for "-5", "5 Ms" for "5 ms" (real-use round 10).
  return forms.some((f) => (strict ? said === norm(f) && signs(typed) === signs(f) : close(said, norm(f)) && ops(typed) === ops(f)) && sameMinuses(typed, f) && units(typed) === units(f) && charges(typed) === charges(f) && sameCase(typed, f));
}

/** Digits grouped in threes by commas or single spaces, joined: "1,234,567" and "12 500". A decimal comma ("1,5"),
 *  a list ("1, 2") and a year after a number ("in 12 2024" has no group of three before it) stay as written. */
const ungroup = (s: string) => s.replace(/(?<![\d.,])\d{1,3}(?:[,\u00a0\u202f ]\d{3})+(?![\d])/g, (n) => n.replace(/[^\d]/g, ""));

/** Which numbers carry a minus, in order: one right before a digit that follows no letter or digit ("1939-1945" and
 *  "COVID-19" have none). In order, since "5, -3" is not "-5, 3" (real-use round 11). */
const minuses = (s: string) => [...s.normalize("NFKC").matchAll(/((?<![\p{L}\d])[-−])?\d+(?:[.,]\d+)*/gu)].map((m) => (m[1] ? "-" : "+")).join("");
/** Where the two write their numbers in other groups ("1 000" and "1,000"), the order can't be read: as many minuses then (code review). */
const sameMinuses = (a: string, b: string) => {
  const [x, y] = [minuses(a), minuses(b)];
  return x.length === y.length ? x === y : x.replace(/\+/g, "") === y.replace(/\+/g, "");
};

/** An ion's charge: the plus or minus signs closing a symbol ("Na+", "Ca2+", "Cl−"; real-use round 12). A hyphen
 *  inside a word or between numbers closes nothing, nor one left hanging in prose ("pre- and post-", "1990-"): a
 *  minus is a charge only after a formula's shape (Cl, OH, SO4, NO3, a closing bracket) or a count set apart ("SO4 2-");
 *  three capitals or more with no digit are an abbreviation ("DNA- and RNA-based"). */
const charges = (s: string) => (s.normalize("NFKC").match(/(?<=[\p{L}\d])\++(?![\p{L}\d+])|(?<=(?<![\p{L}\d])(?:\p{Lu}\p{Ll}?\d*)*\p{Lu}\p{Ll}?\d+|(?<![\p{L}\d])(?:\p{Lu}\p{Ll}?){1,2}|\)\d*|\s\d)[-−]+(?![\p{L}\d+\-−])/gu) ?? []).join(" ").replace(/−/g, "-");

/** A short word's capitals are its meaning (Co and CO, pH, kW, s and S): typed in another mix of cases it is another
 *  thing. Typed all in lowercase it is the same word from someone who doesn't reach for Shift, and the capital that
 *  opens what he typed is a sentence's. Longer words are names and prose, where case never counted. */
const sameCase = (typed: string, answer: string) => {
  const words = (s: string) => [...s.normalize("NFKC").replace(/\([^)]*\)/g, " ").matchAll(/\p{L}+/gu)];
  const [ts, as] = [words(typed), words(answer.replace(/^(the|a|an) /i, ""))];
  const from = words(typed.replace(/^(the|a|an) /i, ""));
  const mine = from.length === as.length ? from : ts;
  if (mine.length !== as.length) return true;
  return mine.every((m, i) => {
    const [t, a] = [m[0], as[i]![0]];
    // Only a word the answer itself writes with a capital, or a unit after its number ("5 s" is not "5 S"): "Black
    // Cat" for "black cat" is his Shift key (code review).
    const unit = /\d\s*$/.test(as[i]!.input!.slice(0, as[i]!.index));
    if (a.length > 3 || t.length !== a.length || t === a || t === t.toLowerCase() || (a === a.toLowerCase() && !unit)) return true;
    // The capital that opens his answer.
    return m.index === 0 && t.slice(1) === a.slice(1) && t.slice(1) === t.slice(1).toLowerCase();
  });
};

/** The unit after each whole number where its case is its meaning: milli or mega (ms and Ms, mW and MW). Any other
 *  word after a number reads the same in either case ("3D", "4K", "5 am"; code review). */
const units = (s: string) => [...s.normalize("NFKC").matchAll(/(?<![\p{L}\d.,])\d+(?:[.,]\d+)?\s*([mM]\p{L})(?![\p{L}\d])/gu)].map((m) => m[1]!).join(" ");

/** The operators standing between words, in order: "distance / time" is not "distance * time", in prose too. A slash
 *  or plus inside a word ("and/or", "C++") and a star round a word (Markdown's italics) are not operators. */
const ops = (s: string) => (s.normalize("NFKC").match(/(?<=\s)[*×÷/+](?=\s)|(?<=\p{L})[*×÷](?=\p{L})/gu) ?? []).join("").replace(/×/g, "*").replace(/÷/g, "/");

/** Whether a Fact's answer is one that must be typed as written (Tyler, 2026-11-30): an equation, a formula, code.
 *  Any other answer is right when it shows the knowledge in any wording, so one that `factMatches` can't match
 *  is read by the grader before it is called a miss (F1025). */
export const exactOnly = (answer: string): boolean => /[$`=^\\]|[+×÷*/<>]\s*\d|\d\s*[+×÷*/<>]|[<>]\s*\p{L}\b|\b\p{L}\s*[<>]|(?<![\p{L}\d])![\p{L}(]|&&|\|\||\p{L}[*×÷]\p{L}|\p{L}\s+[*×÷]\s+\p{L}|(?<!\p{L})\p{L}\s+[/+]\s+\p{L}|\p{L}\s+[/+]\s+\p{L}(?!\p{L})/u.test(answer);

/** Whether a typed Fact that missed gets a second try before its answer shows (D372): only where code
 *  can tell a miss from the same thing in other words, which is an answer of at most three words (what it puts in
 *  brackets aside). A sentence can be right in many wordings, so it is shown at once, as before. */
export function secondTry(typed: string, answer: string): boolean {
  if (!norm(typed) || factMatches(typed, answer)) return false;
  const words = norm(answer.replace(/\([^)]*\)/g, " ")).split(" ").filter(Boolean).length;
  return words > 0 && words <= 3;
}

/** The signs of a formula, in order: the shape of a times or minus sign aside, and a hyphen inside a word left out.
 *  Its brackets and a "not" are signs too: "x + y * z" passed for "(x + y) * z", and "if (ready)" for
 *  "if (!ready)" (real-use round 7). */
const signs = (s: string) => s.normalize("NFKC").replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/(?<=\p{L})-(?=\p{L})/gu, "").replace(/[^=+\-*/^<>()[\]{}!&|~_]/g, "");

const norm = (s: string) => {
  const plain = s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, " ").replace(/(?<!\d)\.|\.(?!\d)/g, " ").trim().replace(/\s+/g, " ");
  const bare = plain.replace(/^(the|a|an) /, "");
  return bare || plain;
};

/** Word by word, each by its own length: counted over the whole phrase, two slips made "minor third" a typo of
 *  "major third" (real-use round 9). A word typed as two, or two as one, is the same words. */
const close = (a: string, b: string) => {
  if (a === b) return true;
  if (/\d/.test(a) || /\d/.test(b)) return false;
  const [as, bs] = [a.split(" "), b.split(" ")];
  if (as.length !== bs.length) return as.join("") === bs.join("");
  return as.every((w, i) => {
    const n = bs[i]!.length; // the answer's word: "seven" is no slip of "even"
    const allowed = n >= 10 ? 2 : n >= 5 ? 1 : 0;
    return w === bs[i] || (allowed > 0 && distance(w, bs[i]!, allowed) <= allowed);
  });
};

/** Edits between two strings (a swap of two letters is one), stopping once past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j]!, prev2[j - 2]! + 1);
    }
    if (Math.min(...cur) > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length]!;
}
