// Settings on the iPhone: what the daily session needs on the phone, as iOS's own Settings lays it out (grouped
// rows, a switch, the system's time wheel). The Mac's other settings (AI, shortcuts, the menu bar) have no
// phone twin; reading looks are set in the reader's Aa. Every change saves at once, with Undo.
import { useEffect, useRef, useState } from "react";
import { PHONE_SETTINGS, searchSettings, settingId, type SettingItem } from "../settings-search";
import { Search, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CloudAccount, goalOptions, Group, newOptions, PlanField, REMINDER_TEXT, Row, Seg, VOICE_TEXT } from "../Settings";
import { setSounds, setVoice, useSounds, useVoice } from "../sfx";
import { change, valueChange } from "../change";
import { ore, opt } from "../ore";
import { errorText, type Notify } from "../util";
import { allowReminders, planReminders } from "./reminder";

type Review = { goal_minutes: number; weekdays_only: boolean; new_per_day: number; plan: string; reminder: string };
type Key = keyof Review;
const FLAG: Record<Key, string> = { goal_minutes: "minutes", weekdays_only: "weekdays-only", new_per_day: "new-per-day", plan: "plan", reminder: "reminder" };
const NAME: Record<Key, string> = { goal_minutes: "Minutes a day", weekdays_only: "Weekdays only", new_per_day: "New exercises a day", plan: "When you review", reminder: "the reminder" };
/** A reminder turned on starts here; the wheel changes it. */
const FIRST_TIME = "09:00";

/** shadcn's Switch at iOS's size (51 × 31 pt, a 27 pt knob), its 44 pt target the row's height round it. */
const IOS_SWITCH = "relative data-[size=default]:h-[31px] data-[size=default]:w-[51px] after:absolute after:inset-x-0 after:-inset-y-[7px] [&_[data-slot=switch-thumb]]:!size-[27px] [&_[data-slot=switch-thumb]]:!translate-x-0.5 [&_[data-slot=switch-thumb][data-state=checked]]:!translate-x-[21px]";

/** A switch as iOS's: a tap flips it, and so does sliding the knob, which follows the finger past the track's
 *  ends (Radix's switch only takes a click, so a slide that ended off the track did nothing). */
function PhoneSwitch({ id, checked, onCheckedChange }: { id: string; checked: boolean; onCheckedChange: (v: boolean) => void }) {
  // `on`: where the knob is while the finger is down; saved once, on the lift.
  const drag = useRef<{ x: number; moved: boolean; on?: boolean } | null>(null);
  const [knob, setKnob] = useState<boolean | null>(null);
  return (
    <Switch
      id={id}
      className={cn("switch", IOS_SWITCH)}
      checked={knob ?? checked}
      onCheckedChange={onCheckedChange}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, moved: false };
        // Its lift comes back here when the finger ends off the track (a made-up pointer has nothing to capture).
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (Math.abs(dx) < 8) return;
        d.moved = true;
        // The knob goes where the finger goes, at once, as iOS's does.
        setKnob((d.on = dx > 0));
      }}
      onPointerUp={() => {
        const on = drag.current?.on;
        if (on !== undefined && on !== checked) onCheckedChange(on);
        setKnob(null);
        setTimeout(() => (drag.current = null), 400);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setKnob(null);
      }}
      // A slide already set it: the click its lift sends doesn't flip it back.
      onClick={(e) => drag.current?.moved && e.preventDefault()}
    />
  );
}

