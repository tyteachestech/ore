// Settings' search, after T3 Code's (github.com/pingdotgg/t3code, MIT, apps/web/src/components/settings/settingsSearch.ts):
// one list of what can be found, each setting with the words someone might type for it, ranked as ⌘K ranks.
import { BINDINGS } from "./keys";
import { fold, nameRank, RANK } from "./match";

export type SettingsSection = "general" | "reading" | "review" | "ai" | "shortcuts";
export const SECTION_LABELS: Record<SettingsSection, string> = { general: "General", reading: "Reading", review: "Review", ai: "AI", shortcuts: "Keyboard shortcuts" };

/** `title`: the Row's own title, which the jump finds it by (`data-setting`), or a Group's; `group`: the Group it
 *  sits in, shown under it and found when the row itself isn't on screen (a Row shown only signed in);
 *  `key`: a shortcut, found in the shortcut list. */
export type SettingItem = { title: string; section: SettingsSection; group?: string; terms?: string; key?: string };

/** Every setting that can be found. `test/settings-search.test.ts` fails when a Row is missing from it. */
export const SETTINGS: readonly SettingItem[] = [
  { title: "Appearance", section: "general", terms: "theme light dark auto mode night look colour color" },
  { title: "Skill tags", section: "general", terms: "chips icons labels lists" },
  { title: "Library folder", section: "general", terms: "finder files path location where" },
  { title: "Sound effects", section: "general", group: "Sound", terms: "audio sounds mute quiet noise" },
  { title: "Mole’s voice", section: "general", group: "Sound", terms: "moles mole voice speech talk spoken mute" },
  { title: "Ore Cloud", section: "general", terms: "account sign in apple log out sign out delete" },
  { title: "Ore Sync", section: "general", group: "Ore Cloud", terms: "iphone phone devices recovery code sync" },
  { title: "Local library", section: "general", group: "Ore Cloud", terms: "icloud drive copy switch move sync" },
  { title: "Sync status", section: "general", group: "Ore Cloud", terms: "sync now last completed pending" },
  { title: "Note history", section: "general", group: "Ore Cloud", terms: "sync earlier versions restore recover conflicts" },
  { title: "Reading width", section: "reading", terms: "column line length narrow wide" },
  { title: "Text size", section: "reading", terms: "font size bigger smaller zoom larger" },
  { title: "Line spacing", section: "reading", terms: "leading line height" },
  { title: "Reading page", section: "reading", terms: "theme light dark sepia paper background colour color" },
  { title: "Reading font", section: "reading", terms: "typeface serif sans" },
  { title: "Minutes a day", section: "review", group: "Daily goal", terms: "goal ring time daily session" },
  { title: "Ask if a plan came up", section: "review", terms: "try check-in real use optional" },
  { title: "Weekdays only", section: "review", group: "Daily goal", terms: "weekends days" },
  { title: "New exercises a day", section: "review", group: "Daily goal", terms: "new limit cap" },
  { title: "When you review", section: "review", group: "Daily plan", terms: "plan habit routine" },
  { title: "Reminder", section: "review", group: "Daily plan", terms: "notification alert time remind" },
  { title: "Shortcut", section: "review", group: "Quick quiz", terms: "quick quiz hotkey global keys" },
  { title: "Show in menu bar", section: "review", group: "Quick quiz", terms: "menubar tray icon quick quiz" },
  { title: "Open at login", section: "review", group: "Quick quiz", terms: "startup launch restart quick quiz" },
  { title: "Remix exercises", section: "review", group: "Exercises", terms: "variants new questions apply" },
  { title: "AI provider", section: "ai", terms: "claude chatgpt codex openai anthropic vendor" },
  { title: "Model", section: "ai", terms: "sonnet opus haiku gpt ai" },
  { title: "Headings, tables and formulas in PDFs", section: "ai", terms: "pdf reader download page reader math" },
  { title: "Tutor", section: "ai", group: "By job", terms: "chat ai model" },
  { title: "Checking answers", section: "ai", group: "By job", terms: "grading grader ai model" },
  { title: "Writing exercises", section: "ai", group: "By job", terms: "questions ai model" },
  { title: "Ask your library", section: "ai", group: "By job", terms: "ask ai model" },
  // Each shortcut, after the settings (T3 Code's `secondary`): "highlight" finds its shortcut without burying a setting.
  ...BINDINGS.map((b) => ({ title: b.label, section: "shortcuts" as const, group: b.group, key: b.id, terms: "shortcut keys" })),
];

/** The iPhone's Settings (phone/Settings.tsx): one page, so a result names only its group. */
export const PHONE_SETTINGS: readonly SettingItem[] = [
  ...SETTINGS.filter((s) => ["Appearance", "Ask if a plan came up", "Minutes a day", "Weekdays only", "New exercises a day", "When you review", "Sound effects", "Mole’s voice", "Ore Cloud", "Ore Sync", "Sync status", "Note history"].includes(s.title)),
  { title: "Reminder", section: "review", group: "Daily plan", terms: "notification alert time remind" },
  { title: "Take a change back", section: "general", group: "Undo", terms: "undo redo shake swipe" },
];

/** The settings that match, best first; none for an empty search. A title is ranked as ⌘K ranks a name (`nameRank`,
 *  D401: "rem" starts Reminder, "ml" spells nothing here); below every title, a setting found only by its section,
 *  group or words for it (match-sorter's alias tier); shortcuts after settings (T3 Code's `secondary`). */
export function searchSettings(query: string, items: readonly SettingItem[] = SETTINGS): SettingItem[] {
  if (!query.trim()) return [];
  return items
    .flatMap((item, index) => {
      const rank = nameRank(item.title, query) || (nameRank([SECTION_LABELS[item.section], item.group, item.terms].join(" "), query) >= RANK.CONTAINS ? 1 : 0);
      return rank ? [{ item, index, rank }] : [];
    })
    .sort((a, b) => Number(!!a.item.key) - Number(!!b.item.key) || b.rank - a.rank || a.index - b.index)
    .map((r) => r.item);
}

/** A Row's or Group's anchor, from its title. */
export const settingId = (title: string) => fold(title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
