import { expect, test } from "bun:test";
import { asWritten, exactOnly, factMatches, secondTry } from "../src/fact-check";

// D359: a Fact exercise is typed, and code says whether what he typed is the answer, so ↵ suggests
// Good only when it is. It may say "no" to a right answer worded differently (he rates it himself then), but
// never "yes" to a wrong one: a wrong number, a different word, an empty box.

test("the same answer, whatever its case, spacing, punctuation or leading article", () => {
  expect(factMatches("hippocampus", "The hippocampus.")).toBe(true);
  expect(factMatches("  Working   Memory ", "working memory")).toBe(true);
  expect(factMatches("CAFÉ", "Café")).toBe(true);
  expect(factMatches("an index", "Index")).toBe(true);
  expect(factMatches("spaced-repetition", "spaced repetition")).toBe(true);
});

test("a typo, a short word or a number is not the answer to code: the grader reads a typo (F1210)", () => {
  expect(factMatches("hipocampus", "hippocampus")).toBe(false);
  expect(factMatches("interleavnig", "interleaving")).toBe(false);
  expect(factMatches("cat", "car")).toBe(false);
  expect(factMatches("1907", "1906")).toBe(false);
  expect(factMatches("0.43", "0.48")).toBe(false);
});

test("what an answer puts in brackets is optional", () => {
  expect(factMatches("FSRS", "FSRS (Free Spaced Repetition Scheduler)")).toBe(true);
  expect(factMatches("Free Spaced Repetition Scheduler", "FSRS (Free Spaced Repetition Scheduler)")).toBe(true);
});

test("an empty box, a different answer or part of a phrase never matches", () => {
  expect(factMatches("", "hippocampus")).toBe(false);
  expect(factMatches("   ", "hippocampus")).toBe(false);
  expect(factMatches("amygdala", "hippocampus")).toBe(false);
  expect(factMatches("recall", "The group that took a recall test.")).toBe(false);
  expect(factMatches("the", "The")).toBe(true);
});

// D372: a second try is offered only where code can tell a miss from another wording.
test("a second try: a typed answer that misses a short answer, never a sentence, a match or an empty box", () => {
  expect(secondTry("pandemic", "epidemic")).toBe(true);
  expect(secondTry("therefore", "therefore (or: so that)")).toBe(false);
  expect(secondTry("because", "therefore (or: so that)")).toBe(true);
  expect(secondTry("Epidemic", "epidemic")).toBe(false);
  expect(secondTry("", "epidemic")).toBe(false);
  expect(secondTry("   ", "epidemic")).toBe(false);
  expect(secondTry("20% more", "Roughly 50% more")).toBe(true);
  // A sentence can be right in other words, and code can't tell: it is shown at once, as before.
  expect(secondTry("the model picks its own steps", "In an agent the model directs its own process and tool use; a workflow follows predefined code paths.")).toBe(false);
  expect(secondTry("four words is long", "one two three four")).toBe(false);
});

// Tyler, 2026-11-30: only things like equations must be typed as they are; any other answer is right when it
// shows the knowledge, in any wording, so the grader reads it when code can't match it (F1025).
test("an equation, a formula or code must match as written; words, names, dates and numbers in a sentence need not", () => {
  for (const a of ["E = mc^2", "$a^2 + b^2 = c^2$", "`git rebase -i`", "2 + 2", "x > 3", "\\frac{1}{2}"]) expect(exactOnly(a)).toBe(true);
  for (const a of ["Because.", "The hippocampus", "In 1492", "About 7 items (plus or minus 2)", "Spacing beats cramming"]) expect(exactOnly(a)).toBe(false);
});

