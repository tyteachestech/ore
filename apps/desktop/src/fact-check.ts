/** Whether what he typed for a Fact exercise is its answer (D359), so ↵ suggests Good only then.
 *  Strict on purpose: anything else is read by the grader (D388), and a wrong answer never says yes. Case, spacing,
 *  punctuation and a leading article don't count; what the answer puts in brackets is optional. Every letter and
 *  accent counts: one letter away can be another word ("el pero" for "el perro", "ano" for "año"; F1210), so a slip
 *  of the keys goes to the grader too. */
export function factMatches(typed: string, answer: string): boolean {
  // A number is the same with or without its thousands separators ("1,000", "1 000", "1000"; Tyler, 2026-12-01).
  // Not in a formula or code, whose commas are its own ("f(1,000)"). Tried beside the answer as written, never in
  // its place: "100 200 300" is three numbers, and still matches "100, 200, 300" (code review).
  return matches(typed, answer) || (!exactOnly(answer) && matches(ungroup(typed), ungroup(answer)));
}
function matches(typed: string, answer: string): boolean {
  // The space around what he typed says nothing: left on, " 1- propanol" read as a count with a charge ("SO4 2-").
  [typed, answer] = [typed.trim(), answer.trim()];
  const said = norm(typed);
  if (!said) return false;
  // An equation, a formula or code (D388): its signs are part of the answer. Read as words alone, "m / a" was
  // "m * a". What it puts in brackets is optional only as a gloss at its end ("1/3 (one third)"), never the
  // brackets of the formula itself ("(a + b)^2").
  const strict = exactOnly(answer);
  const gloss = strict ? /\s\(([^()]*)\)\s*\.?\s*$/ : /\(([^)]*)\)/g;
  const brackets = [...answer.matchAll(new RegExp(gloss.source, "g"))].map((m) => m[1]!);
  const forms = [answer, answer.replace(new RegExp(gloss.source, "g"), " "), ...brackets].filter((f) => norm(f));
  // A flipped minus or a unit's other case is another answer in prose too: "5" for "-5", "5 Ms" for "5 ms" (real-use round 10).
  if (/\$[^$]+\$|\\[a-z]{2,}|[\p{L}\d)]\^/iu.test(answer) && !/`/.test(answer) && forms.some((f) => sameFormula(typed, f))) return true;
  return forms.some((f) => said === norm(f) && (strict ? signs(typed) === signs(f) : ops(typed) === ops(f)) && sameMinuses(typed, f) && units(typed) === units(f) && charges(typed) === charges(f) && sameCase(typed, f));
}

/** A formula typed as plain text is its LaTeX: "n x^(n-1)", "n*x^(n-1)" and "nxⁿ⁻¹" are "$nx^{n-1}$", "dy/dx" is
 *  "\frac{dy}{dx}". Only the writing is read alike: another order, sign or grouping is still another formula. */
const sameFormula = (typed: string, answer: string) => {
  const a = plainFormula(answer);
  // A name of several letters (π, sin) or a unit after its number is typed as one: "p*i" is not π, "5 m*s" not 5 ms.
  const names = [...answer.matchAll(/\\(?![dt]?frac|cdot|times|div|left|right)([a-z]+)|\d(?:\s|\\[,;:! ])+(\p{L}{2,})/giu)].map((m) => m[1] ?? m[2]!);
  // The capital a phone opens a line with is not a name of its own; two capitals are ("MW" is not "mW").
  return [typed, typed.replace(/^\p{Lu}(?!\p{Lu})/u, (c) => c.toLowerCase())].some((t) => plainFormula(t) === a && names.every((n) => t.includes(n)));
};
const TERM = String.raw`(?:[^()+\-=/]|\([^()]*\))+`;
const plainFormula = (s: string) => {
  let f = s
    .replace(/[⁰¹²³⁴-⁹⁺⁻⁼⁽⁾ⁿⁱ]+/g, (m) => `^(${m.normalize("NFKC")})`)
    .normalize("NFKC")
    .replace(/\$|\\(?:left|right)(?![a-z])|\\[,;:! ]/gi, "")
    .replace(/[−–]/g, "-")
    .replace(/\\(?:cdot|times)(?![a-z])|[×·⋅]/gi, "*")
    .replace(/\\div(?![a-z])|÷/gi, "/");
  // Braces from the inside out.
  for (let was = ""; was !== f; )
    [was, f] = [f, f.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1)/($2))").replace(/([\^_]|\\(?![dt]?frac)[a-z]+)\s*\{([^{}]*)\}/gi, "$1($2)")];
  return f
    .replace(/(?<![\d\s])\s+|\s+(?![\d\s])/g, "")
    .replace(/\\(?=[a-z])/gi, "")
    .replace(/\.$/, "")
    // A power's end is marked, so "x^2 * 3" is never "x^23".
    .replace(/([\^_])(-?(?:\d+(?:\.\d+)?|\p{L}))/gu, "$1($2)")
    // A times sign says nothing before a name or a bracket, but after a slash it ends what is divided by.
    .replace(/(?<!\/[\p{L}\d.^()]*)\*(?=[\p{L}(])/gu, "")
    // Brackets round one term of a fraction, and round a fraction that stands alone.
    .replace(new RegExp(String.raw`(?<![\p{L}\d)^_/])\((${TERM})\)(?=\/)`, "gu"), "$1")
    .replace(/\/\(((?:\d+(?:\.\d+)?|d?\p{L})(?:\^\([^()]*\))?)\)(?![\p{L}\d(])/gu, "/$1")
    .replace(new RegExp(String.raw`(?<=^|[=+\-(,])\((${TERM}\/${TERM})\)(?=$|[=+\-),*])`, "gu"), "$1");
};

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
    const unit = /\d\s*$/.test(as[i]!.input.slice(0, as[i]!.index));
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
export const exactOnly = (answer: string): boolean =>
  // Standalone variables, with or without spaces. Slashes within words or units ("and/or", "5 km/h") stay prose.
  (/^\s*\p{L}\s*[/+]\s*\p{L}\.?\s*$/u.test(answer) && !/^\s*(?:n\/a|i\/o)\.?\s*$/i.test(answer)) ||
  /[$`=^\\]|[+×÷*/<>]\s*\d|\d\s*[+×÷*/<>]|[<>]\s*\p{L}\b|\b\p{L}\s*[<>]|(?<![\p{L}\d])![\p{L}(]|&&|\|\||\p{L}[*×÷]\p{L}|\p{L}\s+[*×÷]\s+\p{L}|(?<!\p{L})\p{L}\s+[/+]\s+\p{L}|\p{L}\s+[/+]\s+\p{L}(?!\p{L})/u.test(answer);

/** An answer that says it in a sentence round its code or formula ("`('North',)`: the comma makes it a tuple") is
 *  nobody's to type as written: the grader reads it like any other prose (D388). */
export const asWritten = (answer: string): boolean => {
  // A shell's variables ("$BASE" "$HEAD", "$?") are no formula between dollar signs.
  const prose = answer.replace(/`[^`]*`|\$\$[^$]*\$\$|\$(?=\S)[^$]*(?<=\S)\$(?![\p{L}\p{N}_@{(]|[?!*#]["'])/gu, " ");
  return exactOnly(answer) && (exactOnly(prose) || norm(prose).split(" ").length <= 3);
};

/** After a miss, offer one retry only for short Fact answers (D372). The caller decides
 *  whether there was a miss. Different wording alone cannot establish that (D388). */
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
  const plain = s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, " ").replace(/(?<!\d)\.|\.(?!\d)/g, " ").trim().replace(/\s+/g, " ");
  const bare = plain.replace(/^(the|a|an) /, "");
  return bare || plain;
};
