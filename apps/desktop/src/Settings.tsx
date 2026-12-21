import { UNREADABLE_HISTORY } from "../../../packages/core/src/sync/client";
import { useLate, Working } from "./Working";
import { signedInToSync, syncProblem, SYNC_UPDATED } from "./sync-said";
import { popUpShift } from "./pop-up";
import { BookOpen, ChevronsUpDown, Keyboard, Minus, Plus, Search, Settings as Gear, Sparkles, Target, X } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { toOpenTab } from "./HeadTabs";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { Button, buttonVariants } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import { Switch as UiSwitch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup as UiToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DropdownMenu as UiMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { openPath } from "@tauri-apps/plugin-opener";
import type * as React from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { escTaken, Hint } from "./Hint";
import { onBackdrop, Trap } from "./Trap";
import { comboOf, inTextField, is, label, rebind, useKeymap } from "./keys";
import { change, valueChange } from "./change";
import { ore, opt, PHONE, type SyncHistory, type SyncStatus } from "./ore";
import { cloud } from "./cloud";
import { MoreButton } from "./Menu";
import { setSounds, setVoice, useSounds, useVoice } from "./sfx";
import { TablesSetting } from "./Tables";
import { setTray, trayOn } from "./quick";
import { ShortcutEditor } from "./Shortcuts";
import { searchSettings, SECTION_LABELS, settingId, type SettingItem } from "./settings-search";
import { CHIP_LOOKS, chipLook, setChipLook, type ChipLook } from "./Skills";
import { errorText, inOrder, kept, load, save, useFocusWhileMounted, useLibraryChanges, useNarrow, type Notify } from "./util";
import { bigger, DEFAULT_SIZE, FONTS, PAGES, setFont, setPage, setSize, setSpacing, setWidth, SIZES, smaller, SPACINGS, useReading, WIDTHS, type Font, type Page, type Spacing, type Width } from "./reading";
import * as RadioGroup from "@radix-ui/react-radio-group";

type Vendor = "claude" | "codex";
type Review = { goal_minutes: number; weekdays_only: boolean; new_per_day: number; remix: boolean; plan: string; reminder: string };
/** `problems`: values in skills.yaml Ore left out for their defaults (a hand edit it can't use). */
type Job = "tutor" | "grade" | "write" | "ask";
type JobAi = { ai: Vendor; model: string } | null;
type Data = { library: string; ai: Vendor; ai_env: string | null; model: string; model_env: string | null; jobs: Record<Job, JobAi>; review: Review; problems?: string[] };
/** `group`: the heading it sits under in a menu. */
type Model = { id: string; label: string; description?: string; group?: string };

const SECTIONS = [
  { id: "general", label: "General", icon: Gear },
  { id: "reading", label: "Reading", icon: BookOpen },
  { id: "review", label: "Review", icon: Target },
  { id: "ai", label: "AI", icon: Sparkles },
  { id: "shortcuts", label: "Keyboard shortcuts", icon: Keyboard },
] as const;
type Section = (typeof SECTIONS)[number]["id"];

/** Up to an hour: the daily session runs from 10 minutes to 1 hour (docs/design/daily-session.md). */
const GOALS = [5, 10, 15, 20, 30, 45, 60];
/** The choices for Minutes a day: the list, plus the library's own goal when `ore goal` or a hand edit set one off it, so one is always shown picked. */
export const goalOptions = (now: number) => [...new Set([...GOALS, now])].sort((a, b) => a - b);
const NEW = [0, 5, 10, 20];
/** One line for the Mac and the iPhone. */
export const REMINDER_TEXT = "One notification at this time, only while today’s goal is still open.";
/** The choices for New exercises a day: the list, plus the library's own value when `ore goal` or a hand edit set one off it, so one is always shown picked. */
export const newOptions = (now: number) => [...new Set([...NEW, now])].sort((a, b) => a - b);
const VENDORS: { id: Vendor; label: string }[] = [
  { id: "claude", label: "Claude" },
  { id: "codex", label: "ChatGPT" },
];

/** The AI's jobs, each of which can run on its own AI (D356). */
const JOBS: { id: Job; label: string }[] = [
  { id: "tutor", label: "Tutor" },
  { id: "grade", label: "Checking answers" },
  { id: "write", label: "Writing exercises" },
  { id: "ask", label: "Ask your library" },
];

/** Reminder times, every half hour from 6:00 to 22:00. */
const TIMES = Array.from({ length: 33 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const clock = (t: string) => new Date(`2000-01-01T${t}:00`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Classes for the Mac's shadcn look only: the iPhone's Settings shares these rows and keeps its own look. */
const onMac = (...c: Parameters<typeof cn>) => (PHONE ? "" : cn(...c));

/** A settings button: shadcn's small outline Button on the Mac, the iPhone's own `settings-btn` there. */
function Btn({ className, variant = "outline", ...props }: React.ComponentProps<"button"> & { variant?: "outline" | "ghost" | "destructive" | "secondary" }) {
  if (PHONE) return <button className={className} {...props} />;
  return <Button variant={variant} size="sm" className={cn(className, "h-8 active:transform-none")} {...props} />;
}

/** A setting's on/off switch: shadcn's Switch, with the row's label naming it. */
function SettingSwitch(props: React.ComponentProps<typeof UiSwitch>) {
  return <UiSwitch {...props} />;
}

// Settings share one file and native side effects: their writes, and the form's read, go one after another
// (util.ts `inOrder`), also when the panel closes and opens again.
const SETTINGS = "settings";

const LAST = "ore.settings";
const home = (p: string) => p.replace(/^\/Users\/[^/]+/, "~");

const AGENT_AT = "ore.reminder-agent";
/** The reminder's time is in skills.yaml, which the iPhone's Settings can change through iCloud (D228): the Mac's
 *  LaunchAgent follows it when Ore opens or comes to the front. Only the installed app, so a dev build never takes it over. */
export function useReminderAgent() {
  useEffect(() => {
    if (PHONE || import.meta.env.DEV) return;
    const follow = () =>
      void ore<Data>("settings")
        .then(({ review: { reminder: t } }) => (load(AGENT_AT) === t ? undefined : invoke("set_reminder", { time: t || null }).then(() => save(AGENT_AT, t))))
        .catch(() => {});
    // Not at launch itself: every `ore` call then is a process competing with the ones that draw Home.
    const first = setTimeout(follow, 3000);
    addEventListener("focus", follow);
    return () => (clearTimeout(first), removeEventListener("focus", follow));
  }, []);
}

/** ⌘, (Codex, Linear): sections on the left, each a page of grouped rows with a title, one line on
 *  what it does and its control. Every change saves at once; Esc goes back to where he was. */
export type { Section as SettingsSection };
/** The iPhone's Settings says the same (phone/Settings.tsx). */
export const VOICE_TEXT = "A word from the mole when a session ends on a new level, a met goal or a rare recall.";

export function Settings({ section: initial, onClose, notify, giveBack }: { giveBack: () => HTMLElement | null; section?: Section; onClose: () => void; notify: Notify }) {
  const [section, setSection] = useState<Section>(() => initial ?? (SECTIONS.some((s) => s.id === load(LAST)) ? (load(LAST) as Section) : SECTIONS[0].id));
  const [data, setData] = useState<Data | null>(null);
  const sounds = useSounds();
  const voice = useVoice();
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  // F1253: the model menu lives in a portal. A quick second Escape can close
  // this sheet before the portal hands the keys back to its (now gone) button.
  useFocusWhileMounted(ref, giveBack);

  const changes = useLibraryChanges();
  // Until the saved settings are read a section shows only this device's own switches, which looked like the whole
  // of Review (real-use round 11): a read taking a while says so, and one that failed is tried again in place.
  const [tries, setTries] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let live = true;
    const before = dataRef.current;
    setError(null);
    const late = setTimeout(() => setSlow(true), 500);
    inOrder(SETTINGS, () => ore<Data>("settings")).then(
      (r) => { if (live && dataRef.current === before) { dataRef.current = r; setData(r); } },
      (e) => live && setError(errorText(e)),
    );
    return () => { live = false; clearTimeout(late); };
  }, [changes, tries]);

  // The models to pick from, asked of each provider's own CLI each time Settings opens, so a new model
  // shows up by itself. Until one answers, its menus show only the saved pick.
  const [models, setModels] = useState<Partial<Record<Vendor, Model[]>>>({});
  useEffect(() => {
    let live = true;
    for (const v of VENDORS) ore<Model[]>("models", v.id).then((list) => live && setModels((m) => ({ ...m, [v.id]: list })), () => live && setModels((m) => ({ ...m, [v.id]: [] })));
    return () => { live = false; };
  }, []);

  const [query, setQuery] = useState("");
  const [hit, setHit] = useState(0);
  const results = searchSettings(query);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // ⌘F, Find everywhere else, and / find a setting (T3 Code, System Settings).
      if (is(e, "filter") || (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !inTextField(e))) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key !== "Escape" || escTaken(e)) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** Each section opens at its top, as System Settings and Linear do: one scroller holds them all, so
   *  without this Review opened as far down as General had been scrolled (F296). */
  const main = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => void (main.current && (main.current.scrollTop = 0)), [section]);
  const pick = (s: string) => {
    setSection(s as Section);
    save(LAST, s);
  };
  /** A search result: its section, scrolled to the row, which glows twice and takes focus, so Space or an arrow
   *  changes it at once (T3 Code). A row shown only once the settings are read waits for that read. */
  const jumps = useRef(0);
  const jump = (item: SettingItem) => {
    const mine = ++jumps.current;
    setQuery("");
    setHit(0);
    pick(item.section);
    const asked = performance.now();
    let started = asked;
    const find = () => {
      if (mine !== jumps.current) return; // a newer jump, or Settings closed
      const page = main.current;
      const row = item.key
        ? page?.querySelector(`[data-key="${item.key}"]`)?.closest<HTMLElement>(".key-row")
        : page?.querySelector<HTMLElement>(`[data-setting="${settingId(item.title)}"]`) ?? (performance.now() - started > 600 && item.group ? page?.querySelector<HTMLElement>(`[data-setting="${settingId(item.group)}"]`) : null);
      // Rows shown from the saved settings wait for their read however long it takes (it ran 2.4 s in CI), then a moment more.
      if (!row) {
        if (!dataRef.current) started = performance.now();
        return void (performance.now() - started < 1500 && performance.now() - asked < 15000 && requestAnimationFrame(find));
      }
      row.scrollIntoView({ block: "center" });
      const control = item.key ? row.querySelector<HTMLElement>(`[data-key="${item.key}"]`) : row.matches(".settings-group") ? null : row.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled), [role=switch], [role=radio][aria-checked=true], [role=radio]");
      (control ?? searchRef.current)?.focus({ preventScroll: true });
      row.classList.remove("settings-found");
      void row.offsetWidth;
      row.classList.add("settings-found");
      row.addEventListener("animationend", () => row.classList.remove("settings-found"), { once: true });
    };
    requestAnimationFrame(find);
  };
  const onSearchKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape" && query) {
      e.preventDefault();
      e.stopPropagation();
      setQuery("");
      setHit(0);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!results.length) return;
      e.preventDefault();
      setHit((h) => (h + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
    } else if (e.key === "Enter" && results[hit]) {
      e.preventDefault();
      jump(results[hit]);
    }
  };
  const searching = !!query.trim();

  /** The settings as now shown, for an undo that runs after Settings has moved on. */
  const dataRef = useRef(data);
  dataRef.current = data;
  /** A setting he changed (change.ts): shown at once, ⌘Z takes it back, and it goes back if the CLI refuses it.
   *  Resolves false then, so a field can keep what he typed. `put` gives the form with this one field changed
   *  (true) or as it was (false), so a failure never rolls back a newer choice in another field. */
  const setting = async (message: string, put: (d: Data, on: boolean) => Data, write: (on: boolean) => Promise<unknown>): Promise<boolean> => {
    const ok = await change(notify, {
      message,
      kind: "quiet",
      key: SETTINGS,
      show: (on) => {
        const d = dataRef.current;
        if (d) setData((dataRef.current = put(d, on)));
      },
      write,
    });
    // Two choices for one field that both failed each go back to what stood before them, the second to the first's
    // value, which was never saved. So a failed one reads the form as saved, behind the writes still queued, and
    // never over a choice made since.
    const shown = dataRef.current;
    if (!ok) void inOrder(SETTINGS, () => ore<Data>("settings")).then((saved) => dataRef.current === shown && setData((dataRef.current = saved)), () => {});
    return ok;
  };
  /** What each goal setting is called in an Undone toast. */
  const NAMES: Record<string, string> = { minutes: "Minutes a day", "weekdays-only": "Weekdays only", "new-per-day": "New exercises a day", plan: "When you review", remix: "Remix exercises" };
  const setGoal = async <K extends keyof Review>(key: K, flag: string, value: Review[K]): Promise<boolean> => {
    const d = dataRef.current;
    if (!d) return false;
    const was = d.review[key];
    return change(notify, valueChange({
      message: `Changed “${NAMES[flag] ?? flag}”`, kind: "quiet", key: SETTINGS,
      field: `goal ${key}`, before: was, after: value,
      show: (v) => {
        const now = dataRef.current;
        if (now) setData((dataRef.current = { ...now, review: { ...now.review, [key]: v } }));
      },
      write: (v) => ore("goal", opt(flag, String(v))),
    }));
  };

  /** The reminder lives in skills.yaml and in a LaunchAgent that fires with the app closed (D67). */
  const setReminder = async (t: string): Promise<boolean> => {
    const d = dataRef.current;
    if (!d) return false;
    const was = d.review.reminder;
    return setting("Changed the reminder", (now, on) => ({ ...now, review: { ...now.review, reminder: on ? t : was } }), async (on) => {
      const [to, from] = on ? [t, was] : [was, t];
      await ore("goal", opt("reminder", to || "off"));
      // macOS refused it: put skills.yaml back, or a relaunch shows a time that never fires.
      await invoke("set_reminder", { time: to || null }).catch(async (e) => {
        await ore("goal", opt("reminder", from || "off")).catch(() => {});
        throw new Error(`macOS didn’t take the reminder (${errorText(e)}). Pick the time again to retry.`);
      });
      save(AGENT_AT, to);
    });
  };
  const setVendor = async (v: Vendor): Promise<boolean> => {
    const d = dataRef.current;
    if (!d) return false;
    const was = { ai: d.ai, model: d.model };
    const first = v === "claude" ? "sonnet" : "";
    return setting("Changed the AI provider", (now, on) => ({ ...now, ai: on ? v : was.ai, model: on ? first : was.model }), async (on) => {
      if (!on) return ore("settings", opt("ai", was.ai)).then(() => ore("settings", opt("model", was.model)));
      // The provider's own model, unless he has picked another since.
      const r = await ore<Data>("settings", opt("ai", v));
      const now = dataRef.current;
      if (now && now.ai === v && now.model === first) setData((dataRef.current = { ...now, model: r.model }));
    });
  };
  /** One job's own AI and model, or "" for the default above. */
  const setJob = async (job: Job, value: string): Promise<boolean> => {
    const d = dataRef.current;
    if (!d) return false;
    const was = d.jobs[job];
    const to = jobOf(value);
    return setting(`Changed the AI for “${JOBS.find((j) => j.id === job)!.label}”`, (now, on) => ({ ...now, jobs: { ...now.jobs, [job]: on ? to : was } }), (on) => {
      const own = on ? to : was;
      return ore("settings", opt("job", job), opt("ai", own?.ai ?? "default"), ...(own ? [opt("model", own.model)] : []));
    });
  };
  const setModel = async (m: string): Promise<boolean> => {
    const d = dataRef.current;
    if (!d) return false;
    const was = d.model;
    return setting("Changed the model", (now, on) => ({ ...now, model: on ? m : was }), (on) => ore("settings", opt("model", on ? m : was)));
  };

  const { width, size, page, font, spacing } = useReading();
  const keys = useKeymap();
  const [tray, setTrayState] = useState(trayOn);
  const [chips, setChips] = useState(chipLook);
  const [login, setLogin] = useState(false);
  useEffect(() => {
    invoke<boolean>("login_item", { on: null }).then((v) => setLogin(!!v), () => {});
  }, []);
  const title = SECTIONS.find((s) => s.id === section)!.label;
  // Enlarged or in a small window the section list runs across the top (F259): the same width as styles.css.
  const across = useNarrow(780);

  return (
    // A large sheet over the app (ChatGPT's settings): the app shows in the margin around it, and a click there closes it.
    <div className="settings ui bg-black/60" onMouseDown={onBackdrop(onClose)}>
      <div className="titlebar" data-tauri-drag-region />
      <Trap>
      <div className="settings-sheet rounded-xl border border-border bg-background text-foreground shadow-2xl" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Settings" data-gives-back="">
      <Tabs className="settings-tabs grid gap-0" orientation={across ? "horizontal" : "vertical"} value={section} onValueChange={pick}>
        <nav className={cn("settings-side bg-sidebar border-border p-3", searching && "searching")}>
          <div className="settings-head mb-3 gap-1.5 px-0">
            <Hint text={<>Close <kbd>Esc</kbd></>}>
              <Button variant="ghost" size="icon-sm" className="settings-back size-7 text-muted-foreground" aria-label="Close settings" onClick={onClose}>
                <X aria-hidden="true" />
              </Button>
            </Hint>
            <h2 className="text-sm font-semibold text-foreground">Settings</h2>
          </div>
          <label className="filter settings-search relative mb-3 flex h-8 items-center rounded-md border border-input bg-input/30 px-2.5 text-muted-foreground shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <input
              ref={searchRef}
              className="h-full min-w-0 flex-1 border-0 bg-transparent px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
              value={query}
              placeholder="Search"
              spellCheck={false}
              aria-label="Search settings"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={searching && results.length > 0}
              aria-controls={searching && results.length ? "settings-results" : undefined}
              aria-activedescendant={searching && results[hit] ? `settings-result-${hit}` : undefined}
              onChange={(e) => (setQuery(e.target.value), setHit(0))}
              onKeyDown={onSearchKey}
            />
            {query && (
              <Hint text={<>Clear <kbd>Esc</kbd></>}>
                <Button variant="ghost" size="icon-xs" className="settings-search-clear size-5 text-muted-foreground" aria-label="Clear search" onClick={() => (setQuery(""), searchRef.current?.focus())}>
                  <X aria-hidden="true" />
                </Button>
              </Hint>
            )}
          </label>
          {searching && (results.length ? (
            <div className="settings-results gap-0.5" id="settings-results" role="listbox" aria-label="Settings found">
              {results.map((r, i) => (
                <div
                  key={`${r.section}-${r.key ?? r.title}`}
                  id={`settings-result-${i}`}
                  role="option"
                  aria-selected={i === hit}
                  className="settings-result rounded-md px-2 py-1.5 aria-selected:bg-sidebar-accent aria-selected:text-sidebar-accent-foreground"
                  ref={i === hit ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                  onMouseMove={() => i !== hit && setHit(i)}
                  // The field keeps focus, so ↑↓ go on working after a click misses.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => jump(r)}
                >
                  <span className="text-sm text-foreground">{r.title}</span>
                  <small className="text-xs text-muted-foreground">{[SECTION_LABELS[r.section], r.group].filter(Boolean).join(" › ")}</small>
                </div>
              ))}
            </div>
          ) : (
            <p className="settings-none text-sm text-muted-foreground" role="status">No settings found</p>
          ))}
          <TabsList className="settings-list h-auto w-full items-stretch gap-0.5 bg-transparent p-0" aria-label="Settings sections" hidden={searching} onFocus={toOpenTab}>
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <TabsTrigger
                key={id}
                value={id}
                className="settings-tab h-8 flex-none justify-start gap-2 rounded-md border-0 px-2 text-sm font-normal text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground data-[state=active]:bg-sidebar-accent data-[state=active]:font-medium data-[state=active]:text-sidebar-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-sidebar-accent"
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </nav>

        <div className="settings-main" ref={main}>
          <div className="settings-page px-10 pt-10">
            <div className="settings-title mb-0 gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
              {/* Beside the title, where it takes no height: on a line of its own it pushed the page down as it came
                  and up as it went, under a click (F2199). */}
              {!data && !error && slow && <p className="loading text-sm text-muted-foreground" role="status">Loading your settings…</p>}
            </div>
            <Separator className="mt-4 mb-6" />
            {error && (
              <p className="err">
                {data ? error : `Couldn’t read your settings: ${error}`}
                {!data && <Button variant="outline" size="sm" className="settings-btn ml-2" onClick={() => (ref.current?.focus(), setTries((n) => n + 1))}>Try again</Button>}
              </p>
            )}
            {data?.problems?.map((p) => <p key={p} className="err">skills.yaml in your library: {p}. Fix it in a text editor.</p>)}

            <TabsContent value="reading" tabIndex={-1}>
              {/* The reader's own text, so each choice below shows as it is made (Books' and Kindle's Aa do this over the page). */}
              <div className="settings-sample mb-6 rounded-xl border border-border" aria-hidden="true">
                <p className="doc">Pulling an idea out of memory changes the memory itself. Each recall makes the next one easier, most of all when it takes some effort.</p>
              </div>
              <Group>
                <Row title="Reading width">
                  <Seg label="Reading width" value={width} options={WIDTHS} onChange={(v) => setWidth(v as Width)} />
                </Row>
                <Row title="Text size">
                  {size !== DEFAULT_SIZE && (
                    <Button variant="link" size="sm" className="settings-link h-8 px-1 text-muted-foreground" onClick={() => setSize(DEFAULT_SIZE)}>
                      Default
                    </Button>
                  )}
                  <div className="seg flex h-8 items-center gap-0 rounded-md border border-input bg-transparent p-0 shadow-xs" role="group" aria-label="Text size">
                    <Hint text="Smaller text" keys="smaller">
                      <Button variant="ghost" size="icon-sm" className="seg-item h-full min-w-8 rounded-r-none px-0 text-foreground" aria-label="Smaller text" disabled={size === SIZES[0]} onClick={smaller}>
                        <Minus aria-hidden="true" />
                      </Button>
                    </Hint>
                    <span className="seg-value min-w-9 border-x border-input text-sm text-foreground tabular-nums" aria-live="polite">{size}</span>
                    <Hint text="Bigger text" keys="bigger">
                      <Button variant="ghost" size="icon-sm" className="seg-item h-full min-w-8 rounded-l-none px-0 text-foreground" aria-label="Bigger text" disabled={size === SIZES[SIZES.length - 1]} onClick={bigger}>
                        <Plus aria-hidden="true" />
                      </Button>
                    </Hint>
                  </div>
                </Row>
                <Row title="Line spacing">
                  <Seg label="Line spacing" value={spacing} options={SPACINGS} onChange={(v) => setSpacing(v as Spacing)} />
                </Row>
                <Row title="Reading page" text="The rest of the app stays dark.">
                  <Previews label="Reading page" value={page} options={PAGES} onChange={(v) => setPage(v as Page)} render={(o) => <span className="preview-page" data-page={o.id}><i /><i /><i /></span>} />
                </Row>
                <Row title="Reading font">
                  <Previews label="Reading font" value={font} options={FONTS} onChange={(v) => setFont(v as Font)} render={(o) => <span className="preview-font" data-font={o.id}>Aa</span>} />
                </Row>
              </Group>
            </TabsContent>

            <TabsContent value="ai" tabIndex={-1}>
              {data && (
                  <Group>
                    <Row
                      title="AI provider"
                      text={data.ai_env ? `Set to ${data.ai_env} by ORE_AI in the app's environment.` : "Drafts exercises and checks answers, using the Claude Code or Codex CLI on this Mac."}
                    >
                      <Seg
                        label="AI provider"
                        value={running(data)}
                        options={VENDORS}
                        disabled={!!data.ai_env}
                        onChange={(v) => void setVendor(v as Vendor)}
                      />
                    </Row>
                    <Row
                      title="Model"
                      text={data.model_env ? `Set to ${data.model_env} by ORE_AI_MODEL in the app's environment.` : undefined}
                    >
                      <SelectMenu
                        label="Model"
                        value={data.model}
                        options={modelOptions(data, models[running(data)] ?? null)}
                        disabled={!!data.model_env}
                        onChange={(v) => void setModel(v)}
                      />
                    </Row>
                    {!PHONE && <TablesSetting notify={notify} Row={Row} />}
                  </Group>
              )}
              {data && (
                  <Group title="By job">
                    {JOBS.map((j) => (
                      <Row key={j.id} title={j.label}>
                        <SelectMenu
                          label={j.label}
                          value={jobValue(data.jobs[j.id])}
                          options={jobOptions(data.jobs[j.id], models)}
                          disabled={!!data.ai_env}
                          onChange={(v) => void setJob(j.id, v)}
                        />
                      </Row>
                    ))}
                  </Group>
              )}
            </TabsContent>

            <TabsContent value="general" tabIndex={-1}>
              <Group>
                <Row title="Skill tags" text="How a source's skills show in lists. Icon only leaves more room for titles.">
                  <Seg label="Skill tags" value={chips} options={CHIP_LOOKS} onChange={(v) => { setChipLook(v as ChipLook); setChips(v as ChipLook); }} />
                </Row>
                {/* Drawn before the library's settings are in, so the rows under it don't move as they land and a
                    click on a switch as Settings opens isn't lost (F2199). */}
                <Row title="Library folder" text="Your sources, notes and exercises, kept as plain files.">
                  {data && (
                    <Hint text={data.library}>
                      <span className="settings-path font-mono text-xs text-muted-foreground">{home(data.library)}</span>
                    </Hint>
                  )}
                  <Button variant="outline" size="sm" className="settings-btn active:transform-none" disabled={!data} onClick={() => data && openPath(data.library).catch((e) => notify(errorText(e), "error"))}>
                    Show in Finder
                  </Button>
                </Row>
              </Group>
              <Group title="Sound">
                <Row title="Sound effects" text="A short sound when you show an answer, rate it, reach your goal and finish." htmlFor="sounds">
                  <SettingSwitch id="sounds" checked={sounds} onCheckedChange={setSounds} />
                </Row>
                <Row title="Mole’s voice" text={VOICE_TEXT} htmlFor="voice">
                  <SettingSwitch id="voice" checked={voice} onCheckedChange={setVoice} />
                </Row>
              </Group>
              <CloudAccount notify={notify} />
            </TabsContent>

            <TabsContent value="review" tabIndex={-1}>
              {data && (
                <Group title="Daily goal">
                  <Row title="Minutes a day" text="Review time that fills the ring on Home.">
                    <Seg
                      label="Minutes a day"
                      value={String(data.review.goal_minutes)}
                      options={goalOptions(data.review.goal_minutes).map((m) => ({ id: String(m), label: String(m) }))}
                      onChange={(v) => void setGoal("goal_minutes", "minutes", Number(v))}
                    />
                  </Row>
                  <Row title="Weekdays only" text="Weekends never count against your week." htmlFor="weekdays">
                    <SettingSwitch
                      id="weekdays"
                      checked={data.review.weekdays_only}
                      onCheckedChange={(v) => void setGoal("weekdays_only", "weekdays-only", v)}
                    />
                  </Row>
                  <Row title="New exercises a day" text="Exercises seen for the first time each day. Reviews are never capped.">
                    <Seg
                      label="New exercises a day"
                      value={String(data.review.new_per_day)}
                      options={newOptions(data.review.new_per_day).map((m) => ({ id: String(m), label: String(m) }))}
                      onChange={(v) => void setGoal("new_per_day", "new-per-day", Number(v))}
                    />
                  </Row>
                </Group>
              )}
              {data && (
                <Group title="Daily plan">
                  <Row title="When you review" text="Tie review to something you already do every day.">
                    <PlanField plan={data.review.plan} onSave={(v) => setGoal("plan", "plan", v)} />
                  </Row>
                  <Row title="Reminder" text={REMINDER_TEXT}>
                    <SelectMenu label="Reminder time" value={data.review.reminder} options={REMINDERS} onChange={(t) => void setReminder(t)} />
                  </Row>
                </Group>
              )}
              <Group title="Quick quiz">
                <Row title="Shortcut" text="Press it in any app for an exercise or two while you wait. It counts toward today’s goal; Esc puts it away.">
                  <QuizShortcut notify={notify} />
                </Row>
                <Row title="Show in menu bar" text="A click on the icon opens the quick quiz." htmlFor="tray">
                  <SettingSwitch id="tray" checked={tray} onCheckedChange={(v) => {
                    setTrayState(v);
                    setTray(v, keys["quick-quiz"]).catch((e) => {
                      setTrayState(!v);
                      notify(errorText(e), "error");
                    });
                  }} />
                </Row>
                <Row title="Open at login" text="So the shortcut and menu bar icon still work after your Mac restarts." htmlFor="login">
                  <SettingSwitch id="login" checked={login} onCheckedChange={(v) => {
                    setLogin(v);
                    invoke<boolean>("login_item", { on: v }).then((now) => setLogin(!!now), (e) => {
                      setLogin(!v);
                      notify(`Open at login couldn’t be turned ${v ? "on" : "off"}: ${errorText(e)}`, "error");
                    });
                  }} />
                </Row>
              </Group>
              {data && (
                <Group title="Exercises">
                  <Row title="Remix exercises" text="Exercises you know come back as new questions on the same idea, so you apply it instead of reciting it." htmlFor="remix">
                    <SettingSwitch id="remix" checked={data.review.remix} onCheckedChange={(v) => void setGoal("remix", "remix", v)} />
                  </Row>
                </Group>
              )}
            </TabsContent>

            <TabsContent value="shortcuts" tabIndex={-1}>
              <ShortcutEditor notify={notify} inPage />
            </TabsContent>
          </div>
        </div>
      </Tabs>
      </div>
      </Trap>
    </div>
  );
}

