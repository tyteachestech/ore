// The `intl` test library (docs/guides/test-libraries.md): the seed, plus what one person who learns in more than
// English keeps beside it. Titles, skills, notes, highlights and exercises in Arabic and Hebrew (right to left),
// Chinese, Japanese and Thai (no spaces to break a line at), Hindi (marks that join), emoji (families, skin tones,
// flags), and words too long for any column; a podcast episode and a photographed page among the sources.
// All text is written for Ore. Same text on every run: bun seed-intl.ts <root>
import { $ } from "bun";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LONG_ID, LONG_WORD, SKILLS, TITLES } from "./intl-text.ts";
import { addSkill, addText, recordReview, setItemStatus, skillNotesPath, updateItemMeta, writeNewCard } from "../../../../packages/core/src/index.ts";

const root = process.argv[2]!;
await import("./seed.ts"); // the same argument: the seed's sources and skills come first, so a walk written for it still finds them
const lib = { root };
const CLI = `${import.meta.dir}/../../../../packages/cli/src/ore.ts`;
const FILES = `${import.meta.dir}/../../../../packages/core/test/fixtures/intake/files`;

const skill: Record<string, string> = {};
for (const [k, name] of Object.entries(SKILLS)) skill[k] = (await addSkill(lib, name, k === "emoji" || k === "long" ? "Craft" : "لغات 言語")).id;

const article = (title: string, sections: [string, string[]][]) => `# ${title}\n\n` + sections.map(([h, ps]) => `## ${h}\n\n${ps.join("\n\n")}`).join("\n\n") + "\n";
const past = (d: number) => new Date(Date.now() - d * 86400_000);

const arabic = await addText(lib, article(TITLES.arabic, [
  ["ما هو أثر الاختبار", [
    "ممارسة الاسترجاع هي سحب المعلومة من الذاكرة بدل إعادتها إليها. تُظهر عقود من الدراسات أن اختبارًا تدريبيًا يترك تعلّمًا أبقى من وقت مساوٍ يُقضى في إعادة القراءة.",
    "في دراسة Roediger و Karpicke (2006) تذكّرت مجموعة الاختبار نحو 50% أكثر بعد أسبوع واحد. يسمّى هذا «testing effect» في الأدبيات، ويظهر بعد يوم أو أكثر (FSRS v6، ‎90%‎ retention).",
  ]],
  ["لماذا ينجح", [
    "كل استرجاع ناجح يغيّر الذكرى نفسها: يقوّي الطريق إليها ويضيف إشارات جديدة. الاسترجاع المُجهِد يعطي مكاسب أكبر من السهل.",
    "- الجهد > السهولة\n- الثقة + التصحيح = hypercorrection\n- اختبر نفسك قبل أن تشعر أنك جاهز",
    "| الطريقة | بعد 5 دقائق | بعد أسبوع |\n| --- | --- | --- |\n| إعادة القراءة | أفضل قليلًا | أسوأ |\n| الاختبار | أسوأ قليلًا | أفضل بنحو 50% |",
  ]],
]), { skills: [skill.arabic!, "learning"] });
await updateItemMeta(lib, arabic.meta.id, (m) => ({ ...m, url: "https://example.org/ar/أثر-الاختبار", author: "ليلى الحسن ومحمد عبد الرحمن", published: "2025-03-09" }));

const chinese = await addText(lib, article(TITLES.chinese, [
  ["什么是测试效应", [
    "提取练习是指把信息从记忆中取出来，而不是再放回去。几十年的实验室和课堂研究表明，与花同样时间反复阅读相比，一次练习测验能带来更持久的学习效果，即使没有任何反馈也是如此。",
    "Roediger和Karpicke（2006）让学生阅读一段文章，然后重读或进行自由回忆测验。五分钟后重读组略好；一周后测验组多记住约50%。这种优势只在延迟之后才出现，所以学生很少自己注意到。",
  ]],
  ["如何用好它", ["把测验分散开来，把不同主题混在一起，每次尝试后核对答案。自由回忆、简答题和大声解释一个想法都算数。", "```python\n# 间隔：每次成功后间隔变长\ninterval = interval * ease  # 稳定性与难度\n```"]],
]), { skills: [skill.japanese!] });
await updateItemMeta(lib, chinese.meta.id, (m) => ({ ...m, url: "https://example.org/zh/测试效应", author: "王小明、李华", published: "2024-11-02" }));

