/** Page-level structured data only. Nested recommendations and playlist entries aren't the page's media. */
export function* pageNodes(html: string): Generator<Record<string, unknown>> {
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1]!);
    } catch {
      continue;
    }
    const nodes = [data].flat().flatMap((n) => (n && typeof n === "object" ? [n, ...[(n as Record<string, unknown>)["@graph"] ?? []].flat()] : [])) as Record<string, unknown>[];
    for (const n of nodes) if (n && typeof n === "object") yield n;
  }
}