/** The quick quiz's system-wide shortcut, recorded like Raycast's hotkey field: click, type the keys;
 *  × turns it off. */
function QuizShortcut({ notify }: { notify: Notify }) {
  const keys = useKeymap();
  const combo = keys["quick-quiz"];
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (c: string) => {
    const why = rebind("quick-quiz", c);
    setError(why);
    setRecording(false);
  };
  return (
    <span className="settings-hotkey">
      {error && <span className="err">{error}</span>}
      <Button
        variant="outline"
        size="sm"
        className={cn("settings-btn h-8 active:transform-none", recording && "rec border-ring ring-[3px] ring-ring/50")}
        aria-label={combo ? `Quick quiz shortcut: ${label(combo)}. Press to change` : "Record quick quiz shortcut"}
        onClick={(e) => {
          // WebKit does not focus buttons on a mouse click; the recorder receives keys here.
          e.currentTarget.focus();
          setError(null);
          setRecording((r) => !r);
        }}
        onBlur={() => setRecording(false)}
        onKeyDown={(e) => {
          if (!recording) return;
          // Swallow everything while recording so no other shortcut fires, Esc included.
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") return setRecording(false);
          const c = comboOf(e.nativeEvent);
          if (c) set(c);
        }}
      >
        {recording ? "Type keys…" : combo ? <Kbd>{label(combo)}</Kbd> : "Record shortcut"}
      </Button>
      {combo && !recording && (
        <Hint text="Turn off">
          <Button
            variant="ghost"
            size="icon-sm"
            className="settings-clear text-muted-foreground"
            aria-label="Turn off the quick quiz shortcut"
            onClick={() => {
              const was = combo;
              set("");
              const to = (c: string) => async () => {
                const why = rebind("quick-quiz", c);
                if (why) throw new Error(why);
              };
              notify("Turned off the quick quiz shortcut", "info", to(was), to(""));
            }}
          >
            <X aria-hidden="true" />
          </Button>
        </Hint>
      )}
    </span>
  );
}

