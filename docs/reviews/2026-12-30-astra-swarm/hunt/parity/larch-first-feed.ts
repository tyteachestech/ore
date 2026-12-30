// Start in the saved Later view with no feeds and no posts. Feed > Follow succeeds
// and the refreshed cache contains a new unread post. No fetch or library access.
import { shownPosts } from "../../apps/desktop/src/feed-actions";
const read = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name, import.meta.url)).text();
const [mac, phone, parent] = await Promise.all(["Feed.tsx", "phone/Feed.tsx", "phone/PhoneApp.tsx"].map(read));
const views = { mac: "later", phone: "later" };
const exec = (text: string, vars: Record<string, unknown>) => new Function(...Object.keys(vars), text)(...Object.values(vars));
const first = mac.match(/follow\.onFollowed\.current = (\(\) => \{.*?\});/)![1]!;
exec("return (" + first + ")()", { view: views.mac, setView: (v: string) => views.mac = v });
const posts = [{ url: "https://example.test/first", title: "First article", read: false, later: false }];
const r = { feed: { url: "https://example.test/rss", title: "Example" }, already: false, found: { posts: posts.length } };
if (!phone.includes('!feeds.length && (view !== "later" || !laterKept)') || !phone.includes('onClick={onFollow}') || !parent.includes("onFollowed={followed}")) throw Error("Check the first Follow path again");
let tick = 0;
const body = parent.split("const followed = (r: Followed, link: string) => {")[1]!.split("\n  };")[0]!;
exec(body, {
  r, link: r.feed.url, setFeedTick: (f: Function) => tick = f(tick), notify: () => {},
  setView: (v: string) => views.phone = v, save: (k: string, v: string) => { if (k === "ore.feed.view") views.phone = v; },
});
const count = (view: string) => shownPosts(posts as any, { view: view as any, show: "unread" }).length;
console.log({ tick, views, macVisible: count(views.mac), phoneVisible: count(views.phone) });
if (tick !== 1 || !count(views.mac)) throw Error("Control path changed");
if (!count(views.phone)) throw Error("First Follow succeeds but the phone stays on empty Later");
