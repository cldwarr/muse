import type { Align, BackgroundMode, FillMode, FontChoice, LyricStyle, Motion, SceneStyle } from "../../core/style";
import { useThemeShader, useThemeShaderError } from "../../core/themes";
import { ColorField, Row, Section, Segmented, Slider, Toggle } from "./controls";
import { isScene } from "../../core/background";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const times = (v: number) => `${v.toFixed(2)}×`;

interface LyricEditorProps {
  value: LyricStyle;
  onChange: (patch: Partial<LyricStyle>) => void;
  /** Size 0 = fit to the window; the widget always has an explicit size. */
  allowAutoSize?: boolean;
  /** When the surface follows the main window, only its own layout stays editable. */
  linked?: boolean;
  /** The wallpaper sets alignment together with the column position. */
  hideAlign?: boolean;
  /**
   * "look": font, colours, effects and motion (shared when surfaces are
   * linked); "size": text size and where the active line sits (each surface
   * keeps its own). Both when omitted.
   */
  part?: "look" | "size";
  /** Note under the section title. */
  hint?: string;
}

export function LyricStyleEditor({ value: l, onChange, allowAutoSize, linked, hideAlign, part, hint }: LyricEditorProps) {
  const auto = l.fontSize === 0;
  const look = part !== "size";
  const size = part !== "look";
  const sizeRows = (
    <>
      {allowAutoSize && <Toggle label="Размер по окну" hint="Текст подстраивается под размер окна" value={auto} onChange={(v) => onChange({ fontSize: v ? 0 : 48 })} />}
      {!auto && <Slider label="Размер текста" value={l.fontSize} min={12} max={110} format={(v) => `${v} px`} onChange={(fontSize) => onChange({ fontSize })} />}
    </>
  );
  const anchorRow = (
    <Slider label="Положение активной строки" hint="Сверху вниз" value={l.anchor} min={0.12} max={0.7} step={0.01} format={pct} onChange={(anchor) => onChange({ anchor })} />
  );
  if (!look) {
    return (
      <Section title="Размер текста" hint={hint}>
        {sizeRows}
        {anchorRow}
      </Section>
    );
  }
  return (
    <>
      <Section title="Текст" hint={hint ?? (linked ? "Шрифт, цвета, анимация и выравнивание берутся из главного окна" : undefined)}>
        <Row label="Шрифт" disabled={linked}>
          <Segmented<FontChoice>
            value={l.font}
            disabled={linked}
            onChange={(font) => onChange({ font })}
            options={[
              ["inter", "Inter"],
              ["segoe", "Segoe"],
              ["rounded", "Округлый"],
              ["serif", "С засечками"],
              ["mono", "Моно"],
            ]}
          />
        </Row>
        {size && sizeRows}
        <Slider label="Жирность" value={l.fontWeight} min={350} max={900} step={10} disabled={linked} onChange={(fontWeight) => onChange({ fontWeight })} />
        {!hideAlign && (
          <Row label="Выравнивание" hint={linked ? "Как в главном окне" : undefined} disabled={linked}>
            <Segmented<Align>
              value={l.align}
              disabled={linked}
              onChange={(align) => onChange({ align })}
              options={[
                ["left", "Слева"],
                ["center", "По центру"],
                ["right", "Справа"],
              ]}
            />
          </Row>
        )}
        <Slider label="Межстрочный интервал" value={l.lineSpacing} min={0.3} max={2.4} step={0.05} format={times} disabled={linked} onChange={(lineSpacing) => onChange({ lineSpacing })} />
        {size && anchorRow}
      </Section>

      <Section title="Цвет и эффекты">
        <Row label="Цвет выделения" hint="Цвет пропетых слов и свечения" disabled={linked}>
          <ColorField value={l.accent} disabled={linked} onChange={(accent) => onChange({ accent })} />
        </Row>
        <Slider label="Яркость неактивных строк" value={l.unsung} min={0.06} max={0.85} step={0.01} format={pct} disabled={linked} onChange={(unsung) => onChange({ unsung })} />
        <Slider label="Размытие соседних строк" value={l.blur} min={0} max={2.5} step={0.05} format={times} disabled={linked} onChange={(blur) => onChange({ blur })} />
        <Slider label="Свечение" value={l.glow} min={0} max={2.5} step={0.05} format={times} disabled={linked} onChange={(glow) => onChange({ glow })} />
      </Section>

      <Section title="Анимация">
        <Row label="Заливка слов" disabled={linked}>
          <Segmented<FillMode>
            value={l.fill}
            disabled={linked}
            onChange={(fill) => onChange({ fill })}
            options={[
              ["smooth", "Плавно"],
              ["word", "По словам"],
              ["line", "Строкой"],
            ]}
          />
        </Row>
        <Row label="Прокрутка" disabled={linked}>
          <Segmented<Motion>
            value={l.motion}
            disabled={linked}
            onChange={(motion) => onChange({ motion })}
            options={[
              ["soft", "Мягко"],
              ["normal", "Обычно"],
              ["snappy", "Быстро"],
            ]}
          />
        </Row>
        <Slider label="Волна" hint="Задержка между строками при прокрутке" value={l.wave} min={0} max={110} format={(v) => `${v} мс`} disabled={linked} onChange={(wave) => onChange({ wave })} />
        <Toggle label="Акценты на долгих нотах" hint="Слово подсвечивается и приподнимается по буквам" value={l.emphasis} disabled={linked} onChange={(emphasis) => onChange({ emphasis })} />
        <Toggle label="Уменьшать неактивные строки" value={l.scaleInactive} disabled={linked} onChange={(scaleInactive) => onChange({ scaleInactive })} />
      </Section>
    </>
  );
}