/** `title`: only where a section holds more than one group. */
export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={cn("settings-group", onMac("mb-8"))} data-setting={title ? settingId(title) : undefined}>
      {title && <h2 className={onMac("mb-1 text-base font-semibold tracking-tight text-foreground")}>{title}</h2>}
      <div className={cn("settings-card", onMac("ui bg-transparent p-0"))}>{children}</div>
    </section>
  );
}

/** `text`: one line the title can't say, or none. */
export function Row({ title, text, htmlFor, children }: { title: string; text?: ReactNode; htmlFor?: string; children?: ReactNode }) {
  return (
    <div className={cn("settings-row", onMac("gap-x-6 py-3 border-border"))} data-setting={settingId(title)}>
      <div className="settings-row-text">
        {htmlFor ? <label htmlFor={htmlFor} className={onMac("text-sm font-medium leading-none text-foreground")}>{title}</label> : <span className={onMac("text-sm font-medium leading-none text-foreground")}>{title}</span>}
        {text && <p className={onMac("mt-1.5 text-sm leading-snug text-muted-foreground")}>{text}</p>}
      </div>
      {children !== undefined && <div className={cn("settings-row-control", onMac("gap-2"))}>{children}</div>}
    </div>
  );
}

/** Apple's logo, as Apple draws it: its Sign in with Apple button must carry the logo unaltered (HIG), so this one
 *  glyph is not redrawn on the pixel grid (D105). */