test("an equation with another operator is not its answer: the signs count, the spacing and the times sign's shape don't (real-use round 6)", () => {
  expect(factMatches("F = m / a", "F = m * a")).toBe(false);
  expect(factMatches("F = m + a", "F = m * a")).toBe(false);
  expect(factMatches("F=m*a", "F = m * a")).toBe(true);
  expect(factMatches("f = m × a", "F = m * a")).toBe(true);
  expect(factMatches("x >= 3", "x <= 3")).toBe(false);
  expect(factMatches("2^10", "2^10 (1,024)")).toBe(true);
  expect(factMatches("a - b", "(a + b)^2")).toBe(false);
  expect(factMatches("a + b", "(a + b)^2")).toBe(false);
  expect(factMatches("`git rebase -i`", "git rebase -i")).toBe(true);
  expect(factMatches("git rebase i", "`git rebase -i`")).toBe(false);
  // Money, a date and a fraction in words are not formulas to type sign for sign (code review).
  expect(factMatches("5 billion", "$5 billion")).toBe(true);
  expect(factMatches("9/11 attacks", "The 9/11 attacks")).toBe(true);
  expect(factMatches("E = mc^2", "E = mc^2.")).toBe(true);
  expect(factMatches("one third", "1/3 (one third)")).toBe(true);
  expect(factMatches("9-11 attacks", "The 9/11 attacks")).toBe(false);
});

test("an equation or code regrouped or negated is not its answer: brackets and ! are signs too (real-use round 7)", () => {
  expect(factMatches("v = x + y * z", "v = (x + y) * z")).toBe(false);
  expect(factMatches("v = (x + y) * z", "v = (x + y) * z")).toBe(true);
  expect(factMatches("v=(x+y)×z", "v = (x + y) * z")).toBe(true);
  expect(factMatches("if (ready)", "`if (!ready)`")).toBe(false);
  expect(factMatches("if (ready)", "if (!ready)")).toBe(false);
  expect(factMatches("if (!ready)", "if (!ready)")).toBe(true);
  expect(factMatches("a && b", "`a || b`")).toBe(false);
  expect(factMatches("xs[0]", "`xs[1:]`")).toBe(false);
  expect(factMatches("len(xs)", "`len(xs)`")).toBe(true);
  // A gloss at its end is still optional, typed or not; prose keeps its exclamation mark out of it.
  expect(factMatches("2^10", "2^10 (1,024)")).toBe(true);
  expect(factMatches("2^10 (1,024)", "2^10 (1,024)")).toBe(true);
  expect(factMatches("eureka", "Eureka!")).toBe(true);
});

test("a formula with another name in it is not its answer: no slip of the keys is forgiven there (real-use round 9)", () => {
  expect(factMatches("area = width * weight", "area = width * height")).toBe(false);
  expect(factMatches("total = x + z", "total = x + y")).toBe(false);
  expect(factMatches("area = width × height", "area = width * height")).toBe(true);
  expect(factMatches("photosynthesys", "Photosynthesis")).toBe(false);
});

test("another word of the same shape is not the answer, nor is a slip of the keys (real-use round 9, F1210)", () => {
  // Two edits across the phrase made "minor third" a typo of "major third": 103 days on a wrong answer.
  expect(factMatches("Minor third", "Major third")).toBe(false);
  expect(factMatches("Major thrid", "Major third")).toBe(false);
  expect(factMatches("photo synthesis", "Photosynthesis")).toBe(false);
  expect(factMatches("third", "Major third")).toBe(false);
  expect(factMatches("seven", "even")).toBe(false);
  expect(factMatches("least", "east")).toBe(false);
});