export function SceneEditor({
  value: s,
  onChange,
  linked,
  hint,
}: {
  value: SceneStyle;
  onChange: (p: Partial<SceneStyle>) => void;
  linked?: boolean;
  hint?: string;
}) {
  const solid = s.background === "solid";
  const shader = useThemeShader();
  const shaderError = useThemeShaderError();
  const fromTheme = s.background === "theme";
  const moving = s.background === "animated" || s.background === "gradient" || fromTheme || isScene(s.background);
  const beatHint = BEAT_HINTS[s.background];
  const themeHint = !fromTheme
    ? undefined
    : !shader
      ? "У активной темы нет своего фона — показываются цвета обложки"
      : shaderError
        ? `Фон темы не запустился, вместо него цвета обложки. ${shaderError.split("\n")[0]}`
        : "Фон рисует шейдер активной темы";
  return (
    <Section title="Фон" hint={fromTheme && shader && shaderError ? themeHint : (hint ?? (linked ? "Фон берётся из главного окна" : themeHint))}>
      <BackgroundPicker value={s.background} color={s.bgColor} withTheme={!!shader || fromTheme} disabled={linked} onChange={(background) => onChange({ background })} />
      {solid && (
        <Row label="Цвет фона" disabled={linked}>
          <ColorField value={s.bgColor} allowAuto={false} allowCover={false} disabled={linked} onChange={(bgColor) => onChange({ bgColor })} />
        </Row>
      )}
      <Slider label="Яркость" value={s.bgBrightness} min={0.3} max={1.8} step={0.02} format={pct} disabled={linked} onChange={(bgBrightness) => onChange({ bgBrightness })} />
      {!solid && (
        <>
          <Slider label="Насыщенность" value={s.bgSaturation} min={0} max={2} step={0.02} format={pct} disabled={linked} onChange={(bgSaturation) => onChange({ bgSaturation })} />
          {moving && (
            <Slider label="Скорость движения" value={s.bgSpeed} min={0.1} max={3} step={0.05} format={times} disabled={linked} onChange={(bgSpeed) => onChange({ bgSpeed })} />
          )}
          {beatHint && (
            <Toggle
              label="Под бит"
              hint={`${beatHint}. MUSE слушает только звук играющего приложения, пока фон виден; ничего не записывается`}
              value={s.bgBeat}
              disabled={linked}
              onChange={(bgBeat) => onChange({ bgBeat })}
            />
          )}
        </>
      )}
    </Section>
  );
}