const AppleLogo = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
  </svg>
);

// The Mac command outlives Settings. A reopened dialog uses the same
// disabled controls until the command finishes and the status is read again.
// Never hold the recovery code outside the dialog that asked for it.
type SyncJob = { step: "move" | "on" | "off" | "show"; on: boolean; folder?: SyncStatus["folder"]; retry?: boolean };
let syncing: SyncJob | null = null;
const syncListeners = new Set<() => void>();
const watchSync = (update: () => void) => (syncListeners.add(update), () => void syncListeners.delete(update));
export const useSyncJob = () => useSyncExternalStore(watchSync, () => syncing);
function setSyncJob(job: SyncJob | null) {
  syncing = job;
  for (const update of syncListeners) update();
}
const COPY_SLOT = "sync-copy";

/** His Ore Cloud account, the same on the Mac and the iPhone (cloud.ts): Apple's own Sign in with Apple button
 *  (white, for a dark page: HIG), or that he is signed in, with Sign out and Delete account. Deleting can't be
 *  taken back, so it asks first on both: a step with the one red row that does it (D398; a sheet on the iPhone). */
export function CloudAccount({ notify }: { notify?: Notify }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [accountJob, setBusy] = useState<"in" | "out" | "delete" | null>(null);
  const job = useSyncJob();
  const busy = accountJob ?? job?.step;
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  /** He pressed something here: focus follows to the button that took its place. */
  const moved = useRef(false);
  useEffect(() => {
    let live = true;
    cloud.signedIn().then((on) => live && setSignedIn(on), () => live && setSignedIn(false));
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (moved.current && !busy) (moved.current = false, box.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }));
  }, [signedIn, busy]);

  const run = async (what: "in" | "out" | "delete", action: string, call: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(what);
    setError(null);
    const was = signedIn;
    try {
      await call();
    } catch (e) {
      setError(errorText(e, action));
    }
    // What the shell holds now, whatever the answer was. A closed Apple sheet changes nothing and says nothing.
    const now = await cloud.signedIn().catch(() => !!was);
    if (!was && now) signedInToSync();
    moved.current = now !== was;
    setSignedIn(now);
    setBusy(null);
  };
  const here = PHONE ? "iPhone" : "Mac";
  const remove = () => void run("delete", "delete your account", cloud.deleteAccount);
  const SURE = "Delete my Ore Cloud account";

  if (signedIn === null) return null;
  return (
    <Group title="Ore Cloud">
      <div ref={box} className="cloud-account">
        {signedIn ? (
          <>
            <Row title="Signed in with Apple" text="Your account keeps Ore Sync.">
              <Btn className="settings-btn" disabled={!!busy} onClick={() => void run("out", "sign out", PHONE ? async () => (await import("./phone/sync")).signOutHere(cloud.signOut) : cloud.signOut)}>
                {busy === "out" ? "Signing out…" : "Sign out"}
              </Btn>
            </Row>
            <SyncRows notify={notify} busy={!!busy} job={job} />
            <Row title="Delete account" text={`Deletes everything Ore Cloud keeps about you, your synced library too. Your library on this ${here} stays.`}>
              {busy === "delete" ? (
                <Btn className="settings-btn" disabled>Deleting…</Btn>
              ) : PHONE && busy ? (
                <Btn className={cn("settings-btn danger", onMac("text-destructive"))} aria-label="Delete account" disabled>Delete…</Btn>
              ) : PHONE ? (
                <MoreButton label="Delete account" className="settings-btn danger" icon="Delete…" actions={[{ id: "delete", label: SURE, danger: true, run: remove }]} />
              ) : (
                <UiMenu>
                  <DropdownMenuTrigger asChild disabled={!!busy}>
                    <Button variant="outline" size="sm" className="settings-btn danger h-8 text-destructive active:transform-none" aria-label="Delete account">Delete…</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="menu-list" align="end" sideOffset={4} collisionPadding={8}>
                    <DropdownMenuItem variant="destructive" className="menu-item danger" onSelect={remove}>{SURE}</DropdownMenuItem>
                  </DropdownMenuContent>
                </UiMenu>
              )}
            </Row>
          </>
        ) : (
          <Row title="Account" text="Sign in to sync your Mac and iPhone with Ore Sync. Free up to 1 GB.">
            <button className="apple-btn" disabled={!!busy} onClick={() => void run("in", "sign in", PHONE ? async () => ((await cloud.signIn()) ? void (await import("./phone/sync")).signedInHere() : undefined) : cloud.signIn)}>
              <AppleLogo />
              Sign in with Apple
            </button>
          </Row>
        )}
        {busy === "in" && (
          <p className="cloud-error cloud-wait" role="status">
            {PHONE ? "Waiting for Apple…" : "Finish signing in with Apple in your browser. "}
            {/* On the Mac the wait is his browser tab, which he may close: Cancel ends it. */}
            {!PHONE && <button className={cn("link", buttonVariants({ variant: "link", size: "sm" }), "h-auto p-0")} onClick={() => void cloud.cancel()}>Cancel</button>}
          </p>
        )}
        {error && <p className="err cloud-error" role="alert">{error}</p>}
      </div>
    </Group>
  );
}