test("a flipped sign, another operator between names, or a unit in another case is not the answer (real-use round 10)", () => {
  expect(factMatches("5", "-5")).toBe(false);
  expect(factMatches("-5", "5")).toBe(false);
  expect(factMatches("12 °C", "-12 °C")).toBe(false);
  expect(factMatches("−12 °C", "-12 °C")).toBe(true);
  expect(factMatches("x * y", "x / y")).toBe(false);
  expect(factMatches("mass / acceleration", "mass * acceleration")).toBe(false);
  expect(factMatches("mass × acceleration", "mass * acceleration")).toBe(true);
  expect(factMatches("5 Ms", "5 ms")).toBe(false);
  expect(factMatches("5 ms", "5 ms")).toBe(true);
  expect(factMatches("3 mW", "3 MW")).toBe(false);
  // What is not a sign or a unit still matches as before: a range, a hyphened word, a time of day, a slash in a word.
  expect(factMatches("1939 - 1945", "1939-1945")).toBe(true);
  expect(factMatches("covid 19", "COVID-19")).toBe(true);
  expect(factMatches("5 am", "5 AM")).toBe(true);
  expect(factMatches("and or", "and/or")).toBe(true);
  expect(factMatches("in 44 bc", "In 44 BC")).toBe(true);
  for (const a of ["x / y", "mass * acceleration", "a × b", "n + k"]) expect(exactOnly(a)).toBe(true);
  // A shell's variables are no formula between dollar signs: the command is still typed as written.
  for (const a of ['git diff "$BASE" "$HEAD" -- apps/desktop/src', 'for file in "$@"; do wc -l "$file"; done', 'cp "$SRC" "$DST"', "$x$ and $y$", 'echo "Exit status for $cmd" "$?"', 'echo "The arguments to $0" "$*"']) expect(asWritten(a)).toBe(true);
  expect(asWritten("The error falls by a factor of $\\sqrt{n}$ as the sample grows by $n$.")).toBe(false);
  for (const a of ["and/or", "and / or", "COVID-19", "5 km/h", "C++", "-5 °C", "the *in vivo* result"]) expect(exactOnly(a)).toBe(false);
  // Words joined by a slash or plus are prose the grader may read, but another operator there is still no match (code review).
  expect(factMatches("distance * time", "distance / time")).toBe(false);
  expect(factMatches("distance / time", "distance / time")).toBe(true);
  expect(factMatches("in vivo result", "the *in vivo* result")).toBe(true);
  // A word after a number that is no milli or mega reads the same in either case.
  for (const [t, a] of [["h2o", "H2O"], ["3d printing", "3D printing"], ["4k", "4K"], ["5g", "5G"], ["2 kb", "2 KB"]] as const) expect(factMatches(t, a)).toBe(true);
});

test("another unit, symbol, charge, code name or place for the minus is not the answer; lowercase typing still is (real-use round 11)", () => {
  expect(factMatches("5 KW", "5 kW")).toBe(false);
  expect(factMatches("5 S", "5 s")).toBe(false);
  expect(factMatches("CO", "Co")).toBe(false);
  expect(factMatches("Co", "CO")).toBe(false);
  expect(factMatches("PH", "pH")).toBe(false);
  expect(factMatches("Na", "Na+")).toBe(false);
  expect(factMatches("Na+", "Na+")).toBe(true);
  expect(factMatches("foo bar", "`foo_bar`")).toBe(false);
  expect(factMatches("foo_bar", "`foo_bar`")).toBe(true);
  expect(factMatches("5, -3", "-5, 3")).toBe(false);
  expect(factMatches("-5, 3", "-5, 3")).toBe(true);
  // Typed all in lowercase, or with a sentence's capital, it is the same answer as before.
  for (const [t, a] of [["co", "Co"], ["ph", "pH"], ["5 kw", "5 kW"], ["dna", "DNA"], ["It depends", "it depends"], ["the krebs cycle", "The Krebs cycle"], ["h2o", "H2O"], ["4k", "4K"], ["1939 - 1945", "1939-1945"]] as const) expect(factMatches(t, a)).toBe(true);
  // Code review: a superscript charge, grouped thousands and Title Case are the same answer.
  expect(factMatches("Na+", "Na⁺")).toBe(true);
  expect(factMatches("Ca2+", "Ca²⁺")).toBe(true);
  expect(factMatches("1 000", "1,000")).toBe(true);
  expect(factMatches("The Red Sea", "the red sea")).toBe(true);
  expect(factMatches("Black Cat", "black cat")).toBe(true);
});

