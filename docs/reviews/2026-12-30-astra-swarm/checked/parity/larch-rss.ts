// Same feed URL via Mac Add, iPhone Search and iPhone Add.
// Only the command boundary is mocked. The feed's content type comes from a fixture.
import { linkRows } from "../../apps/desktop/src/Palette";
import { phoneEntries } from "../../apps/desktop/src/phone/AddLink";
import { FEED_REFUSAL } from "../../packages/core/src/feed-link";
const read = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name, import.meta.url)).text();
const [mac, phone, ingest] = await Promise.all(["Add.tsx", "phone/AddLink.tsx", "../../../packages/core/src/ingest/index.ts"].map(read));
const url = "https://example.org/feed.xml", feed = { url, posts: 5, title: "Notes" };
const list = phoneEntries(url, null);
const exec = (code: string, env: Record<string, unknown>) => {
  const js = new Bun.Transpiler({ loader: "ts" }).transformSync("const fn = " + code + ";");
  return new Function(...Object.keys(env), js + ";return fn;")(...Object.values(env));
};
const isFeed = exec(mac!.match(/const isFeed = (.*);/)![1]!, { feed, one: url });
const desktop: string[] = [];
exec(mac!.match(/const go = ([\s\S]*?\n  });/)![1]!, { isFeed, offer: null, following: false, list,
  follow: () => desktop.push("follow"), submit: () => desktop.push("add") })();
const mobile = async (follow: boolean) => {
  const calls: string[][] = [];
  const noop = () => {};
  await exec(phone!.match(/const add = (async \(\) => [\s\S]*?\n  });/)![1]!, {
    url, follow, busy: false, only: list, skill: null, leftLinks: new Map(), place: "",
    setBusy: noop, onAdded: noop, onFollowed: noop, up: { current: true }, done: noop,
    ore: async (...args: string[]) => { calls.push(args); return { feed }; },
    failed: (message: string) => { throw Error(message); }, errorText: String,
  })();
  return calls;
};
const search = linkRows(url, feed, []).map(r => r.kind);
const phoneAdd = await mobile(false), phoneFollow = await mobile(true);
const xml = ingest!.slice(ingest!.indexOf("if (/(rss|atom)"), ingest!.indexOf("const bytes = await readCapped(res);", ingest!.indexOf("if (/(rss|atom)")));
if (!xml.startsWith("if (/(rss|atom)") || xml.length > 500) throw Error("RSS branch moved");
const reject = exec("async () => {" + xml + "}", { FEED_REFUSAL, url, res: { body: undefined }, ctype: "application/rss+xml" });
const refusal = await reject().then(() => null, (e: Error) => e.message);
console.log({ desktop, search, phoneAdd, phoneFollow, refusal });
if (!refusal?.includes("feed") || desktop[0] !== "follow" || search.join() !== "follow" || phoneFollow[0]?.[1] !== "follow") throw Error("Control changed");
if (phoneAdd[0]?.[0] === "inbox") throw Error("iPhone Add queues the exact RSS URL as a source, which the importer refuses");
