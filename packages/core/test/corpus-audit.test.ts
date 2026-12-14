import { expect, test } from "bun:test";
import { audit } from "../corpus/audit";

const rules = (body: string) => audit({ type: "epub" }, body).map((f) => f.rule);

test("the corpus audit flags a chapter's number and title split into two headings, and labels set as headings (#614)", () => {
  const split = "# 1\n\n# The Ferry Puzzle\n\nText.\n\n# 2\n\n## The Raft\n\nText.\n";
  expect(rules(split)).toContain("heading-split-in-two");
  const labels = "# One\n\n## Original story:\n\nA.\n\n## Source:\n\nB.\n\n## Note:\n\nC.\n";
  expect(rules(labels)).toContain("heading-is-a-label");
  const fine = "# 1. The Ferry Puzzle\n\nText.\n\n# 2. The Raft\n\nText.\n";
  expect(rules(fine)).not.toContain("heading-split-in-two");
  expect(rules(fine)).not.toContain("heading-is-a-label");
});

test("a tape keeps no trace of the address it was recorded from: signed links name it, plain and encoded (F-new-tape-address)", async () => {
  const { withoutAsker } = await import("../corpus/tape");
  const v4 = "203.0.113.7", v6 = "2001:db8:85a3::8a2e:370:7334", v6b = "2001%3Adb8%3A%3A99";
  const caption = `https://video.example/api/timedtext?v=abc&ip=${v4}&lang=en`;
  const page = `<a href="https://r1.example/videoplayback/expire/1/ip/${v6}/id/9">x</a> next=${encodeURIComponent(`https://v.example/t?ip=${v6}&x=1`)} Chrome/154.0.0.0 <script>var u="https://v.example/t?a=1\\u0026ip=${v6b}\\u0026b=2"</script>`;
  const tape = withoutAsker({
    link: "https://video.example/watch?v=abc",
    saved: "2026-12-14",
    answers: {
      [caption]: { status: 200, url: caption, type: "text/vtt", body: Buffer.from("WEBVTT\n\nhello").toString("base64") },
      "https://video.example/watch?v=abc": { status: 200, url: "https://video.example/watch?v=abc", type: "text/html", body: Buffer.from(page).toString("base64") },
    },
    ytdlp: JSON.stringify({ subtitles: { en: [{ url: caption }] }, also: `seen at ${v4}` }),
  });
  const all = JSON.stringify(tape) + Object.values(tape.answers).map((a) => Buffer.from(a.body ?? "", "base64").toString()).join("");
  expect(all).not.toContain(v4);
  expect(all).not.toContain(v6);
  expect(all).not.toContain(encodeURIComponent(v6));
  expect(all).not.toContain(v6b);
  // The link the import will ask for is still the key its answer sits under, and nothing else changed.
  const asked = (JSON.parse(tape.ytdlp!) as { subtitles: { en: { url: string }[] } }).subtitles.en[0]!.url;
  expect(tape.answers[asked]?.type).toBe("text/vtt");
  expect(all).toContain("Chrome/154.0.0.0");
  expect(all).toContain("ip=0.0.0.0&lang=en");
});

test("a picture's label with many escapes and no link after it is passed over at once, not tried every way (F-new-picture-label-hang)", async () => {
  const { figureSrcs } = await import("../src/figure");
  const { hasText } = await import("../src/ingest/page");
  const label = `![a${"\\_b".repeat(40)}][ref]`;
  const t0 = performance.now();
  expect(figureSrcs(`${label} then ![a\\]b](pic.png)`)).toEqual(["pic.png"]);
  expect(hasText(label)).toBe(false);
  expect(performance.now() - t0).toBeLessThan(500);
}, 3000);