/** Ore Sync (docs/design/ore-sync.md, D405): this Mac and the iPhone in step through Ore Cloud, sealed with a key only
 *  his devices hold. The Mac turns it on and gives the recovery code; the iPhone takes the code, then starts again on
 *  its own folder. Turning it off keeps the files on this iPhone. */
function SyncRows({ notify, busy, job }: { notify?: Notify; busy: boolean; job: SyncJob | null }) {
  const [enabled, setOn] = useState<boolean | null>(null);
  const [libraryFolder, setFolder] = useState<SyncStatus["folder"]>();
  const on = enabled ?? job?.on ?? null;
  const folder = libraryFolder ?? job?.folder;
  const moving = job?.step === "move";
  const feedback = useRef<HTMLParagraphElement>(null);
  const requestedCopy = useRef(false);
  const [asking, setAsking] = useState(false);
  const action = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const [code, setCode] = useState<string | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // He can reach the switch before the next line fits. Reveal just the response to
  // his request, without taking focus or scrolling down on a fresh visit to General.
  useLayoutEffect(() => {
    if (!requestedCopy.current) return;
    feedback.current?.scrollIntoView({ block: "nearest" });
    if (!moving) requestedCopy.current = false;
  }, [moving, error]);
  useEffect(() => () => {
    // Outside Settings the progress toast takes over from the inline status.
    if (syncing?.step === "move") notify?.("Copying and checking your library…", "progress", undefined, undefined, undefined, false, COPY_SLOT);
  }, [notify]);
  useEffect(() => {
    if (job) return;
    let live = true;
    const ask = PHONE ? import("./phone/sync").then((m) => m.syncKey()).then(Boolean) : import("./sync").then((m) => m.syncSettings.status()).then((s) => {
      if (live) setFolder(s.folder);
      return s.on;
    });
    ask.then((v) => live && setOn(v), (e) => live && (PHONE ? setOn(false) : setError(errorText(e, "check Ore Sync"))));
    return () => { live = false; };
  }, [job]);
  useEffect(() => {
    if (refocus.current && !busy) {
      refocus.current = false;
      action.current?.focus({ preventScroll: true });
    }
  }, [busy]);
  const phone = async (code?: string) => {
    const retry = syncing?.retry ? syncing.step : null;
    if (((busy || syncing) && !retry) || on === null) return;
    const change: SyncJob = { step: retry ?? (code ? "on" : "off"), on };
    setSyncJob(change);
    setError(null);
    let sync: typeof import("./phone/sync") | undefined;
    try {
      sync = await import("./phone/sync");
      if (retry) await sync.finishSyncChange();
      else if (code) await sync.joinSync(code);
      else await sync.leaveSync();
      // Keep the controls disabled until the new page takes over.
      location.reload();
    } catch (e) {
      setError(errorText(e, retry ? "save your changes" : code ? "turn on Ore Sync" : "turn off Ore Sync"));
      refocus.current = true;
      setSyncJob(sync?.needsFinalSave() ? { ...change, retry: true } : null);
    }
  };
  const waiting = useLate(PHONE && !!job && !job.retry, 250);
  const progress = waiting && job && <Working stage="write" label={job.step === "on" ? "Turning on Ore Sync…" : "Turning off Ore Sync…"} />;
  const mac = async (step: SyncJob["step"]) => {
    if (busy || syncing || on === null) return;
    requestedCopy.current = step === "move";
    setSyncJob({ step, on, folder });
    setError(null);
    let switched = false;
    let changed = false;
    try {
      const { syncSettings } = await import("./sync");
      if (step === "show") {
        setCode(await syncSettings.showCode());
      } else if (step === "off") {
        await syncSettings.turnOff();
        changed = true;
        setOn(false);
        setCode(null);
      } else {
        if (step === "move") {
          await syncSettings.useLocal();
          switched = true;
          setFolder("local");
        }
        if (!on) {
          setCode(await syncSettings.turnOn());
          changed = true;
          setOn(true);
        }
        if (switched) notify?.("Using the verified copy on this Mac.", "info", undefined, undefined, undefined, false, COPY_SLOT);
      }
    } catch (e) {
      const message = errorText(e, switched ? "turn on Ore Sync" : "update Ore Sync");
      const text = switched ? "Your library is on this Mac. " + message : message;
      setError(text);
      if (!action.current) notify?.(text, "error", undefined, undefined, undefined, false, step === "move" ? COPY_SLOT : undefined);
    } finally {
      refocus.current = true;
      setSyncJob(null);
      if (changed || switched) window.dispatchEvent(new Event("ore:sync-folder"));
    }
  };
  const copy = (c: string) => void navigator.clipboard.writeText(c).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)), (e) => setError(errorText(e, "copy the code")));

  if (on === null) return error && <p className="err cloud-error" role="alert">{error}</p>;
  // Keep the trigger focusable while copying, so the closing menu can return focus to it (F1648).
  const move = !PHONE && (folder === "icloud" || moving) && (
    <UiMenu open={asking} onOpenChange={(next) => (!next || !busy) && setAsking(next)}>
      <DropdownMenuTrigger asChild>
        <Button ref={action} variant="outline" size="sm" className="settings-btn h-8 active:transform-none" aria-disabled={busy}>{on ? "Use local copy…" : "Turn on…"}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="menu-list" align="end" sideOffset={4} collisionPadding={8}>
        <DropdownMenuItem className="menu-item" onSelect={() => void mac("move")}>{on ? "Copy and switch" : "Copy, switch and turn on"}</DropdownMenuItem>
        <DropdownMenuItem className="menu-item">Cancel</DropdownMenuItem>
      </DropdownMenuContent>
    </UiMenu>
  );
  const copyHere = "Ore checks a copy on this Mac before switching. The original stays in iCloud Drive.";
  const problem = error && <p className="err cloud-error" role="alert" ref={feedback}>{error}</p>;
  if (PHONE && job?.retry) return <>
    <Row title="Ore Sync" text="Save your last changes to finish restarting Ore.">
      <Btn className="settings-btn" autoFocus onClick={() => void phone()}>Try again</Btn>
    </Row>
    {problem}
  </>;
  const switchRow = move && <>
    {on ? <Row title="Local library" text={copyHere}>{move}</Row> : <Row title="Ore Sync" text={`Keep this Mac and your iPhone in step. ${copyHere}`}>{move}</Row>}
    {moving && <p className="cloud-error" ref={feedback}><Working label="Copying and checking…" /> Keep Ore open and wait to edit until the copy finishes.</p>}
    {problem}
  </>;
  return (
    <>
      {PHONE ? (
        on ? (
          <Row title="Ore Sync" text={progress || "On. This iPhone and your Mac stay in step through Ore Cloud."}>
            <Btn ref={action} className="settings-btn" disabled={busy} onClick={() => void phone()}>Turn off</Btn>
          </Row>
        ) : typed === null ? (
          <Row title="Ore Sync" text="Keeps this iPhone and your Mac in step, free up to 1 GB. Turn it on on your Mac first, then copy its code.">
            <Btn className="settings-btn" disabled={busy} onClick={() => setTyped("")}>Turn on</Btn>
          </Row>
        ) : (
          <Row title="Recovery code" htmlFor="sync-code" text={progress || "Paste the code your Mac showed."}>
            <input
              id="sync-code"
              className="field sync-code"
              autoFocus
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder="XXXX-XXXX-…"
              disabled={busy}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && typed.trim() && void phone(typed)}
            />
            <Btn ref={action} className="settings-btn" disabled={busy || !typed.trim()} onClick={() => void phone(typed)}>Join</Btn>
          </Row>
        )
      ) : on ? (
        <>
          <Row title="Ore Sync" text={code ? "On. Paste this code on your iPhone in Settings › Ore Cloud › Ore Sync › Turn on. Keep a copy safe. If you lose the code and your devices, nobody can open your synced library." : "On. This Mac and your iPhone stay in step through Ore Cloud."}>
            <Btn ref={move ? undefined : action} className="settings-btn" disabled={busy} onClick={() => void mac("off")}>Turn off</Btn>
          </Row>
          {switchRow}
          <Row title="Recovery code">
            {code ? (
              <>
                <code className="sync-code rounded-md bg-muted px-2 py-1 font-mono text-sm">{code}</code>
                <Btn className="settings-btn" onClick={() => copy(code)}>{copied ? "Copied" : "Copy"}</Btn>
              </>
            ) : (
              <Btn className="settings-btn" disabled={busy} onClick={() => void mac("show")}>Show</Btn>
            )}
          </Row>
        </>
      ) : switchRow || (
        <Row title="Ore Sync" text={folder === "local" ? "Off. Your library stays on this Mac." : "Keeps this Mac and your iPhone in step, sealed so only your devices can read it. Free up to 1 GB."}>
          <Btn ref={action} className="settings-btn" disabled={busy} onClick={() => void mac("on")}>Turn on</Btn>
        </Row>
      )}
      {on && !moving && <SyncActivity />}
      {!move && problem}
    </>
  );
}

