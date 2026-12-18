import { useEffect, useRef, type CSSProperties, type Ref } from "react";

import { useCoverAccent } from "../core/appearance";
import { useSaving } from "../core/power";
import { resolveWidget } from "../core/style";
import { clock, useStore } from "../core/store";
import { onFrame } from "../core/ticker";
import { Glass } from "./Glass/Glass";
import { NoteIcon } from "./Icons";
import { LevelBars } from "./LevelBars";
import { LiveCover } from "./LiveCover";

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

interface Props {
  /** Side of the artwork, px; the rest of the card follows it. */
  size?: number;
  /** The song's time and a progress line (off where a player bar already shows them). */
  progress?: boolean;
  /** A short line under the artist ("Инструментал", say). */
  note?: string | null;
  className?: string;
  /** The artwork's box, for the wallpaper's flight between the corner and the card. */
  coverRef?: Ref<HTMLDivElement>;
}

/**
 * The song on a card: the artwork with a record sliding out from behind it,
 * spinning while the music plays (its label is the artwork too), and a glass
 * panel tinted with the cover's colour: title, artist, level bars, time.
 * The record stops with the music and with saving mode; per-frame values
 * (the time) go straight to the DOM.
 */
export function NowPlayingCard({ size = 200, progress = true, note, className = "", coverRef }: Props) {
  const media = useStore((s) => s.media);
  const cover = useStore((s) => s.cover);
  // The bars listen to the music only if the widget's own bars are allowed to.
  const levels = useStore((s) => resolveWidget(s.settings).levels);
  const accent = useCoverAccent();
  const still = useSaving() !== null;
  const playing = media?.playing ?? false;
  if (!media?.title) return null;

  const style = { "--np-size": `${size}px` } as CSSProperties;
  return (
    <div className={`np ${playing ? "is-playing" : ""} ${still ? "is-still" : ""} ${className}`} style={style}>
      <div className="np-art">
        <div className="np-disc" aria-hidden>
          <div className="np-disc-spin">
            {cover && <img className="np-label" src={cover} alt="" draggable={false} />}
            <span className="np-hole" />
          </div>
          <span className="np-disc-shine" />
        </div>
        <div ref={coverRef} className={`np-cover ${cover ? "has-cover" : ""}`}>
          {cover ? <LiveCover src={cover} /> : <NoteIcon size={Math.round(size * 0.3)} />}
        </div>
      </div>
      <Glass variant="panel" radius={Math.round(size * 0.12)} tint={accent ?? undefined} tintAlpha={0.14} refraction={22} className="np-panel">
        <div className="np-body">
          <div className="np-head">
            <LevelBars playing={playing} live={levels} />
            <span>{playing ? "Сейчас играет" : "На паузе"}</span>
            {media.appName && <span className="np-app">{media.appName}</span>}
          </div>
          <div className="np-title" title={media.title}>
            {media.title}
          </div>
          {media.artist && <div className="np-artist">{media.artist}</div>}
          {note && <div className="np-note">{note}</div>}
          {progress && <Progress />}
        </div>
      </Glass>
    </div>
  );
}

function Progress() {
  const fill = useRef<HTMLDivElement>(null);
  const elapsed = useRef<HTMLSpanElement>(null);
  const total = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let lastSec = -1;
    let lastF = -1;
    return onFrame(() => {
      const d = clock.durationMs;
      const pos = clock.position();
      const f = d > 0 ? Math.min(1, pos / d) : 0;
      if (fill.current && Math.abs(f - lastF) > 0.0005) {
        lastF = f;
        fill.current.style.transform = `scaleX(${f.toFixed(4)})`;
      }
      const sec = Math.floor(pos / 1000);
      if (sec !== lastSec && elapsed.current && total.current) {
        lastSec = sec;
        elapsed.current.textContent = fmt(pos);
        total.current.textContent = d > 0 ? fmt(d) : "";
      }
    });
  }, []);

  return (
    <div className="np-progress">
      <span ref={elapsed} className="np-time">
        0:00
      </span>
      <div className="np-rail">
        <div ref={fill} className="np-fill" />
      </div>
      <span ref={total} className="np-time" />
    </div>
  );
}