/** What a beat does to each background that hears it. */
const BEAT_HINTS: Partial<Record<BackgroundMode, string>> = {
  gradient: "На каждый удар баса тёмные места фона темнеют и чуть расползаются",
  theme: "На каждый удар баса фон темы отвечает по-своему",
  silk: "На каждый удар баса по складкам шёлка вспыхивает блик",
  aurora: "На каждый удар баса сияние разгорается ярче",
  lava: "На каждый удар баса капли лавы набухают",
  bokeh: "На каждый удар баса огни вспыхивают",
};

/** Kinds of background with a small picture of each, so the scenes are recognised before trying them. */
const BACKGROUNDS: [BackgroundMode, string, string][] = [
  ["gradient", "Цвета обложки", "radial-gradient(circle at 28% 30%, #e0915e 0, transparent 58%), radial-gradient(circle at 78% 72%, #6f5bd6 0, transparent 60%), radial-gradient(circle at 70% 18%, #d0587a 0, transparent 45%), #2a2232"],
  ["animated", "Живая обложка", "radial-gradient(circle at 35% 40%, rgba(160, 190, 210, 0.9) 0, transparent 45%), conic-gradient(from 40deg at 55% 55%, #4a6f86, #8c6a8f, #c79a6b, #5b7f6a, #4a6f86)"],
  ["static", "Статичная", "radial-gradient(circle at 30% 30%, #6d7f8a 0, transparent 55%), linear-gradient(135deg, #3a4a55, #1c2328)"],
  ["silk", "Шёлк", "linear-gradient(118deg, #2b1640 0%, #6f3c9c 22%, #e7c7ff 31%, #8a4fb8 38%, #34184a 55%, #7a45a8 72%, #d9b0f5 79%, #4a2266 90%)"],
  ["aurora", "Сияние", "radial-gradient(ellipse 90% 40% at 40% 62%, rgba(70, 240, 170, 0.85) 0, transparent 70%), radial-gradient(ellipse 70% 30% at 65% 38%, rgba(150, 100, 255, 0.7) 0, transparent 70%), linear-gradient(180deg, #050a18, #0a1a2a 60%, #06101c)"],
  ["lava", "Лава", "radial-gradient(circle at 32% 34%, #ff8a45 0 20%, rgba(255, 138, 69, 0.25) 27%, transparent 34%), radial-gradient(circle at 68% 70%, #f0457e 0 24%, rgba(240, 69, 126, 0.25) 31%, transparent 38%), linear-gradient(180deg, #1d0d18, #2b1020)"],
  ["bokeh", "Боке", "radial-gradient(circle at 24% 30%, rgba(255, 214, 130, 0.95) 0 9%, transparent 13%), radial-gradient(circle at 66% 38%, rgba(130, 200, 255, 0.55) 0 17%, transparent 22%), radial-gradient(circle at 44% 76%, rgba(255, 140, 200, 0.7) 0 10%, transparent 14%), radial-gradient(circle at 84% 78%, rgba(255, 200, 150, 0.5) 0 6%, transparent 9%), #161a24"],
];

function BackgroundPicker({
  value,
  color,
  withTheme,
  disabled,
  onChange,
}: {
  value: BackgroundMode;
  color: string;
  withTheme: boolean;
  disabled?: boolean;
  onChange: (v: BackgroundMode) => void;
}) {
  const items: [BackgroundMode, string, string][] = [
    ...BACKGROUNDS,
    ["solid", "Цвет", color],
    ...(withTheme ? ([["theme", "Из темы", "conic-gradient(from 200deg, #5ef2c4, #6f8cff, #e46bd0, #f2c35e, #5ef2c4)"]] as [BackgroundMode, string, string][]) : []),
  ];
  return (
    <div className={`st-bgs ${disabled ? "is-disabled" : ""}`}>
      <div className="st-row-label">
        <span>Тип фона</span>
      </div>
      <div className="st-bgs-grid" role="radiogroup" aria-label="Тип фона">
        {items.map(([v, label, swatch]) => (
          <button key={v} role="radio" aria-checked={v === value} className={`st-bg ${v === value ? "is-on" : ""}`} disabled={disabled} onClick={() => onChange(v)}>
            <span className="st-bg-swatch" style={{ background: swatch }} />
            <span className="st-bg-name">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
