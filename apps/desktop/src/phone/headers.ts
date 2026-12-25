import { parse } from "yaml";

// Most headers hold just keys, names, IDs, UTC times, titles, links and flat lists. Those lines are read here: a
// phone reads a whole library's headers at its first launch, and the full YAML reader was a fifth of that wait.
// Any other line goes to it, so both give the same values. Even a plausible ID or hash can be a number in
// exponent notation, so one that starts with a digit needs a letter other than E in it.
const id = "(?=[0-9E]*[A-DF-Z])[A-Z0-9]{26}|(?=[0-9e]*[a-df])[0-9a-f]{64}";
const time = String.raw`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z`;
// Plain text that starts with a letter: no ": " or " #", which mean something in YAML, and no space at its end.
const text = String.raw`[a-zA-Z](?:[^\s:\x00-\x1f\x7f-\x9f]|:(?=[^\s])| (?=[^\s#]))*`;
// A title with a colon in it is quoted. Without a backslash, what is between the quotes is the title.
const quoted = String.raw`"([^"\\\x00-\x1f\x7f-\x9f\u2028\u2029\ufeff]*)"`;
const line = new RegExp(`^(?:([a-z][a-z_0-9]*):(?: (?:(\\[\\])|${quoted}|(${id}|${time}|${text})))?|  - (${id}|${text}))$`);
const word = /^(?:true|false|null)$/i;

function plain(header: string): Record<string, string | string[]> | undefined {
  const out: Record<string, string | string[]> = {};
  let list: string[] | undefined; // the list being read; one with no item yet is no list at all (YAML's null)
  const lines = header.split("\n");
  if (lines.pop() !== "") return;
  for (const l of lines) {
    const m = line.exec(l);
    if (!m) return;
    const [, key, none, said, value, item] = m;
    if (item !== undefined) {
      if (!list || word.test(item)) return;
      list.push(item);
      continue;
    }
    if (list?.length === 0 || Object.hasOwn(out, key!) || word.test(key!) || (value && word.test(value))) return;
    list = undefined;
    out[key!] = said ?? value ?? (none ? [] : (list = []));
  }
  return list?.length === 0 ? undefined : out;
}

export const parseHeader = (header: string): unknown => (header.startsWith("id: ") && plain(header)) || parse(header);
