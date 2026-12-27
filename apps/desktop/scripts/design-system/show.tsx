import { useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { CHANNEL_ICON, CHANNELS } from "../../src/channels";
import { Gem } from "../../src/Gem";
import * as Icons from "../../src/icons";
import { LampRing } from "../../src/Lamp";
import { Mole, type Mood } from "../../src/Mole";
import { AskIcon, KeepIcon, KeyPointIcon, TryIcon } from "../../src/icons";
import { DotBar, DotNumber, DotRing } from "../../src/Ring";

/* The design system page's live previews (docs/design/brand.md): each one mounts the app's own component with the
   app's own stylesheet, so the page can't drift from what is built. `build.ts` bundles this as `window.Ore`. */

const Cell = ({ label, children }: { label: string; children: ReactNode }) => (
  <figure className="ds-cell">
    <div className="ds-art">{children}</div>
    <figcaption>{label}</figcaption>
  </figure>
);

const Gems = () => (
  <div className="ds-row" data-color="blue">
    <Cell label="Rough"><Gem kind="rough" size={36} /></Cell>
    <Cell label="One answer from cut"><Gem kind="ready" size={36} /></Cell>
    <Cell label="Cut"><Gem kind="cut" size={36} /></Cell>
    <Cell label="Won back"><Gem kind="cut" size={36} seam /></Cell>
    <Cell label="Polished"><Gem kind="cut" size={36} polished /></Cell>
    <Cell label="To win back"><Gem kind="dull" size={36} /></Cell>
    <Cell label="Empty"><Gem kind="empty" size={36} /></Cell>
  </div>
);

const Progress = () => (
  <div className="ds-row">
    {[0, 0.3, 0.7, 1].map((s) => (
      <Cell key={s} label={`${Math.round(s * 100)}%`}><span className="ring"><DotRing size={64} share={s} /></span></Cell>
    ))}
    <Cell label="Bar"><DotBar share={0.4} n={10} className="ds-bar" /></Cell>
    <Cell label="Hero number"><span className="ds-hero">18</span></Cell>
    <Cell label="Result number"><span className="ds-ink"><DotNumber value={25} height={28} /></span></Cell>
  </div>
);

const ICON_LIST = Object.entries(Icons).filter(([name, v]) => typeof v === "function" && /^[A-Z]/.test(name)) as [string, Icons.Icon][];
const IconGrid = () => (
  <div className="ds-stack">
    <div className="ds-row ds-tight">
      <span style={{ color: "var(--keep-solid)" }}><KeepIcon size={16} /></span>
      <span style={{ color: "var(--card-solid)" }}><KeyPointIcon size={16} /></span>
      <span style={{ color: "var(--question-solid)" }}><AskIcon size={16} /></span>
      <span style={{ color: "var(--apply-solid)" }}><TryIcon size={16} /></span>
    </div>
    <div className="ds-icons">{ICON_LIST.map(([name, I]) => <span key={name} title={name}><I size={16} /></span>)}</div>
  </div>
);

const MOODS: Exclude<Mood, "idle">[] = ["happy", "curious", "proud", "laugh", "wave", "wink", "sleepy", "surprised"];
function MoleShow() {
  const [mood, setMood] = useState<Mood>("peek");
  const [cue, setCue] = useState(0);
  return (
    <div className="ds-row">
      <Mole size={96} mood={mood} cue={cue} bare />
      <div className="ds-row ds-tight">
        {MOODS.map((m) => <button key={m} className="settings-btn" onClick={() => (setMood(m), setCue((c) => c + 1))}>{m[0]!.toUpperCase() + m.slice(1)}</button>)}
      </div>
    </div>
  );
}

const Lamp = () => (
  <div className="ds-row">
    <Cell label="Off">
      <span className="radio-orb ds-orb"><Icons.Volume /></span>
    </Cell>
    {CHANNELS.map((ch) => (
      <Cell key={ch.id} label={ch.name}>
        <span className="radio-orb playing ds-orb"><svg viewBox="0 0 24 24" width="24" height="24"><path d={CHANNEL_ICON[ch.id]} fillRule="evenodd" /></svg><LampRing level={beat} /></span>
      </Cell>
    ))}
    <Cell label="Reading aloud">
      <span className="listen-bar"><button className="ctl lamp"><LampRing level={beat} /><Icons.Pause size={15} /></button></span>
    </Cell>
    <Cell label="Tutor writing"><span className="tutor-bubble ds-orb"><Mole mood="thinking" signal={beat} /></span></Cell>
  </div>
);
/** A stand-in for words being spoken or written: a beat about three times a second, fading between. */
const beat = () => 0.35 + 0.65 * Math.max(0, 1 - ((performance.now() % 340) / 340) * 1.4);

function Controls() {
  const [on, setOn] = useState(1);
  const types = [["Key point", KeyPointIcon, "var(--card-solid)"], ["Question", AskIcon, "var(--question-solid)"], ["Try it", TryIcon, "var(--apply-solid)"]] as const;
  return (
    <div className="ds-row">
      <Cell label="The one main action"><button className="pill-btn">Start review <kbd>↵</kbd></button></Cell>
      <Cell label="Any other button"><button className="settings-btn">Start</button></Cell>
      <Cell label="A choice of a few">
        <div className="intents">
          {types.map(([name, I, c], i) => (
            <button key={name} className={`intent${on === i ? " on" : ""}`} onClick={() => setOn(i)}><span style={{ color: c, display: "inline-flex", marginRight: 6, verticalAlign: "middle" }}><I size={16} /></span>{name}</button>
          ))}
        </div>
      </Cell>
      <Cell label="An answer">
        <div className="review-rate ds-rate">{["Again", "Hard", "Good", "Easy"].map((r, i) => <button key={r} className={`rate-${i + 1}${i === 2 ? " suggested" : ""}`}>{r}</button>)}</div>
      </Cell>
    </div>
  );
}

const SHOWS = { gems: Gems, progress: Progress, icons: IconGrid, mole: MoleShow, lamp: Lamp, controls: Controls };

(window as unknown as { Ore: unknown }).Ore = {
  show(name: keyof typeof SHOWS, el: HTMLElement) {
    const Show = SHOWS[name];
    createRoot(el).render(<Show />);
  },
};