/** `reload`: the Mac's changes came in, read again; `onPulled`: Check now brought some. */
export function PhoneSettings({ reload, onPulled, notify, switching }: { switching: boolean; reload: number; onPulled: () => void; notify: Notify }) {
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sounds = useSounds(), voice = useVoice();
  useEffect(() => {
    ore<{ review: Review }>("settings").then((d) => setReview(d.review), (e) => setError(errorText(e)));
  }, [reload]);
  const now = useRef(review);
  now.current = review;

  /** At once, put back if the write fails; on the history so Undo takes it back. */
  const set = <K extends Key>(key: K, value: Review[K]): Promise<boolean> => {
    const r = now.current;
    if (!r) return Promise.resolve(false);
    const was = r[key];
    return change(notify, valueChange({
      message: `Changed “${NAME[key]}”`,
      kind: "quiet",
      key: "goal",
      field: `goal ${key}`, before: was, after: value,
      show: (v) => {
        const x = now.current;
        if (x) setReview((now.current = { ...x, [key]: v }));
      },
      write: (v) => ore("goal", opt(FLAG[key], key === "reminder" ? String(v) || "off" : String(v))).then(() => void planReminders()),
    }));
  };
  /** On asks iOS first, from his tap; refused, the switch stays off and says where to allow it. */
  const remind = async (on: boolean) => {
    if (on && !(await allowReminders().catch(() => false))) return notify("Notifications are off for Ore. Turn them on in Settings › Notifications › Ore.", "error");
    void set("reminder", on ? FIRST_TIME : "");
  };

  // A search atop the page, as iOS Settings has: what it finds takes the page's place; a tap goes back to the
  // page at that row, which glows twice (the Mac's, settings-search.ts).
  const [query, setQuery] = useState("");
  const found = searchSettings(query, PHONE_SETTINGS);
  const page = useRef<HTMLDivElement>(null);
  const go = (item: SettingItem) => {
    setQuery("");
    (document.activeElement as HTMLElement | null)?.blur();
    const started = performance.now();
    const find = () => {
      const row = page.current?.querySelector<HTMLElement>(`[data-setting="${settingId(item.title)}"]`) ?? page.current?.querySelector<HTMLElement>(`[data-setting="${settingId(item.group ?? "")}"]`);
      // A row shown from the saved settings waits for their read.
      if (!row) return void (performance.now() - started < 15000 && requestAnimationFrame(find));
      row.scrollIntoView({ block: "center" });
      row.classList.remove("settings-found");
      void row.offsetWidth;
      row.classList.add("settings-found");
      row.addEventListener("animationend", () => row.classList.remove("settings-found"), { once: true });
    };
    requestAnimationFrame(find);
  };
  const searching = !!query.trim();

  return (
    <div className="phone-page phone-settings" ref={page}>
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      <label className="phone-settings-search relative bg-transparent p-0">
        <Search className="pointer-events-none absolute left-3 size-4 text-muted-foreground" aria-hidden="true" />
        <Input className="h-11 rounded-lg pl-9 pr-11 text-base" type="search" disabled={switching} value={query} placeholder="Search" aria-label="Search settings" spellCheck={false} autoCorrect="off" autoCapitalize="off" enterKeyHint="search" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && found[0] && go(found[0])} />
        {query && (
          <Button variant="ghost" size="icon" className="absolute right-0 size-11 rounded-lg text-muted-foreground" aria-label="Clear search" onClick={() => setQuery("")}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        )}
      </label>
      {searching && (found.length ? (
        <div className="settings-card phone-settings-found rounded-xl border border-border bg-card" role="list" aria-label="Settings found">
          {found.map((r) => (
            <button key={r.title} role="listitem" className="phone-settings-result border-border text-base text-card-foreground active:bg-accent [&+&]:border-t" onClick={() => go(r)}>
              <span>{r.title}</span>
              {r.group && <small className="text-sm text-muted-foreground">{r.group}</small>}
            </button>
          ))}
        </div>
      ) : (
        <p className="settings-none text-sm text-muted-foreground" role="status">No settings found</p>
      ))}
      <div hidden={searching} inert={switching}>
      {error && <p className="phone-error text-sm text-destructive">{error}</p>}
      {review && (
        <>
          <Group title="Daily goal">
            <Row title="Minutes a day" text="Review time that fills the ring on Today.">
              <Seg label="Minutes a day" value={String(review.goal_minutes)} options={goalOptions(review.goal_minutes).map((m) => ({ id: String(m), label: String(m) }))} onChange={(v) => void set("goal_minutes", Number(v))} />
            </Row>
            <Row title="Weekdays only" text="Weekends never count against your week." htmlFor="weekdays">
              <PhoneSwitch id="weekdays" checked={review.weekdays_only} onCheckedChange={(v) => void set("weekdays_only", v)} />
            </Row>
            <Row title="New exercises a day" text="Exercises seen for the first time each day. Reviews are never capped.">
              <Seg label="New exercises a day" value={String(review.new_per_day)} options={newOptions(review.new_per_day).map((m) => ({ id: String(m), label: String(m) }))} onChange={(v) => void set("new_per_day", Number(v))} />
            </Row>
          </Group>
          <Group title="Daily plan">
            <Row title="When you review" text="Tie review to something you already do every day.">
              <PlanField plan={review.plan} onSave={(v) => set("plan", v)} />
            </Row>
            <Row title="Reminder" text={REMINDER_TEXT} htmlFor="reminder">
              <PhoneSwitch id="reminder" checked={!!review.reminder} onCheckedChange={(v) => void remind(v)} />
            </Row>
            {review.reminder && <ReminderTime value={review.reminder} onSave={(t) => void set("reminder", t)} />}
          </Group>
        </>
      )}
      <Group title="Sound">
        <Row title="Sound effects" text="A short sound when you show an answer, rate it, reach your goal and finish." htmlFor="sounds">
          <PhoneSwitch id="sounds" checked={sounds} onCheckedChange={setSounds} />
        </Row>
        <Row title="Mole’s voice" text={VOICE_TEXT} htmlFor="voice">
          <PhoneSwitch id="voice" checked={voice} onCheckedChange={setVoice} />
        </Row>
      </Group>
      {/* Changes say nothing on the iPhone (D398), so the way to take one back is written here. */}
      <Group title="Undo">
        <Row title="Take a change back" text="Shake the iPhone, or swipe left with three fingers. Swipe right to do it again." />
      </Group>
      </div>
      <div hidden={searching}><CloudAccount /></div>
    </div>
  );
}

/** The time, on iOS's own wheel; saved when the wheel is put away, as Clock's alarms are. */
function ReminderTime({ value, onSave }: { value: string; onSave: (t: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const save = () => /^\d\d:\d\d$/.test(draft) && draft !== value && onSave(draft);
  return (
    <Row title="Time" text="Also the Mac’s reminder: one time for both." htmlFor="reminder-time">
      <Input id="reminder-time" className="field phone-time h-11 w-auto text-base" type="time" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
    </Row>
  );
}