const japanese = await addText(lib, article(TITLES.japanese, [
  ["忘却曲線", ["エビングハウスの忘却曲線は、学習した内容が時間とともにどのように失われるかを示します。復習するたびに曲線はゆるやかになり、次の復習までの間隔を長くできます。", "間隔反復（かんかくはんぷく）は、忘れかけた頃に思い出すことで記憶を強くする方法です。数式で書くと $R = e^{-t/S}$ となります。"]],
  ["使い方", ["毎日１０分から始めましょう。カードは短く、答えは一つに。"]],
]), { skills: [skill.japanese!, "learning"] });
await setItemStatus(lib, japanese.meta.id, "reading");

const hebrew = await addText(lib, article(TITLES.hebrew, [["מה זה", ["תרגול שליפה הוא משיכת מידע מהזיכרון במקום להחזיר אותו פנימה. מחקרים (2006) מראים יתרון של כ־50% אחרי שבוע."]]]), { skills: [skill.hebrew!] });
await addText(lib, article(TITLES.hindi, [["परिचय", ["स्मृति से जानकारी निकालना उसे दोबारा पढ़ने से अधिक प्रभावी है। क्ष त्र ज्ञ श्र जैसे संयुक्ताक्षर और मात्राएँ एक साथ जुड़ती हैं।"]]]), { skills: [skill.hebrew!] });
await addText(lib, article(TITLES.thai, [["บทนำ", ["การดึงข้อมูลออกจากความจำทำให้ความจำแข็งแรงขึ้นกว่าการอ่านซ้ำภาษาไทยไม่มีการเว้นวรรคระหว่างคำจึงตัดบรรทัดได้ยาก"]]]), { skills: [skill.japanese!] });
const emoji = await addText(lib, article(TITLES.emoji, [["🔥 Why 🧠 it works ✅", ["Emoji sit in the line like words: 👨‍👩‍👧‍👦 is one family, 👩🏽‍🔬 one scientist, 🇯🇵 one flag, 1️⃣ one keycap. 😀😃😄😁😆😅🤣😂🙂🙃😉😊😇🥰😍🤩😘😗☺️😚😙🥲😋😛😜🤪😝🤑🤗🤭🤫🤔🤐🤨😐😑😶😏😒🙄😬🤥😌😔😪🤤😴"]]]), { skills: [skill.emoji!] });
const long = await addText(lib, article(TITLES.long, [
  [`${LONG_WORD} ${LONG_ID}`, [
    `One word no column holds: ${LONG_WORD}${LONG_WORD}${LONG_WORD}. A link with nowhere to break: https://example.org/${"very-long-path-segment".repeat(8)}?${"q=1&".repeat(20)} and code \`${LONG_ID}\`.`,
    `| ${LONG_WORD} | ${LONG_ID} |\n| --- | --- |\n| ${LONG_WORD}${LONG_WORD} | 1 |`,
  ]],
]), { skills: [skill.long!] });
await updateItemMeta(lib, long.meta.id, (m) => ({ ...m, url: `https://example.org/${"very-long-path-segment".repeat(8)}`, author: `${LONG_WORD} ${LONG_WORD}` }));

