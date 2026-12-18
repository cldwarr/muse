import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { useStickyCover } from "../../core/appearance";
import { isScene, renderThumb, type BackgroundLook } from "../../core/background";
import type { BackgroundMode, SceneStyle } from "../../core/style";
import { useResolvedTheme } from "../../core/theme";

/** Line icons, one per kind of background. */
const icon = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

const KINDS: Record<BackgroundMode, [string, ReactNode]> = {
  gradient: ["Цвета обложки", icon(<><circle cx="9" cy="10" r="5" /><circle cx="15" cy="10" r="5" /><circle cx="12" cy="15" r="5" /></>)],
  animated: ["Живая обложка", icon(<><rect x="5" y="5" width="14" height="14" rx="3" /><path d="M2.5 9.5a9.5 9.5 0 0 1 4-5M21.5 14.5a9.5 9.5 0 0 1-4 5" /></>)],
  static: ["Статичная", icon(<><rect x="4" y="5" width="16" height="14" rx="3" /><path d="m4 16 5-5 4 4 2-2 5 5" /><circle cx="15.5" cy="9.5" r="1.3" /></>)],
  silk: ["Шёлк", icon(<><path d="M3 8c4-4 7 4 11 0s5-2 7-1" /><path d="M3 13c4-4 7 4 11 0s5-2 7-1" /><path d="M3 18c4-4 7 4 11 0s5-2 7-1" /></>)],
  aurora: ["Сияние", icon(<><path d="M4 19c1-6 0-10 2-14M9 19c1-6 0-9 2-12M14 19c1-5 0-8 2-11M19 19c.5-4 0-6 1.5-8" /><path d="M18 3.5v2M17 4.5h2" /></>)],
  lava: ["Лава", icon(<><path d="M9 3h6l2 14a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3z" /><circle cx="12" cy="8" r="1.6" /><circle cx="11" cy="14" r="2.2" /></>)],
  bokeh: ["Боке", icon(<><circle cx="8" cy="9" r="4" /><circle cx="16.5" cy="7" r="2.5" /><circle cx="15" cy="16" r="4.5" /><circle cx="6" cy="17.5" r="1.5" /></>)],
  solid: ["Цвет", icon(<rect x="5" y="5" width="14" height="14" rx="4" fill="currentColor" fillOpacity="0.35" />)],
  theme: ["Из темы", icon(<path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z" />)],
};

const ORDER: BackgroundMode[] = ["gradient", "animated", "static", "silk", "aurora", "lava", "bokeh", "solid"];

/** Pixels of one card's picture: a wider piece than the card shows, so each look is recognisable. */
const THUMB = { width: 240, height: 500 };

/** Which shader draws a kind of background. */
function lookOf(mode: BackgroundMode, shader: string | null): BackgroundLook | null {
  if (mode === "solid") return null;
  if (isScene(mode)) return mode;
  if (mode === "theme") return shader ? "custom" : "gradient";
  return mode === "gradient" ? "gradient" : "cover";
}

/**
 * Real pictures of every background with the cover playing now, drawn one by
 * one a moment after the cover, theme or colours change.
 */
function useThumbs(modes: BackgroundMode[], scene: SceneStyle, shader: string | null): Partial<Record<BackgroundMode, string>> {
  const cover = useStickyCover();
  const light = useResolvedTheme() === "light";
  const [thumbs, setThumbs] = useState<Partial<Record<BackgroundMode, string>>>({});
  const key = modes.join();
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      for (const mode of modes) {
        const look = lookOf(mode, shader);
        if (!look) continue;
        const url = await renderThumb(look, cover, {
          ...THUMB,
          light,
          brightness: scene.bgBrightness,
          saturation: scene.bgSaturation,
          fragment: look === "custom" ? shader ?? undefined : undefined,
          // The two cover looks are the same shader: show them at different moments.
          time: mode === "static" ? 8 : 40,
        });
        if (!alive) return;
        if (url) setThumbs((prev) => ({ ...prev, [mode]: url }));
      }
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, cover, light, scene.bgBrightness, scene.bgSaturation, shader]);
  return thumbs;
}

/**
 * The kinds of background as tall cards side by side, each showing the real
 * picture, their tops cut by one shared horizon, like planets in a row.
 */
export function BackgroundPicker({
  scene,
  shader,
  withTheme,
  disabled,
  onChange,
}: {
  scene: SceneStyle;
  shader: string | null;
  withTheme: boolean;
  disabled?: boolean;
  onChange: (v: BackgroundMode) => void;
}) {
  const modes = withTheme ? [...ORDER, "theme" as const] : ORDER;
  const thumbs = useThumbs(modes, scene, shader);
  const row = useRef<HTMLDivElement>(null);

  // The horizon: one ellipse over the whole row, so each card gets its own
  // piece of the curve.
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const place = () => {
      const w = el.clientWidth;
      el.style.setProperty("--rx", `${Math.round(w * 0.8)}px`);
      el.style.setProperty("--ry", `${Math.round(w * 0.45)}px`);
      for (const card of el.querySelectorAll<HTMLElement>(".bgp-card")) card.style.setProperty("--cx", `${Math.round(w / 2 - card.offsetLeft)}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [modes.length]);

  return (
    <div className={`bgp-block ${disabled ? "is-disabled" : ""}`}>
      <div className="st-row-label">
        <span>Тип фона</span>
      </div>
      <div className="bgp" ref={row} role="radiogroup" aria-label="Тип фона">
        {modes.map((mode, i) => {
          const [label, glyph] = KINDS[mode];
          const on = mode === scene.background;
          const url = thumbs[mode];
          const picture: CSSProperties =
            mode === "solid" ? { background: scene.bgColor } : url ? { backgroundImage: `url(${url})` } : {};
          return (
            <button
              key={mode}
              role="radio"
              aria-checked={on}
              aria-label={label}
              title={label}
              className={`bgp-card ${on ? "is-on" : ""} ${url || mode === "solid" ? "has-picture" : ""}`}
              disabled={disabled}
              onClick={() => onChange(mode)}
            >
              <span className="bgp-num">{String(i + 1).padStart(2, "0")}</span>
              <span className="bgp-glow">
                <span className="bgp-img" style={picture}>
                  <span className="bgp-icon">{glyph}</span>
                  <span className="bgp-name">{label}</span>
                  <span className="bgp-badge" aria-hidden>
                    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
