// Run the actual list menu creators on matching courses and an archived article.
import { linesOf } from "../../apps/desktop/src/lines";
const read = (name: string) => Bun.file(new URL("../../apps/desktop/src/" + name, import.meta.url)).text();
const [desktop, mobile, feed, phoneFeed, reader] = await Promise.all(["App.tsx", "phone/PhoneApp.tsx", "Feed.tsx", "phone/Feed.tsx", "Reader.tsx"].map(read));
const env = { keys: {}, label: () => "", skills: [{ id: "botany", name: "Botany" }], showMenu: { id: "show" },
  pinMoves: () => [], sourceImportanceActions: () => [], lessonFirst: (c: any) => c.next ?? c.lessons[0] };
const fn = (src: string, pattern: RegExp) => {
  const code = src.match(pattern)![1]!.replace(/<SkillIcon [^>]+\/>/g, "null").replaceAll("item.url!", "item.url");
  const js = new Bun.Transpiler({ loader: "tsx" }).transformSync("const make = " + code + ";");
  return new Function(...Object.keys(env), js + ";return make;")(...Object.values(env));
};
const macRow = fn(desktop!, /const rowActions = (\(r: Item\)[\s\S]*?\n  \]);/);
const macCourse = fn(desktop!, /const courseActions = (\(c: CourseLine\)[\s\S]*?\n  \]);/);
const phoneRow = fn(mobile!, /menu: (\(item\) => [\s\S]+?\n    \]),\n  };/);
const phoneCourse = fn(mobile!, /courseMenu: (\(c\) => [\s\S]+?\n    \]),/);
const common = { type: "article", title: "Reading", skills: [], captured_at: "2026-12-30T00:00:00Z" };
const article = { ...common, id: "bot", skills:["botany"], status: "reading", url: "https://example.org/botany" };
const archived = { ...article, archived_at: "2026-12-30T00:00:00Z" };
const ids = (rows: any[]) => rows.map(a => a.id);
const mac = ids(macRow(archived)), ios = ids(phoneRow(archived)), active = ids(phoneRow(article));
// Only actions present both on an ordinary iPhone article and on a single archived Mac article.
const absent = mac.filter(id => active.includes(id) && !ios.includes(id));
console.log({ mac, ios, active, absent });
const issues = absent.length ? ["Archive long press drops " + absent.join(", ")] : [];
for (const start of ["reading", "done"]) {
  const lessons = [start, "inbox"].map((status, i) => ({
    ...common, id: "lesson" + i, status, course: { id: "plants", title: "Plants", part: i + 1 },
  }));
  const c = linesOf(lessons as any, "toread")[0];
  if (c?.kind !== "course" || !c.next) throw Error("Course control changed");
  const open = (rows: any[]) => rows.find(a => a.id === "open").label;
  const mac = open(macCourse(c)), ios = open(phoneCourse(c));
  console.log({ start, next: c.next.id, status: c.next.status, mac, ios });
  if (mac !== ios) issues.push("The same lesson is called " + mac + " on Mac, " + ios + " on iPhone");
}
// Probe the two empty states against the Reader's third save option (D394).
const emptyMac = feed!.match(/<p>(New posts land here\..+?)<\/p>/)![1]!;
const emptyPhone = phoneFeed!.match(/phone-feed-empty">\s*<p>(.+?)<\/p>/)![1]!;
const keep = reader!.includes('onClick={keepPost}>{PHONE ? "Keep" : "Keep as source"}') && reader!.includes('ore<KeptPost>("feed", "keep", p.id)');
console.log({ emptyMac, emptyPhone, keep });
if (keep && /only .*highlight.*note/.test(emptyPhone) && !/\bKeep\b/.test(emptyPhone)) issues.push("The empty iPhone Feed denies the Keep option");
if (issues.length) throw Error(issues.join(" / "));
