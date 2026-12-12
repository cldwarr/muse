import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";

import { updateSettings } from "../core/api";
import { useStore } from "../core/store";
import { matchPreset, ownMain, presetLyrics, presetScene, PRESETS, type Preset } from "../core/style";
import type { Settings, ThemeSetting } from "../core/types";
import { closeWelcome, useWelcome } from "../core/ui";
import { Glass } from "./Glass/Glass";
import { PenIcon, SearchIcon, WidgetIcon } from "./Icons";
import { Logo } from "./Logo";
import { Segmented, Switch } from "./settings/controls";
import { Preview } from "./settings/Preview";

/** Sites MUSE talks to; DPI tools like zapret must leave them alone. */
export const MUSE_HOSTS = ["lrclib.net", "genius.com", "itunes.apple.com", "api.deezer.com", "github.com", "githubusercontent.com"];

const STEPS = ["hello", "look", "places", "tips", "zapret", "done"] as const;
type Step = (typeof STEPS)[number];
/** Where the lyrics search sends people whose search fails. */
export const ZAPRET_STEP = STEPS.indexOf("zapret");

/** The first-launch guide; also opened by hand from Settings → О программе. */
export function Welcome() {
  const done = useStore((s) => s.settings.welcomeDone);
  const manual = useWelcome();
  if (done && !manual) return null;
  return <Guide key={manual ? `again-${manual.step}` : "first"} start={manual?.step ?? 0} />;
}

function Guide({ start }: { start: number }) {
  const s = useStore((st) => st.settings);
  const [step, setStep] = useState(start);
  // Which way the slides move: forward slides come in from the right.
  const [dir, setDir] = useState<1 | -1>(1);
  const [closing, setClosing] = useState(false);
  const last = step === STEPS.length - 1;

  const go = (to: number) => {
    if (to < 0 || to >= STEPS.length || to === step) return;
    setDir(to > step ? 1 : -1);
    setStep(to);
  };
  const finish = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      if (!s.welcomeDone) updateSettings({ welcomeDone: true });
      closeWelcome();
    }, 420);
  };

  // The guide owns the keyboard while open: arrows page, Esc skips. Space and
  // arrows must not reach the player shortcuts of the main window.
  const keys = useRef({ step, go, finish, last });
  keys.current = { step, go, finish, last };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.("input, textarea")) return;
      const k = keys.current;
      if (e.key === "ArrowRight" || e.key === "Enter") {
        if (k.last) k.finish();
        else k.go(k.step + 1);
      } else if (e.key === "ArrowLeft") {
        k.go(k.step - 1);
      } else if (e.key === "Escape") {
        k.finish();
      } else if (e.code !== "Space") {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const name: Step = STEPS[step];
  return (
    <div className={`wc ${closing ? "is-closing" : ""}`} role="dialog" aria-modal="true" aria-label="Знакомство с MUSE">
      <div className="wc-drag" data-tauri-drag-region />
      <Glass variant="panel" radius={34} large className="wc-card">
        <div className="wc-top">
          <div className="wc-dots" role="tablist">
            {STEPS.map((id, i) => (
              <button key={id} role="tab" aria-selected={i === step} aria-label={`Шаг ${i + 1}`} className={`wc-dot ${i === step ? "is-on" : ""} ${i < step ? "is-past" : ""}`} onClick={() => go(i)} />
            ))}
          </div>
          {!last && (
            <button className="wc-skip" onClick={finish}>
              Пропустить
            </button>
          )}
        </div>

        <div className="wc-stage">
          <div key={name} className={`wc-slide wc-slide-${name} ${dir > 0 ? "from-right" : "from-left"}`}>
            {name === "hello" && <Hello />}
            {name === "look" && <Look s={s} />}
            {name === "places" && <Places s={s} />}
            {name === "tips" && <Tips />}
            {name === "zapret" && <Zapret />}
            {name === "done" && <Done />}
          </div>
        </div>

        <div className="wc-nav">
          <button className={`link-button wc-back ${step === 0 ? "is-hidden" : ""}`} onClick={() => go(step - 1)} tabIndex={step === 0 ? -1 : 0}>
            Назад
          </button>
          <span className="wc-count">
            {step + 1} из {STEPS.length}
          </span>
          <button className="link-button link-button-primary wc-next" onClick={() => (last ? finish() : go(step + 1))}>
            {last ? "Начать" : step === 0 ? "Поехали" : "Далее"}
          </button>
        </div>
      </Glass>
    </div>
  );
}

function Text({ kicker, title, children }: { kicker?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="wc-text">
      {kicker && <span className="wc-kicker">{kicker}</span>}
      <h2>{title}</h2>
      {children}
    </div>
  );
}

// ---- 1. Hello ----------------------------------------------------------------

