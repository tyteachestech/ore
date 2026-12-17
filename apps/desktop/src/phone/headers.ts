import { load } from "js-yaml";
import { parse } from "yaml";

// Most exercise files use just names, IDs, a UTC timestamp and flat lists.
// Limit the faster reader to those lines. Even a plausible ID can be a
// number in exponent notation, so require a letter other than E in it.
const name = "(?:[a-zA-Z][a-zA-Z0-9_-]*|(?=[0-9E]*[A-DF-Z])[A-Z0-9]{26})";
const time = String.raw`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z`;
const plain = new RegExp(String.raw`^(?:[a-z][a-z_]*:(?: (?:\[\]|${name}|${time})\n|\n(?:  - ${name}\n)+))+$`);

export function parseHeader(text: string): unknown {
  if (text.startsWith("id: ") && plain.test(text)) {
    try {
      return load(text, { maxAliases: 0 });
    } catch { /* The original reader reports malformed headers, including duplicate keys. */ }
  }
  return parse(text);
}
