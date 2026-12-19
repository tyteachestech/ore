// The names the `intl` test library is seeded with (seed-intl.ts), for the journeys that look for them.
/** One word no column holds: a real German one, and a made-up identifier with nowhere to break. */
export const LONG_WORD = "Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz";
export const LONG_ID = "a_very_long_identifier_with_no_place_to_break_" + "x".repeat(90);

export const SKILLS = {
  arabic: "اللغة العربية والتعلّم",
  japanese: "日本語の学習と記憶術",
  emoji: "🧠 Memory 👩🏽‍🔬🔥",
  long: LONG_WORD,
  hebrew: "עברית",
};
export const TITLES = {
  arabic: "أثر الاختبار: لماذا يتفوّق الاسترجاع على إعادة القراءة",
  chinese: "测试效应：为什么主动回忆比反复阅读更有效",
  japanese: "間隔反復の仕組みと忘却曲線について",
  hebrew: "אפקט הבחינה: למה שליפה מהזיכרון עדיפה על קריאה חוזרת",
  hindi: "परीक्षण प्रभाव और स्मृति",
  thai: "การทบทวนแบบเว้นระยะช่วยให้จำได้นานขึ้น",
  emoji: "🧪 Lab notes 👩🏽‍🔬 with families 👨‍👩‍👧‍👦 and flags 🇯🇵🇸🇦",
  long: `${LONG_WORD}${LONG_WORD}: ${LONG_ID}`,
  podcast: "بودكاست التعلّم — الحلقة ٤٢: كيف نتذكّر؟ (مع ضيف)",
  photo: "写真で読むノート",
};