function Hello() {
  return (
    <div className="wc-split">
      <Text kicker="Добро пожаловать" title={<>Привет! Это MUSE</>}>
        <p>Синхронный текст той песни, что играет прямо сейчас: строки сменяются вовремя, слова загораются в такт.</p>
        <p>Включите музыку где угодно — в Яндекс Музыке, Spotify, Apple Music или в браузере. MUSE сама узнает трек и найдёт к нему текст.</p>
      </Text>
      <div className="wc-visual">
        <div className="wc-flow">
          <div className="wc-player">
            <span className="wc-player-cover">
              <Logo size={46} />
            </span>
            <span className="wc-player-text">
              <b>Любой плеер</b>
              <span>играет песню</span>
            </span>
            <span className="wc-eq" aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </span>
          </div>
          <div className="wc-wire" aria-hidden>
            <span />
          </div>
          <div className="wc-lyrics" aria-hidden>
            <span className="wc-line is-past">Свет ложится на стекло</span>
            <span className="wc-line is-now">
              <span className="wc-fill">Город медленно молчит</span>
            </span>
            <span className="wc-line">Мы поём, и всё легко</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- 2. Look -----------------------------------------------------------------

function Look({ s }: { s: Settings }) {
  const m = ownMain(s);
  const active = matchPreset(m.lyrics, PRESETS);
  const shown = PRESETS.find((p) => p.id === active) ?? null;
  const pick = (p: Preset) => updateSettings({ mainStyle: { ...m, ...presetScene(p), lyrics: presetLyrics(p, m.lyrics) } });

  return (
    <div className="wc-look-grid">
      <Text title="Как вам больше нравится?">
        <p>Выберите стиль — превью сразу покажет, как будет выглядеть текст. Всё это потом настраивается до мелочей в «Оформлении».</p>
        <div className="wc-theme">
          <span>Тема</span>
          <Segmented<ThemeSetting>
            value={s.theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[
              ["dark", "Тёмная"],
              ["light", "Светлая"],
              ["system", "Как в системе"],
            ]}
          />
        </div>
      </Text>
      <div className="wc-look-preview">
        {/* Text sized for the card: the preview scales the window's size down by half. */}
        <Preview variant="main" look={{ ...m.lyrics, fontSize: 42 }} scene={m} />
        <span className="wc-look-name" key={shown?.id ?? "own"}>
          {shown ? shown.name : "Свой стиль"}
        </span>
      </div>
      <div className="wc-presets">
        {PRESETS.map((p, i) => (
          <button key={p.id} className={`wc-preset ${active === p.id ? "is-on" : ""}`} style={{ animationDelay: `${0.12 + i * 0.05}s` }} onClick={() => pick(p)}>
            <span className="wc-preset-swatch" style={{ background: `linear-gradient(135deg, ${p.colors[0]}, ${p.colors[1]})` }}>
              <span style={{ fontFamily: p.lyrics.font === "serif" ? "Georgia, serif" : undefined, fontWeight: p.lyrics.fontWeight ?? 760, color: p.lyrics.accent?.startsWith("#") ? p.lyrics.accent : undefined }}>Аа</span>
            </span>
            <span className="wc-preset-name">{p.name}</span>
            <span className="wc-preset-hint">{p.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- 3. Places ---------------------------------------------------------------

function Places({ s }: { s: Settings }) {
  return (
    <div className="wc-places-wrap">
      <Text title="Где показывать текст">
        <p>Окно — это только начало. Текст может жить прямо на рабочем столе. Включите то, что нравится, — выключить можно в любой момент из трея.</p>
      </Text>
      <div className="wc-places">
        <Place title="В окне" hint="Большой текст и фон из цветов обложки. Всегда под рукой: значок в трее." on>
          <div className="mk mk-window">
            <span className="mk-bar" />
            <MockLines />
          </div>
        </Place>
        <Place title="Виджет" hint="Маленькое окошко со стеклом поверх обоев. Клики проходят сквозь него." on={s.widgetEnabled} onChange={(widgetEnabled) => updateSettings({ widgetEnabled, widgetEdit: false })}>
          <div className="mk mk-desktop">
            <MockIcons />
            <div className="mk-widget">
              <MockLines small />
            </div>
          </div>
        </Place>
        <Place title="Живые обои" hint="Текст вместо обоев, за значками рабочего стола. Замирает, когда его не видно." on={s.wallpaperEnabled} onChange={(wallpaperEnabled) => updateSettings({ wallpaperEnabled })}>
          <div className="mk mk-desktop mk-wall">
            <MockLines />
            <MockIcons />
          </div>
        </Place>
      </div>
    </div>
  );
}

function Place({ title, hint, on, onChange, children }: { title: string; hint: string; on: boolean; onChange?: (v: boolean) => void; children: ReactNode }) {
  return (
    <div className={`wc-place ${on ? "is-on" : ""} ${onChange ? "is-toggle" : ""}`} onClick={() => onChange?.(!on)}>
      <div className="wc-place-art">{children}</div>
      <div className="wc-place-head">
        <b>{title}</b>
        {onChange ? (
          <span onClick={(e) => e.stopPropagation()}>
            <Switch value={on} onChange={onChange} />
          </span>
        ) : (
          <span className="wc-place-always">всегда</span>
        )}
      </div>
      <p>{hint}</p>
    </div>
  );
}

function MockLines({ small = false }: { small?: boolean }) {
  return (
    <div className={`mk-lines ${small ? "is-small" : ""}`}>
      <span />
      <span className="is-now" />
      <span />
      <span />
    </div>
  );
}

function MockIcons() {
  return (
    <div className="mk-icons">
      <i />
      <i />
      <i />
    </div>
  );
}

// ---- 4. Tips -----------------------------------------------------------------

function Tips() {
  const tips: [ReactNode, string, ReactNode][] = [
    [<SearchIcon size={18} key="i" />, "Не тот текст?", "Кнопка с лупой справа ищет другие варианты на lrclib и Genius — выберите нужный."],
    [<PenIcon size={17} key="i" />, "Текста нет совсем", "Вставьте свой и расставьте тайминги в редакторе: MUSE запомнит его для этой песни."],
    [<span className="wc-tip-glyph" key="i">±</span>, "Спешит или отстаёт", <>Сдвиньте текст в плеере снизу или клавишами <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>[</kbd> и <kbd>]</kbd>.</>],
    [<WidgetIcon size={17} key="i" />, "Живёт в трее", "Крестик прячет окно, музыка и виджет продолжают работать. Меню трея — правой кнопкой."],
  ];
  return (
    <div className="wc-tips-wrap">
      <Text title="Пара вещей, которые пригодятся" />
      <div className="wc-tips">
        {tips.map(([icon, title, text], i) => (
          <div className="wc-tip" key={title} style={{ animationDelay: `${0.1 + i * 0.07}s` }}>
            <span className="wc-tip-icon">{icon}</span>
            <b>{title}</b>
            <p>{text}</p>
          </div>
        ))}
      </div>
      <div className="wc-keys" style={{ animationDelay: "0.42s" }}>
        <span>
          <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>L</kbd> окно
        </span>
        <span>
          <kbd>Пробел</kbd> пауза
        </span>
        <span>
          <kbd>←</kbd> <kbd>→</kbd> треки
        </span>
        <span>
          <kbd>F11</kbd> полный экран
        </span>
      </div>
    </div>
  );
}

// ---- 5. zapret ---------------------------------------------------------------

type Check = { state: "idle" | "busy" } | { state: "ok" } | { state: "fail"; message: string };

function Zapret() {
  const [copied, setCopied] = useState(false);
  const [check, setCheck] = useState<Check>({ state: "idle" });
  const list = MUSE_HOSTS.join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(list);
    } catch {
      // Older WebView2 builds refuse the async clipboard; the old way still works.
      const area = document.createElement("textarea");
      area.value = list;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const test = async () => {
    setCheck({ state: "busy" });
    try {
      await invoke("search_lyrics", { query: "Linkin Park Numb" });
      setCheck({ state: "ok" });
    } catch (e) {
      setCheck({ state: "fail", message: String(e) });
    }
  };

  return (
    <div className="wc-split wc-zapret-grid">
      <Text kicker="Если обходите блокировки" title="Пользуетесь zapret или GoodbyeDPI?">
        <p>Такие программы меняют соединения с сайтами на Cloudflare, и MUSE перестаёт находить тексты. Добавьте её адреса в исключения — YouTube и Discord продолжат работать как раньше.</p>
        <ol className="wc-steps">
          <li>
            Откройте папку zapret, в ней — <code>lists/list-exclude.txt</code>
          </li>
          <li>Вставьте туда адреса из списка, каждый с новой строки</li>
          <li>Перезапустите zapret (батник или службу)</li>
        </ol>
      </Text>
      <div className="wc-visual wc-zapret-side">
        <div className="wc-hosts">
          <div className="wc-hosts-head">
            <span>list-exclude.txt</span>
            <button className={`link-button ${copied ? "is-done" : ""}`} onClick={copy}>
              {copied ? "Скопировано ✓" : "Скопировать"}
            </button>
          </div>
          <pre>
            {MUSE_HOSTS.map((h, i) => (
              <span key={h} style={{ animationDelay: `${0.15 + i * 0.06}s` }}>
                {h}
              </span>
            ))}
          </pre>
        </div>
        <div className={`wc-check is-${check.state}`}>
          <button className="link-button" onClick={test} disabled={check.state === "busy"}>
            {check.state === "busy" ? "Проверяем…" : "Проверить связь"}
          </button>
          <span className="wc-check-result">
            {check.state === "idle" && "Найдёт тестовую песню на lrclib и Genius"}
            {check.state === "busy" && <span className="wc-spinner" aria-hidden />}
            {check.state === "ok" && "Всё работает: тексты находятся"}
            {check.state === "fail" && check.message}
          </span>
        </div>
      </div>
    </div>
  );
}

// ---- 6. Done -----------------------------------------------------------------

function Done() {
  return (
    <div className="wc-done-wrap">
      <svg className="wc-check-mark" viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="52" />
        <path d="M38 62 L54 77 L84 45" />
      </svg>
      <Text title="Всё готово">
        <p>Включите любимую песню — текст появится сам.</p>
        <p className="wc-faint">Этот гайд всегда можно открыть снова: Настройки → О программе.</p>
      </Text>
    </div>
  );
}