// A podcast episode: its recording heard by a stand-in for the Mac's transcriber (as the seed's lecture), then the
// show, date and link an episode's page gives it.
const tmp = mkdtempSync(join(tmpdir(), "ore-seed-intl-"));
{
  const lines = ["مرحبًا بكم في حلقة جديدة من بودكاست التعلّم.", "اليوم نسأل: لماذا ننسى ما قرأناه أمس؟", "الجواب القصير: لأننا لم نحاول استرجاعه.", "جرّبوا retrieval practice لمدة 10 دقائق كل يوم.", "شكرًا لاستماعكم، وإلى اللقاء 👋"];
  const stamp = (s: number) => `00:00:${String(s).padStart(2, "0")}.000`;
  writeFileSync(join(tmp, "episode.vtt"), "WEBVTT\n\n" + lines.map((l, i) => `${stamp(i * 10)} --> ${stamp(i * 10 + 10)}\n${l}`).join("\n\n") + "\n");
  const rate = 8000, n = rate * 50;
  const wav = new Uint8Array(44 + n);
  const v = new DataView(wav.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, "data"); v.setUint32(40, n, true);
  wav.fill(128, 44);
  const file = join(tmp, `${TITLES.podcast.replace(/[:?]/g, "")}.wav`);
  writeFileSync(file, wav);
  writeFileSync(join(tmp, "transcribe"), `#!/bin/sh\ncat '${join(tmp, "episode.vtt")}'\n`, { mode: 0o755 });
  const out = await $`bun ${CLI} add ${file} --skill ${skill.arabic!} --no-enrich --json`.env({ ...process.env, ORE_LIBRARY: root, ORE_TRANSCRIBE: join(tmp, "transcribe") }).quiet();
  const episode = JSON.parse(out.stdout.toString()) as { id: string };
  await updateItemMeta(lib, episode.id, (m) => ({ ...m, title: TITLES.podcast, url: "https://example.org/podcast/42.mp3", author: "بودكاست التعلّم", published: "2026-01-15" }));
  await $`bun ${CLI} highlight ${episode.id} --exact ${"لأننا لم نحاول استرجاعه"} --intent keep --note ${"جرّب هذا غدًا ✅"}`.env({ ...process.env, ORE_LIBRARY: root }).quiet();
}
// A photographed page: the picture kept, its words as a stand-in for the Mac's text recognition reads them.
{
  const ocr = { pages: [{ lines: [
    { t: TITLES.photo, x: 0.06, y: 0.083, w: 0.42, h: 0.075, confidence: 1 },
    { t: "思い出すことは、読み返すことよりも記憶を強くします。", x: 0.06, y: 0.233, w: 0.7, h: 0.05, confidence: 1 },
    { t: "準備ができたと感じる前に、自分をテストしましょう。", x: 0.06, y: 0.3, w: 0.62, h: 0.05, confidence: 1 },
  ] }] };
  writeFileSync(join(tmp, "ocr.json"), JSON.stringify(ocr));
  writeFileSync(join(tmp, "ocr"), `#!/bin/sh\ncat '${join(tmp, "ocr.json")}'\n`, { mode: 0o755 });
  const photo = join(tmp, `${TITLES.photo}.png`);
  copyFileSync(join(FILES, "screenshot.png"), photo);
  await $`bun ${CLI} add ${photo} --skill ${skill.japanese!} --no-enrich --json`.env({ ...process.env, ORE_LIBRARY: root, ORE_OCR: join(tmp, "ocr") }).quiet();
}
await $`rm -rf ${tmp}`.quiet();

const hl = (id: string, exact: string, intent: string, note?: string) =>
  $`bun ${CLI} highlight ${id} --exact ${exact} --intent ${intent} ${note ? ["--note", note] : []}`.env({ ...process.env, ORE_LIBRARY: root }).quiet();
await hl(arabic.meta.id, "ممارسة الاسترجاع هي سحب المعلومة من الذاكرة بدل إعادتها إليها.", "keep", "هل يصحّ هذا للأطفال؟ (see Karpicke 2008)");
await hl(arabic.meta.id, "تذكّرت مجموعة الاختبار نحو 50% أكثر بعد أسبوع واحد", "card");
await hl(chinese.meta.id, "一周后测验组多记住约50%", "question", "这对儿童也成立吗？需要查一下原始论文的样本量和年龄范围。");
await hl(japanese.meta.id, "忘れかけた頃に思い出すことで記憶を強くする方法です", "keep", `${LONG_WORD}!`);
await hl(emoji.meta.id, "👨‍👩‍👧‍👦 is one family", "apply", "🧪👩🏽‍🔬 try on Thursday 🇯🇵");
await hl(hebrew.meta.id, "תרגול שליפה הוא משיכת מידע מהזיכרון", "keep", "לבדוק את המקור");

