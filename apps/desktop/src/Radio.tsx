import * as Popover from "@radix-ui/react-popover";
import { useEffect, useRef, useState } from "react";
import { channelName, level, toggle, useAmbience } from "./ambience";
import { CHANNEL_ICON, CHANNELS, clock, type ChannelId } from "./channels";
import { Hint } from "./Hint";
import { Volume } from "./icons";
import { LampRing } from "./Lamp";

/* The ambience radio (D254): a round button at the bottom left, the mole's twin at the bottom right (D160). Off until
   he picks a channel. While one plays, its icon is lit in the button inside a ring that breathes with the sound;
   hovering says the channel and how long it has played. A click opens five pads, one per channel, under that same line.
   Desktop only. */

function Clock({ since }: { since: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="radio-clock">{clock(performance.now() / 1000 - since)}</span>;
}

/** What plays and for how long, or which channel has no sound file. */
function Now() {
  const { playing, since, loading, missing } = useAmbience();
  const none = !playing && !loading ? missing.at(-1) : undefined;
  return (
    <div className="radio-now">
      <span role="status">{playing ?? loading ? channelName((playing ?? loading)!) : none ? `${channelName(none)} has no sound file` : "Ambience"}</span>
      {playing && <Clock since={since} />}
    </div>
  );
}

const Icon = ({ id, size }: { id: ChannelId; size: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={CHANNEL_ICON[id]} fillRule="evenodd" /></svg>;

function Pads() {
  const { playing, loading, missing } = useAmbience();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (i: number) => refs.current[(i + CHANNELS.length) % CHANNELS.length]?.focus();
  return (
    <div className="radio-pads" role="group" aria-label="Channels">
      {CHANNELS.map((ch, i) => (
        <Hint key={ch.id} text={<>{missing.includes(ch.id) ? `${ch.name}: no sound file` : ch.name}<kbd>{i + 1}</kbd></>} side="bottom">
          <button
            ref={(el) => void (refs.current[i] = el)}
            className={`radio-pad${playing === ch.id ? " on" : ""}${loading === ch.id ? " loading" : ""}${missing.includes(ch.id) ? " missing" : ""}`}
            aria-label={ch.name}
            aria-pressed={playing === ch.id}
            onClick={() => void toggle(ch.id)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") { e.preventDefault(); move(i + 1); }
              else if (e.key === "ArrowLeft") { e.preventDefault(); move(i - 1); }
            }}
          >
            <Icon id={ch.id} size={24} />
          </button>
        </Hint>
      ))}
    </div>
  );
}

export function Radio({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { playing, since, loading } = useAmbience();
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Hint text={playing ? <>{channelName(playing)} <Clock since={since} /></> : "Ambience"} keys="ambience" side="top">
        <Popover.Trigger asChild>
          <button
            className={`radio-orb${playing ? " playing" : ""}`}
            aria-label={playing ? `Ambience: ${channelName(playing)} playing` : "Ambience"}
          >
            {playing ?? loading ? <Icon id={(playing ?? loading)!} size={24} /> : <Volume />}
            {playing && <LampRing level={level} />}
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content
          className="popover radio"
          side="top"
          align="start"
          sideOffset={10}
          collisionPadding={12}
          aria-label="Ambience"
          data-own-keys
          onOpenAutoFocus={(e) => {
            // Focus the channel playing, else the first, so arrows and Space work at once.
            e.preventDefault();
            const pads = (e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>(".radio-pad");
            (pads[Math.max(0, CHANNELS.findIndex((c) => c.id === playing))] ?? pads[0])?.focus();
          }}
          onKeyDown={(e) => {
            const n = Number(e.key);
            if (n >= 1 && n <= CHANNELS.length && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); void toggle(CHANNELS[n - 1]!.id); }
          }}
        >
          <Now />
          <Pads />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