type NoteIndex = Exclude<SyncHistory, string>;

async function historyOfNotes(blob?: string) {
  if (PHONE) return (await import("./phone/sync")).noteHistory(blob);
  return ore<SyncHistory>("sync", "history", ...(blob ? [blob] : []));
}

/** Like Notes, show the earlier writing on its own. A copy leaves the current note intact. `read` is the history's
 *  source, the tests' own in `test/fixtures/sync-activity.tsx`. */
export function SyncActivity({ read = historyOfNotes }: { read?: typeof historyOfNotes }) {
  const [index, setIndex] = useState<NoteIndex>();
  const [problem, setProblem] = useState(syncProblem);
  const [checking, setChecking] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState<{ blob: string; text?: string; error?: string; copied?: boolean }>();
  const request = useRef(0);
  useEffect(() => {
    let reads = 0;
    const refresh = () => {
      const n = ++reads;
      setProblem(syncProblem());
      void read().then((v) => {
        if (n === reads && v && typeof v !== "string") setIndex(v);
        // In its own words: signed out is not a lost connection.
      }, (e) => n === reads && setProblem(e instanceof SyntaxError ? UNREADABLE_HISTORY : errorText(e, "read sync history")));
    };
    refresh();
    // An automatic pass may have started before the last edit. Wait for the
    // requested pass even when another one finishes while it is queued.
    const checked = () => setChecking(false);
    window.addEventListener("ore:sync-checked", checked);
    window.addEventListener(SYNC_UPDATED, refresh);
    return () => {
      reads++;
      window.removeEventListener("ore:sync-checked", checked);
      window.removeEventListener(SYNC_UPDATED, refresh);
    };
  }, []);
  useEffect(() => {
    if (!checking) return;
    const timeout = setTimeout(() => {
      setChecking(false);
      setProblem("Still waiting for a sync result. You can check again.");
    }, 30000);
    return () => clearTimeout(timeout);
  }, [checking]);
  const select = async (blob?: string) => {
    const n = ++request.current;
    setPreview(blob ? { blob } : undefined);
    if (!blob) return;
    try {
      const text = await read(blob);
      if (typeof text !== "string") throw new Error();
      if (n === request.current) setPreview({ blob, text });
    } catch {
      if (n === request.current) setPreview({ blob, error: "Couldn’t open this version. It may have expired, or you may be offline." });
    }
  };
  const copy = async () => {
    if (!preview?.text) return;
    const n = request.current;
    try {
      await navigator.clipboard.writeText(preview.text);
      if (n === request.current) setPreview({ ...preview, copied: true, error: undefined });
    } catch {
      if (n === request.current) setPreview({ ...preview, error: "Select the text above to copy it manually." });
    }
  };
  const last = index?.lastComplete;
  const status = last ? "Last completed sync " + new Date(last).toLocaleString() + "." : "No completed sync recorded yet.";
  return <>
    <Row title="Sync status" text={checking ? "Checking…" : problem || (index ? status : "Reading sync history…")}>
      <Btn className="settings-btn" disabled={checking} onClick={() => { setChecking(true); window.dispatchEvent(new window.Event("ore:sync-request")); }}>Sync now</Btn>
    </Row>
    {!!index?.notes.length && <>
      <Row title="Note history" text="Recent versions seen on this device. Copy text back into a note before the version expires.">
        <Btn className="settings-btn" aria-expanded={expanded} onClick={() => { setExpanded(!expanded); void select(); }}>{expanded ? "Hide" : "Show"}</Btn>
      </Row>
      {expanded && index.notes.map((v) => {
        const open = preview?.blob === v.blob;
        const name = v.path.split("/").at(-2)?.replace(/-[0-9A-Z]{26}$/i, "").replaceAll("-", " ") || "Note";
        return <div key={v.blob}>
          <Row title={name} text={(v.conflict ? "Edited on both devices · " : "") + new Date(v.at).toLocaleString()}>
            <Btn className="settings-btn" aria-expanded={open} onClick={() => void select(open ? undefined : v.blob)}>{open ? "Close" : "Preview"}</Btn>
          </Row>
          {open && <>
            {preview.text !== undefined ? <>
              <textarea className={cn("field note-version", onMac("rounded-md border border-input bg-input/30 p-2 text-sm"))} aria-label="Earlier note" readOnly value={preview.text} />
              <Btn className="settings-btn" disabled={!preview.text} onClick={() => void copy()}>{preview.copied ? "Copied" : "Copy text"}</Btn>
            </> : !preview.error && <p role="status"><Working label="Opening version…" /></p>}
            {preview.error && <p className="err cloud-error" role="alert">{preview.error}</p>}
          </>}
        </div>;
      })}
    </>}
  </>;
}