writeFileSync(join(arabic.dir, "notes.md"), `## الفكرة الكبرى\n\nالاختبار حدث تعلّم، لا مجرد قياس. الفائدة تظهر بعد تأخير (delay ≥ 1 يوم).\n\n- الجهد > السهولة\n- 日本語と العربية في سطر واحد 🧠\n- ${LONG_WORD}${LONG_WORD}\n\n> ملاحظة: راجع الفصل ٣.\n`);
writeFileSync(join(chinese.dir, "notes.md"), `## 要点\n\n测试是一种学习，而不仅仅是测量。${"这句话没有空格可以换行".repeat(12)}\n\n1. 分散练习\n2. 混合主题 🔀\n`);
for (const [k, text] of [["arabic", "## هذا الأسبوع\n\nراجعت ٢٠ تمرينًا كل صباح. الكلمات الطويلة مثل «الاستراتيجيات» تبقى في السطر.\n"], ["japanese", `## 今週\n\n毎朝二十問を復習しました。${"とても長い文章が続きます".repeat(10)}\n`], ["long", `## ${LONG_WORD}\n\n${LONG_ID}\n`]] as const) {
  const p = skillNotesPath(lib, skill[k]!);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, text);
}

const card = (item: string, skills: string[], question: string, answer: string, rubric: string[] = []) =>
  writeNewCard(lib, { kind: rubric.length ? "prompt" : "card", item, skills, topics: [], content_type: rubric.length ? "concept" : "fact", question, answer, rubric });
const cards = [
  card(arabic.meta.id, [skill.arabic!], "في دراسة Roediger و Karpicke (2006)، كم زاد تذكّر مجموعة الاختبار بعد أسبوع؟", "نحو 50% أكثر من مجموعة إعادة القراءة."),
  card(arabic.meta.id, [skill.arabic!, "learning"], "اشرح لماذا تخلق إعادة القراءة وهم الإتقان.", "إعادة القراءة تبني الطلاقة؛ الأُلفة تبدو كالمعرفة، فيبالغ المتعلّم في تقدير ما يستطيع استرجاعه.", ["يذكر الطلاقة أو الأُلفة", "يربطها بسوء تقدير ما يعرفه (overconfidence)"]),
  card(chinese.meta.id, [skill.japanese!], "一周后，测验组比重读组多记住多少？", "大约50%。"),
  card(chinese.meta.id, [skill.japanese!], "解释为什么反复阅读会让人产生“已经掌握”的错觉。", "反复阅读带来流畅感；熟悉的感觉被误认为是理解，所以学习者高估了自己能回忆的内容。", ["提到流畅感或熟悉感", "把它与高估自己的掌握程度联系起来"]),
  card(japanese.meta.id, [skill.japanese!], "忘却曲線を提唱したのは誰ですか？", "ヘルマン・エビングハウス"),
  card(emoji.meta.id, [skill.emoji!], "How many people are in 👨‍👩‍👧‍👦, and which flag is 🇯🇵?", "Four 👨‍👩‍👧‍👦; Japan 🇯🇵 ✅"),
  card(long.meta.id, [skill.long!], `What does ${LONG_WORD} regulate, and what is ${LONG_ID}?`, `${LONG_WORD}: the labelling of beef. ${LONG_ID}`),
  card(hebrew.meta.id, [skill.hebrew!], "מהו אפקט הבחינה?", "שליפה מהזיכרון מחזקת אותו יותר מקריאה חוזרת (בערך 50% אחרי שבוע)."),
];
// Reviewed a week ago, so each is due today beside the seed's.
for (const [i, c] of cards.entries()) if (i !== 3) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: past(7 + i) });
console.log("seeded intl", root);
