---
name: liquid-glass
description: MUSE's liquid glass — the <Glass> component, its SVG refraction, rim, sheen and cursor light, tinting, plain-blur fallback and performance rules for the Tauri/WebView2 frontend. Use when adding, restyling or debugging any glass surface in MUSE (panels, buttons, cards, menus, the widget, the now-playing card), or when porting an iOS 26 Liquid Glass idea (glassEffect, tint, interactive, GlassEffectContainer, morphing) to this app.
---

# Liquid glass in MUSE

MUSE is a Tauri 2 app: React + CSS in WebView2 (Chromium), so "liquid glass" here
is `backdrop-filter`, an SVG displacement filter and a few gradients — not SwiftUI.
This skill maps Apple's Liquid Glass ideas onto what MUSE already has, and says how
to add a glass surface without making the app heavy on the GPU.

## The pieces

| File | What it does |
|---|---|
| `src/components/Glass/Glass.tsx` | `<Glass>`: one glass surface (div or button). Picks refraction or plain blur, sets `--lg-r`, asks for a refraction filter of its size |
| `src/components/Glass/glassFilter.ts` | Builds the SVG filter: blur → displacement map (a lens at the rounded edges) → saturate. One filter per (width, height, radius, blur, refraction), shared and released after 4 s unused |
| `src/components/Glass/glass.css` | `.lg` base: tint, shadows, specular rim (`::before`), sheen + cursor light (`::after`), button states, `.glass-lite` fallback |
| `src/core/light.ts` | One `pointermove` listener: surfaces under the cursor get `--mx/--my` and `.is-lit`, CSS animates the highlight |
| `src/styles/theme.css` | Glass tokens per theme: `--glass-tint`, `--glass-tint-hover/-active`, `--glass-rim-top/-bottom`, `--glass-edge-strong/-mid/-weak`, `--glass-sheen`, `--glass-hot-a`, `--glass-brightness`, `--glass-shadow(-near)`, `--glass-light-angle` |
| `settings.simpleGlass` → `html.glass-lite` | «Простое размытие» in Settings → Общие: plain blur, no refraction, rim or cursor light |

## Apple → MUSE

| iOS 26 | MUSE |
|---|---|
| `.glassEffect()` | `<Glass>` (variant `panel`, radius 26) |
| shape `.capsule` / `.rect(cornerRadius:)` / `.circle` | `variant="pill"` (radius 999), `radius={n}`, a square `variant="button"` with `className="icon-btn …"` |
| `.tint(color)` | `tint="r, g, b"` (+ optional `tintAlpha`, default 0.22): a colour wash under the rim and sheen. For the cover's colour use `useCoverAccent()` |
| `.interactive()` | `as="button" variant="button"`: hover/active tint, press scale 0.92, focus ring. The cursor light works on every `.lg` anyway |
| `.buttonStyle(.glassProminent)` | `variant="button" active` (`.is-active`, uses `--glass-tint-active`) |
| `GlassEffectContainer` | No merging of shapes. Put related controls inside **one** `<Glass>` panel and make the inner buttons glass buttons; do not stack panels on panels |
| `glassEffectUnion` | One `<Glass>` around the group |
| `glassEffectID` morphing | Animate with the Web Animations API on `transform`/`opacity` (see `fly()` in `WallpaperWindow.tsx`): fly a copy between the two rects, then reveal the real element. Never animate `width/height` of a refracting surface: each size builds a new filter map |
| Scroll edge effect | `mask-image: linear-gradient(...)` on the scroller, as the lyrics column does |
| Widget accented mode | Light/dark tokens in `theme.css` (`:root[data-theme="light"]`) and the widget's own tint/opacity/frost settings |

## Adding a glass surface

```tsx
import { Glass } from "./Glass/Glass";

// A card tinted with the cover's colour.
<Glass variant="panel" radius={24} tint={accent ?? undefined} className="np-card">
  …content…
</Glass>

// A round control.
<Glass as="button" variant="button" className="icon-btn icon-btn-md" title="Следующий" onClick={nextTrack}>
  <NextIcon size={20} />
</Glass>
```

Rules:

1. **Children sit above the effects.** `.lg > *` gets `z-index: 2`; the rim (`::before`) and sheen (`::after`) are `z-index: 1`. Do not give children their own opaque background over the whole surface: it hides the glass.
2. **Big or full-screen surfaces pass `large`.** Refraction is the expensive part (an SVG filter in `backdrop-filter`); sidebars, the settings nav, dialogs and menus use `large` and get plain blur.
3. **Refraction strength:** `refraction` 20–30 for panels and buttons, 0 to switch it off for one surface. `blur` 6 is the default; more than ~10 turns it into frosted plastic.
4. **Size changes are costly.** Glass rebuilds its filter when its size changes (cached per size, so a resize burst reuses maps). Keep glass surfaces at a fixed size while they animate; move them with `transform`.
5. **Text on glass** uses `rgb(var(--text-rgb))` and `var(--muted)` so both themes stay readable. Over a bright cover add a soft `text-shadow` rather than darkening the whole glass.
6. **Respect the fallbacks:** anything that adds its own `backdrop-filter`, rim or light must also be covered by the `.glass-lite` rules at the end of `glass.css`, and by `prefers-reduced-motion` if it moves.
7. **Saving mode** (`useSaving()`): while a game is fullscreen or on battery saver, MUSE stops animation. A surface with its own loop (a spinning record, live bars) must stop with it.
8. **New element types that should catch the cursor light** go into `SELECTOR` in `core/light.ts` and into the `.lg::after, .st-card::after, …` lists in `glass.css`.

## Anti-patterns

- Glass on glass on glass: each layer blurs the one below; two levels is the limit (a panel and its buttons).
- A refracting `<Glass>` without `large` the size of the window.
- Opaque backgrounds behind or inside glass "to make text readable" — use the tint or the theme tokens.
- Animating `backdrop-filter`, `width` or `height` every frame.
- Hard-coded white/black: use the tokens, the light theme flips them.
- Effects that ignore `glass-lite`, reduced motion or saving mode.

## Checklist before shipping a glass change

- Dark and light theme, a bright cover and a dark cover behind it.
- «Простое размытие» on: still readable, nothing refracting.
- The widget with «красивое стекло» (Windows acrylic behind the window) and without it.
- No new per-frame React renders: per-frame values go straight to the DOM (see `PlayerBar` progress).