/** Words typed in When you review and not yet sent, with the saved cue they were typed over: the app closed or the
 *  phone left mid-word, and they were in the field alone (real-use round 9). A cue saved elsewhere since wins. */
const planDraft = kept<{ text: string; was: string }>("ore.plan-draft");

/** "After ___, I review." Enter or clicking away saves, Esc keeps what was there (D211). */
export function PlanField({ plan, onSave }: { plan: string; onSave: (v: string) => Promise<boolean> }) {
  const [left] = useState(() => {
    const d = planDraft.get("plan");
    return d && d.was === plan && d.text !== plan ? d.text : null;
  });
  const [text, show] = useState(left ?? plan);
  /** What the field holds now, for a save that lands later: words typed since it started are his, and stay. */
  const shown = useRef(left ?? plan);
  const setText = (t: string) => {
    shown.current = t;
    show(t);
    if (t !== latest.current) planDraft.set("plan", { text: t, was: latest.current });
    else planDraft.delete("plan");
  };
  // While his words save, or he types, the saved cue moving under them (shown at once, put back on a failure)
  // leaves them be; a save that failed (and said why) keeps them, to try again (D211).
  const kept = useRef<string | null>(left);
  const latest = useRef(plan);
  latest.current = plan;
  useEffect(() => void (kept.current === null && setText(plan)), [plan]);
  const save = (v: string) => {
    kept.current = v;
    void onSave(v).then((ok) => {
      // He has typed since: an earlier save landing never puts older words over them (F1003).
      if (shown.current !== v) return;
      // A failure keeps his words until he types again; the saved plan put back arrives after this.
      if (!ok) return setText(v);
      kept.current = null;
      setText(latest.current);
    });
  };
  /** Enter or Esc already settled it: the blur their focus move causes saves nothing more. */
  const settled = useRef(false);
  // Leaving the field hands focus to the sheet, not the page under it, so the next Esc closes Settings.
  // On the iPhone there is no sheet: the keyboard goes, as Return does in iOS Settings.
  const done = (field: HTMLElement) => {
    const sheet = field.closest<HTMLElement>(".settings-sheet");
    if (sheet) sheet.focus();
    else field.blur();
  };
  return (
    <span className={cn("settings-plan", onMac("gap-2 text-sm text-muted-foreground"))}>
      After
      <input
        className={cn("field", onMac("ui m-0 h-8 rounded-md border border-input bg-input/30 px-3 text-sm text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"))}
        aria-label="After what do you review?"
        placeholder="my morning coffee"
        maxLength={80}
        value={text}
        onChange={(e) => ((kept.current = e.target.value), setText(e.target.value))}
        // Clicking away saves it, as Enter does (D211).
        onFocus={() => (settled.current = false)}
        onBlur={() => {
          if (settled.current) return;
          if (!document.hasFocus()) return;
          const v = text.trim().replace(/[.,;]+$/, "");
          setText(v);
          if (v !== plan) save(v);
          else kept.current = null;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const v = text.trim().replace(/[.,;]+$/, "");
            setText(v);
            if (v !== plan) save(v);
            else kept.current = null;
            settled.current = true;
            done(e.currentTarget);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            kept.current = null;
            setText(plan);
            settled.current = true;
            done(e.currentTarget);
          }
        }}
      />
      , I review.
    </span>
  );
}

const REMINDERS = ["", ...TIMES].map((t) => ({ id: t, label: t ? clock(t) : "Off" }));

/** The saved model always shows, by its name once the list has come back. "" with no name is Codex's default. */
/** The AI that runs: the one ORE_AI forces, else the saved one. `model` is saved for it, so Model lists its models
 *  (F1002: listed for the saved one, a pick wrote Claude's "haiku" as Codex's model). */