test("a missing or changed negative charge is not the answer (real-use round 12)", () => {
  for (const a of ["Cl−", "Cl-", "Cl⁻", "SO4 2-"]) expect(factMatches(a.replace(/[-−⁻]$/, ""), a)).toBe(false);
  expect(factMatches("Cl+", "Cl−")).toBe(false);
  // A whole formula before its charge (real-use round 13).
  for (const [t, ans] of [["SO4", "SO4−"], ["NO3", "NO3-"], ["Fe(OH)4", "Fe(OH)4−"]] as const) expect(factMatches(t, ans)).toBe(false);
  expect(factMatches("NO3-", "NO3−")).toBe(true);
  expect(factMatches("Cl-", "Cl−")).toBe(true);
  expect(factMatches("Cl-", "Cl⁻")).toBe(true);
  expect(factMatches("OH", "OH−")).toBe(false);
  // A hyphen left hanging after an abbreviation is prose (code review).
  expect(factMatches("DNA and RNA based", "DNA- and RNA-based")).toBe(true);
  // A hyphen inside a word or between years is no charge.
  expect(factMatches("well known", "well-known")).toBe(true);
  expect(factMatches("pre and post synaptic", "pre- and post-synaptic")).toBe(true);
  expect(factMatches("from 1990", "from 1990-")).toBe(true);
  expect(factMatches("1939 to 1945", "1939-1945 (1939 to 1945)")).toBe(true);
});

test("a number is the same with or without its thousands separators (Tyler, 2026-12-01)", () => {
  for (const [t, a] of [["1000", "1,000"], ["1,000", "1000"], ["1 000", "1000"], ["1000", "1 000"], ["1000 km", "1,000 km"], ["about 12500", "About 12,500"], ["1,234,567", "1234567"], ["-1000", "-1,000"]] as const) expect(factMatches(t, a)).toBe(true);
  // Another number stays another number: a decimal comma or point is not a separator, nor are two numbers one.
  for (const [t, a] of [["15", "1.5"], ["1000", "1,00"], ["1,5", "15"], ["12", "1, 2"], ["1000", "-1,000"], ["2000", "1,000"], ["10000", "1,000"]] as const) expect(factMatches(t, a)).toBe(false);
  // Three numbers set apart by spaces are still three numbers (code review).
  expect(factMatches("100, 200, 300", "100 200 300")).toBe(true);
  // A formula's commas are its own.
  expect(factMatches("f(1000)", "f(1,000) = x + 1")).toBe(false);
});

// F1210 (Tyler, 2026-12-05: "a letter can potentially completely change the meaning"): code passes only what is the
// answer letter for letter (case, spacing, punctuation, a leading article and brackets aside). A missing accent or a
// slip of the keys may be another word, so the grader reads it instead (D388), and the iPhone leaves it to him.
test("another word one letter or accent away is not passed by code: the grader reads it (F1210)", () => {
  expect(factMatches("el pero", "el perro")).toBe(false);
  expect(factMatches("ano", "año")).toBe(false);
  expect(factMatches("die Buchen", "die Bücher")).toBe(false);
  expect(factMatches("schon", "schön")).toBe(false);
  expect(factMatches("hipocampus", "hippocampus")).toBe(false);
  expect(factMatches("Schön", "schön")).toBe(true);
  expect(factMatches("ano", "ano")).toBe(true);
  // An accent typed as its own mark is the same letter.
  expect(factMatches("año", "año")).toBe(true);
});

