// Live import check (`bun run intake:live`): adds real links of every content type (live-links.ts) to a scratch
// library and prints what each kept, so a site that changed its pages shows up. Needs the network, so it is not part of
// `bun test`; the saved-page tests in test/intake.test.ts are. Run it before a release or when an import looks wrong,
// and update the fixtures when a site changes for good. `--only podcast,video` runs those kinds, `--jobs 2` fewer at
// once. YouTube refuses the cloud and speech is heard only on a Mac, so run the videos and episodes there.
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { audit } from "../corpus/audit.ts";
import { wordCount } from "../src/ingest/check.ts";
import { addSource } from "../src/ingest/index.ts";
import { initLibrary } from "../src/init.ts";
import { LINKS } from "./live-links.ts";

const option = (name: string) => process.argv[process.argv.indexOf(`--${name}`) + 1 || Infinity];
const only = option("only")?.toLowerCase().split(",");
const links = Object.entries(LINKS)
  .filter(([kind]) => !only || only.some((o) => kind.toLowerCase().includes(o)))
  .flatMap(([kind, all]) => all.map((l) => ({ kind, url: l.split(" ")[0]!, words: Number(l.split(" ")[1] ?? 300), why: l.slice(l.indexOf(" ") + 1) })));

/** A refusal that says what to do instead (D96): it names a step, not only what went wrong. */
const NEXT = /open it|open the|add (?:it|the|that|its|a)\b|paste|copy|download|try again|check (?:the|your)|use |instead|browser/i;

const root = mkdtempSync(join(tmpdir(), "ore-intake-live-"));
await initLibrary(root);
const lib = { root };
let bad = 0;
let shut = 0;
/** The site keeps this machine out (a bot check, a sign-in, too many requests), which another machine or his browser
 *  may not meet: said on its own, neither whole nor a fault of the import. */
const SHUT = /bot check|checking for bots|too many requests|wouldn’t let Ore in|HTTP (?:402|403|406|429|503)/;
const queue = [...links];
const one = async ({ kind, url, words: least, why }: (typeof links)[number]) => {
  const t0 = Date.now();
  const r = await Promise.race([addSource(lib, url).then((item) => ({ item })), Bun.sleep(300_000).then(() => { throw new Error("TIMEOUT: nothing after five minutes"); })]).catch((e: Error) => ({ error: e.message }));
  const say = (ok: boolean, what: string) => {
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${kind} · ${url}\n       ${what} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  };
  if ("error" in r) {
    const kept = kind !== "refused" && SHUT.test(r.error) && NEXT.test(r.error);
    if (kept) shut++;
    return say(kept || (kind === "refused" && NEXT.test(r.error) && r.error.includes(why)), `${kept ? "kept out" : "refused"}: ${r.error}`);
  }
  const { meta, body, dir } = r.item;
  const words = wordCount(body);
  const n = (re: RegExp) => (body.match(re) ?? []).length;
  const flags = audit(meta as unknown as Record<string, unknown>, body, dir);
  say(kind !== "refused" && words >= least, `${meta.type} · ${words} words · ${n(/^#{1,6} /gm)} headings · ${n(/!\[/g)} images · ${n(/^```/gm) / 2} code · ${n(/^\|[ :|-]+\|$/gm)} tables · “${meta.title}” · ${meta.author ?? "no author"} · ${meta.published ?? "no date"} · ${dir.slice(root.length + 1)} · ${readdirSync(dir).filter((f) => f !== "assets").join(" ")}${flags.map((f) => `\n       ${f.rule}: ${f.detail.slice(0, 160)}`).join("")}`);
};
await Promise.all(Array.from({ length: Number(option("jobs") ?? 5) }, async () => {
  for (let l = queue.shift(); l; l = queue.shift()) await one(l);
}));
console.log(`\n${links.length - bad} of ${links.length} as expected, ${shut} of them kept out by the site with a next step. Library: ${root}`);
process.exit(bad ? 1 : 0);