const running = (data: Data): Vendor => VENDORS.find((v) => v.id === data.ai_env)?.id ?? data.ai;
function modelOptions(data: Data, list: Model[] | null): Model[] {
  if (list?.some((m) => m.id === data.model)) return list;
  const saved = { id: data.model, label: data.model || (running(data) === "codex" ? "Codex default" : "Sonnet") };
  return [saved, ...(list ?? [])];
}

/** A job's pick as one menu value: "" is the default AI, else `vendor:model`. */
const jobValue = (own: JobAi) => (own ? `${own.ai}:${own.model}` : "");
const jobOf = (value: string): JobAi => {
  const at = value.indexOf(":");
  return at < 0 ? null : { ai: value.slice(0, at) as Vendor, model: value.slice(at + 1) };
};
/** One menu for a job (Raycast's model menu per AI feature): the default, then each provider's models under its name.
 *  The saved pick always shows, also before its provider's list has come back. */
function jobOptions(own: JobAi, lists: Partial<Record<Vendor, Model[]>>): Model[] {
  const all: Model[] = [{ id: "", label: "Default", description: "The provider and model above" }];
  for (const v of VENDORS) {
    const list = lists[v.id] ?? [];
    const mine = own?.ai === v.id && !list.some((m) => m.id === own.model) ? [{ id: own.model, label: own.model || "Codex default" }] : [];
    all.push(...[...mine, ...list].map((m) => ({ ...m, id: `${v.id}:${m.id}`, group: v.label })));
  }
  return all;
}

/** A pop-up menu like macOS's and Calendar's time menu: the current pick ticked and over the button; an
 *  option's description shows on hover. */
function SelectMenu({ label, value, options, disabled, onChange }: { label: string; value: string; options: readonly Model[]; disabled?: boolean; onChange: (v: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** When it opened: the pointer-up of the click that opened it lands on the row moved under the pointer,
   *  and Radix picks a row on a pointer-up it never saw go down, so a quick click would pick the current choice. */
  const opened = useRef(0);
  const open = (o: boolean) => {
    if (!o) return;
    opened.current = performance.now();
    requestAnimationFrame(() => {
      const el = list.current?.querySelector<HTMLElement>('[data-state="checked"]');
      el?.scrollIntoView({ block: "center" });
      el?.focus();
      const trigger = button.current?.getBoundingClientRect();
      const box = list.current?.getBoundingClientRect();
      const row = el?.getBoundingClientRect();
      if (!trigger || !box || !row || !list.current) return;
      // Measured while the list grows in (D280): its scale undone, so the row lands on the button.
      const scale = box.height / list.current.offsetHeight || 1;
      const rowTop = box.top + (row.top - box.top) / scale;
      list.current.style.translate = `0 ${popUpShift({ triggerTop: trigger.top, triggerHeight: trigger.height, listTop: box.top, rowTop, rowHeight: row.height / scale, listHeight: list.current.offsetHeight, viewport: innerHeight })}px`;
    });
  };
  // As the menu leaves, its button takes the keys in that same step. Radix hands them back a timer later, and
  // until then they sat on the page: an Esc pressed in that gap closed Settings with nothing focused for the whole
  // of its closing (F1295). Not when he pressed elsewhere: that has the keys already.
  const content = useCallback((el: HTMLDivElement | null) => {
    // Only once it is shut: in development React also calls this with null as an open menu first draws.
    if (!el && list.current?.dataset.state === "closed" && list.current.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
    list.current = el;
  }, []);
  // Rows that arrive under an open menu (the models, asked when Settings opens) redraw the row he was on: the
  // keys go back to the current choice, where they fell to the page and ↑ ↓ did nothing (F1112).
  useLayoutEffect(() => {
    const menu = list.current;
    if (menu && menu.dataset.state === "open" && !menu.querySelector('[role="menuitemradio"]:focus')) (menu.querySelector<HTMLElement>('[data-state="checked"]') ?? menu.querySelector<HTMLElement>('[role="menuitemradio"]'))?.focus({ preventScroll: true });
  }, [options.map((o) => `${o.id} ${o.description ? 1 : 0}`).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = options.find((o) => o.id === value)?.label ?? value;
  return (
    <UiMenu onOpenChange={open}>
      {/* shadcn's Select trigger, on a menu that keeps the macOS pop-up's place over the button. */}
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button ref={button} variant="outline" size="sm" className="settings-btn settings-select h-8 min-w-36 justify-between gap-2 px-3 font-normal active:transform-none" aria-label={label}>
          <span className="settings-select-label">{current}</span>
          <ChevronsUpDown className="size-4 opacity-50" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        ref={content}
        className="menu-list settings-times max-h-[300px] min-w-36"
        align="end"
        sideOffset={4}
        collisionPadding={8}
        onKeyDown={(e) => e.key === "Escape" && e.stopPropagation()}
      >
          <DropdownMenuRadioGroup value={value} onValueChange={(v) => v !== value && onChange(v)}>
            {options.map((o, i) => {
              const head = o.group && o.group !== options[i - 1]?.group ? <DropdownMenuLabel key={`in ${o.group}`} className="note-menu-head text-xs font-medium text-muted-foreground">{o.group}</DropdownMenuLabel> : null;
              const item = (
                <DropdownMenuRadioItem key={o.id || "default"} value={o.id} className="menu-item check" onPointerUp={(e) => performance.now() - opened.current < 300 && e.preventDefault()}>
                  <span className="menu-label">{o.label}</span>
                </DropdownMenuRadioItem>
              );
              // Always in a Hint, shut while it has no description: a row that gained its Hint as the models landed was a
              // new element under his focus, which could fall to the page before anything put it back (F1236).
              const row = <Hint key={o.id || "default"} text={o.description ?? ""} off={!o.description} side="left">{item}</Hint>;
              return head ? [head, row] : row;
            })}
          </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </UiMenu>
  );
}

/** A choice picked from small previews of itself (D151; Rare UI's theme selector): a radio group of cards, the
 *  picked one ringed, arrows move and pick. */
function Previews<T extends { id: string; label: string }>({ label, value, options, onChange, render }: { label: string; value: string; options: readonly T[]; onChange: (v: string) => void; render: (o: T) => ReactNode }) {
  return (
    <RadioGroup.Root className="previews gap-2" orientation="horizontal" loop aria-label={label} value={value} onValueChange={(v) => v && v !== value && onChange(v)}>
      {/* shadcn's theme picker (forms example): each choice a card, the picked one ringed in the primary colour. */}
      {options.map((o) => (
        <RadioGroup.Item key={o.id} value={o.id} className="preview ui rounded-md border-2 border-muted bg-popover p-1 shadow-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none data-[state=checked]:border-primary">
          {render(o)}
          <span className="preview-label text-xs font-normal text-muted-foreground">{o.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

export function Seg({ label, value, options, disabled, onChange }: { label: string; value: string; options: readonly { id: string; label: string }[]; disabled?: boolean; onChange: (v: string) => void }) {
  // The Mac: shadcn's outline ToggleGroup. The iPhone keeps its own segmented control.
  if (!PHONE) return (
    <UiToggleGroup className="seg h-8 gap-0 rounded-md bg-transparent p-0" variant="outline" size="sm" type="single" value={value} disabled={disabled} onValueChange={(v) => v && v !== value && onChange(v)} aria-label={label}>
      {options.map((o) => (
        <ToggleGroupItem key={o.id} value={o.id} className="seg-item h-8 min-w-9 px-3 text-sm font-normal text-muted-foreground shadow-none data-[state=on]:bg-accent data-[state=on]:text-foreground data-[state=on]:shadow-none">
          {o.label}
        </ToggleGroupItem>
      ))}
    </UiToggleGroup>
  );
  return (
    <ToggleGroup.Root className="seg" type="single" value={value} disabled={disabled} onValueChange={(v) => v && v !== value && onChange(v)} aria-label={label}>
      {options.map((o) => (
        <ToggleGroup.Item key={o.id} value={o.id} className="seg-item">
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