test("a space before or after what he typed is never a sign (scheduling audit 2026-12-13)", () => {
  // The space before "1-" read as a count set apart with a charge ("SO4 2-"), so the answer typed exactly did not match.
  for (const a of ["1- propanol", "2- and 3-year terms", "SO4 2-"]) {
    expect(factMatches(` ${a}`, a)).toBe(true);
    expect(factMatches(`${a} `, a)).toBe(true);
    expect(factMatches(a, ` ${a}\n`)).toBe(true);
  }
  expect(factMatches(" SO4 2", "SO4 2-")).toBe(false);
});

test("a formula typed as plain text is its LaTeX answer: spaces, times signs, powers and fractions read alike (rehearsal, book M36)", () => {
  for (const t of ["nx^(n-1)", "n x^(n-1)", "n*x^(n-1)", "n·x^(n − 1)", "nxⁿ⁻¹", "Nx^(n-1)", "nx^{n-1}"]) expect(factMatches(t, "$nx^{n-1}$")).toBe(true);
  for (const t of ["dy/dx = 2x", "dy/dx=2*x", "\\frac{dy}{dx} = 2x"]) expect(factMatches(t, "$\\frac{dy}{dx} = 2x$")).toBe(true);
  for (const t of ["x²/(x+1)", "x^2/(x + 1)", "(x^2)/(x+1)"]) expect(factMatches(t, "$\\dfrac{x^{2}}{x+1}$")).toBe(true);
  expect(factMatches("x^10", "$x^{10}$")).toBe(true);
  expect(factMatches("(a+b)/2", "$\\frac{a+b}{2}$")).toBe(true);
  expect(factMatches("x^(1/2)", "$x^{\\frac{1}{2}}$")).toBe(true);
  expect(factMatches("m*a", "$m \\cdot a$")).toBe(true);
  for (const t of ["2 pi r", "2*pi*r", "2pir"]) expect(factMatches(t, "$2\\pi r$")).toBe(true);
  expect(factMatches("sin(x)", "$\\sin(x)$")).toBe(true);
  expect(factMatches("5ms", "$5 ms$")).toBe(true);
});

test("another formula is still not the answer, however it is typed", () => {
  for (const t of ["nx^n-1", "nx^(n+1)", "nx^(1-n)", "nx(n-1)", "n+x^(n-1)", "mx^(n-1)", "nxn-1"]) expect(factMatches(t, "$nx^{n-1}$")).toBe(false);
  for (const t of ["1/2x", "(1/2)x", "2x"]) expect(factMatches(t, "$\\frac{1}{2x}$")).toBe(false);
  expect(factMatches("21/2", "$2\\frac{1}{2}$")).toBe(false);
  expect(factMatches("a+b/2", "$\\frac{a+b}{2}$")).toBe(false);
  expect(factMatches("x/yz", "$x/y \\cdot z$")).toBe(false);
  expect(factMatches("23", "$2 \\cdot 3$")).toBe(false);
  expect(factMatches("x^1/2", "$x^{\\frac{1}{2}}$")).toBe(false);
  expect(factMatches("x^23", "$x^2 \\cdot 3$")).toBe(false);
  // A phone's capital opens a word; a symbol's own two capitals are its name (megawatt, milliwatt).
  for (const [t, a] of [["MW", "mW"], ["MA", "mA"], ["PH", "pH"], ["KW", "kW"]] as const) expect(factMatches(t, `$${a}$`)).toBe(false);
  expect(factMatches("x/ab/c", "$x/(ab)/c$")).toBe(false);
  // A name of several letters, a unit and two numbers apart are not letters multiplied, nor one number.
  for (const [t, a] of [["p*i", "\\pi"], ["p i", "\\pi"], ["s*i*n(x)", "\\sin(x)"], ["5 m*s", "5 ms"], ["5 m*s", "5\\,ms"], ["1  2", "12"]] as const) expect(factMatches(t, `$${a}$`)).toBe(false);
  // Code keeps its own signs.
  expect(factMatches("\\d(3)", "`\\d{3}`")).toBe(false);
  expect(factMatches("^\\d(3)$", "^\\d{3}$")).toBe(false);
});
