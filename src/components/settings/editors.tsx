import type { Align, BackgroundMode, FillMode, FontChoice, LyricStyle, Motion, SceneStyle } from "../../core/style";
import { useThemeShader, useThemeShaderError } from "../../core/themes";
import { ColorField, Row, Section, Segmented, Slider, Toggle } from "./controls";
import { isScene } from "../../core/background";
import { BackgroundPicker } from "./BackgroundPicker";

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

      <Section title="Цвет и эффекты" hint="Цвет выделения, яркость строк, размытие и свечение" folded>
        <Row label="Цвет выделения" hint="Цвет пропетых слов и свечения" disabled={linked}>
          <ColorField value={l.accent} disabled={linked} onChange={(accent) => onChange({ accent })} />
        </Row>
        <Slider label="Яркость неактивных строк" value={l.unsung} min={0.06} max={0.85} step={0.01} format={pct} disabled={linked} onChange={(unsung) => onChange({ unsung })} />
        <Slider label="Размытие соседних строк" value={l.blur} min={0} max={2.5} step={0.05} format={times} disabled={linked} onChange={(blur) => onChange({ blur })} />
        <Slider label="Свечение" value={l.glow} min={0} max={2.5} step={0.05} format={times} disabled={linked} onChange={(glow) => onChange({ glow })} />
      </Section>

      <Section title="Анимация" hint="Как заливаются слова и прокручивается текст" folded>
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
    <Section title="Фон" hero hint={fromTheme && shader && shaderError ? themeHint : (hint ?? (linked ? "Фон берётся из главного окна" : themeHint))}>
      <BackgroundPicker scene={s} shader={shader} withTheme={!!shader || fromTheme} disabled={linked} onChange={(background) => onChange({ background })} />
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
  reeded: "На каждый удар баса вспыхивают грани стекла",
};
