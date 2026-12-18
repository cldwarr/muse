/**
 * Living cover-art background: several rotating, warped copies of a tiny
 * pre-blurred cover ("cover", the lighter one), the cover melted into its
 * colors and stirred, pulsing with the beat ("gradient"), or a painted scene
 * in the cover's colors (silk, aurora, lava, reeded glass).
 * Rendered at a fraction of the window resolution and stretched by the
 * compositor, so it costs little on the GPU.
 */
import { onFrame } from "./ticker";

/** Painted scenes in the cover's colours (see SCENE_PREFIX). */
export type SceneLook = "silk" | "aurora" | "lava" | "reeded";
/** "custom": a theme's own fragment shader (see THEME_PREFIX). */
export type BackgroundLook = "cover" | "gradient" | "custom" | SceneLook;

export const isScene = (look: string): look is SceneLook => look === "silk" || look === "aurora" || look === "lava" || look === "reeded";

/**
 * The gradient has crisp edges, so it needs more detail than the blurred
 * cover: a bigger texture and a third of the window's resolution, not a sixth.
 */
const GRADIENT_TEX = 128;
const GRADIENT_SCALE = 1 / 3;

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** Shared by both looks: darkens or lightens for the theme, adds a vignette. */
const TONE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform float uMix;
uniform float uTime;
uniform float uTheme;
uniform float uAspect;
uniform float uBright;
uniform float uSat;

vec3 tone(vec3 col) {
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 dark = mix(vec3(l), col, 1.35 * uSat) * 0.6 * uBright;
  vec3 light = mix(vec3(l), col, 0.8 * uSat) * 0.42 + 0.56 * min(uBright, 1.2);
  vec3 c = mix(dark, light, uTheme);
  float v = smoothstep(1.25, 0.15, length(vUv - 0.5) * 1.4);
  return c * mix(mix(0.78, 1.0, v), mix(0.95, 1.0, v), uTheme);
}
`;

/** "Live cover": several rotating, warped copies of the cover itself. */
const COVER_FRAG = TONE + `
uniform sampler2D uA;
uniform sampler2D uB;

mat2 rot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }

vec3 layer(sampler2D t, vec2 p, float a, float s, vec2 o) {
  return texture2D(t, rot(a) * (p * s) + o + 0.5).rgb;
}

vec3 cover(sampler2D t, vec2 p) {
  float T = uTime;
  vec3 c = layer(t, p, T * 0.045, 0.8, vec2(0.0));
  c += layer(t, p + vec2(0.25 * sin(T * 0.07), 0.2 * cos(T * 0.05)), -T * 0.06 + 1.3, 1.15, vec2(0.1, -0.05));
  c += layer(t, p - vec2(0.2 * cos(T * 0.04), 0.25 * sin(T * 0.06)), T * 0.035 + 2.6, 0.7, vec2(-0.12, 0.08));
  c += layer(t, p * 1.35, -T * 0.025 + 4.0, 1.0, vec2(0.0, 0.15));
  return c * 0.25;
}

void main() {
  vec2 p = vUv - 0.5;
  p.x *= uAspect;
  p += 0.07 * vec2(sin(p.y * 2.6 + uTime * 0.11), cos(p.x * 2.2 - uTime * 0.09));
  gl_FragColor = vec4(tone(mix(cover(uA, p), cover(uB, p), uMix)), 1.0);
}`;

/**
 * "Cover colors", like Apple Music: the cover itself, blurred to its colors
 * and stirred by a few slow whirls. Its big areas fill most of the screen,
 * the rest is drawn out into long soft strokes; where a whirl squeezes two
 * colors together they meet in a clearer edge. On each kick or bass hit
 * the dark areas deepen and briefly spread a little into their surroundings.
 */
const GRADIENT_FRAG = TONE + `
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uBeat;
/** The cover's average brightness: "dark" is darker than this. */
uniform float uMid;
uniform vec4 uPhA;
uniform vec4 uPhB;
uniform vec4 uPhC;
uniform vec4 uAmpW;
uniform vec3 uAmpF;

mat2 rot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }

/** Turns the picture around c, strongest in the middle, fading out by r. */
vec2 whirl(vec2 p, vec2 c, float r, float a) {
  vec2 d = p - c;
  return c + rot(a * exp(-dot(d, d) / (r * r))) * d;
}

/**
 * A curved fold through c: the picture on its far side is pushed by up to
 * "shift", so colors from two different parts of the cover meet in a clear
 * edge. The push fades along the fold and away from it, so the edge shows in
 * one stretch only and the far side still flows smoothly.
 */
vec2 fold(vec2 q, vec2 c, float ang, float len, float shift, float bend) {
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 d = q - c;
  float along = dot(d, vec2(-dir.y, dir.x));
  float across = dot(d, dir) + 0.16 * sin(along * 2.6 + bend);
  float reach = exp(-along * along / (len * len)) * exp(-across * across / 0.12);
  return q + dir * shift * reach * smoothstep(-0.03, 0.03, across);
}

vec3 cover(vec2 uv) {
  // Smoothed texel steps: plain linear filtering leaves faint creases at the
  // texels, and the whirls stretch them into visible blocks.
  vec2 t = uv * ${GRADIENT_TEX}.0 + 0.5;
  vec2 i = floor(t);
  vec2 f = t - i;
  uv = (i + f * f * (3.0 - 2.0 * f) - 0.5) / ${GRADIENT_TEX}.0;
  return mix(texture2D(uA, uv).rgb, texture2D(uB, uv).rgb, uMix);
}

/** How dark a colour is for this cover: 0 (its average or lighter) to 1. */
float shade(vec3 c) {
  return smoothstep(uMid + 0.02, uMid - 0.16, dot(c, vec3(0.299, 0.587, 0.114)));
}

void main() {
  float T = uTime;
  vec2 p = vUv - 0.5;
  p.x *= uAspect;
  // Random per window and nudged with every song (uPh*: phases, uAmp*: strengths),
  // so the same moves never come back in the same order.
  vec4 a = uPhA, b = uPhB, c = uPhC;
  vec2 q = rot(T * 0.013 + c.w) * p;
  q = whirl(q, vec2(0.38 * sin(T * 0.041 + a.x), 0.3 * cos(T * 0.033 + a.y)), 0.72, 1.15 * uAmpW.x * sin(T * 0.052 + a.z));
  q = whirl(q, vec2(-0.42 * cos(T * 0.029 + a.w), 0.3 * sin(T * 0.047 + b.x)), 0.66, -1.2 * uAmpW.y * sin(T * 0.038 + b.y));
  q = whirl(q, vec2(0.46 * sin(T * 0.023 + b.z), -0.34 * cos(T * 0.031 + b.w)), 0.8, 1.0 * uAmpW.z * cos(T * 0.044 + c.x));
  q = whirl(q, vec2(-0.2 * sin(T * 0.036 + c.y), -0.25 * cos(T * 0.027 + c.z)), 0.6, 0.9 * uAmpW.w * sin(T * 0.061 + a.x + b.y));
  q += 0.05 * vec2(sin(q.y * 3.1 + T * 0.1 + b.z), cos(q.x * 2.7 - T * 0.08 + a.w));
  // Now and then a clearer edge in one place, gentle and short-lived.
  q = fold(q, vec2(0.35 * sin(T * 0.027 + a.y + b.w), 0.28 * cos(T * 0.034 + c.x)), T * 0.031 + a.z + c.y, 0.38,
           0.24 * uAmpF.x * smoothstep(0.25, 0.95, sin(T * 0.043 + b.x + c.z)), T * 0.07 + a.x);
  q = fold(q, vec2(-0.3 * cos(T * 0.022 + b.y + a.w), -0.3 * sin(T * 0.029 + c.w)), -T * 0.024 + b.z + a.x, 0.32,
           0.2 * uAmpF.y * smoothstep(0.25, 0.95, sin(T * 0.037 + c.y + a.z)), -T * 0.06 + b.w);
  q = fold(q, vec2(0.15 * cos(T * 0.019 + c.x + a.y), 0.36 * sin(T * 0.025 + b.x)), T * 0.018 + c.z + b.y, 0.3,
           0.18 * uAmpF.z * smoothstep(0.25, 0.95, sin(T * 0.051 + a.w + c.w)), T * 0.05 + c.x);
  // The cover fills the window (cropped like a photo, mirrored past its edges).
  float fit = 0.66 / max(1.0, uAspect / 1.4);
  vec2 uv = q * fit + 0.5;
  vec3 col = cover(uv);
  // A second, larger copy turning the other way keeps it from looking like a photo.
  col = mix(col, cover(rot(1.9 + a.z - T * 0.021) * q * 0.42 + 0.5), 0.28);
  // The beat (a kick or a bass hit): the dark areas deepen and reach a little
  // further out, as if the shadow swelled with the low end and settled back.
  if (uBeat > 0.002) {
    float d = shade(col);
    float r = 0.075 * uBeat;
    for (int k = 0; k < 6; k++) {
      float ang = float(k) * 1.0472 + a.x;
      d = max(d, 0.85 * shade(cover(uv + r * vec2(cos(ang), sin(ang)))));
    }
    col *= 1.0 - 0.34 * uBeat * d;
  }
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  // White covers give a soft grey, not a glare (dark theme).
  col *= mix(1.12 - 0.42 * l, 1.0, uTheme);
  gl_FragColor = vec4(tone(col), 1.0);
}`;

/**
 * What a theme's shader gets (docs/THEMES.md): everything above (vUv, uTime,
 * uMix, uTheme, uAspect, uBright, uSat, tone()), the two covers it fades
 * between, the beat, the cover's average brightness and random phases.
 */
const THEME_PREFIX = TONE + `
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uBeat;
uniform float uMid;
uniform vec4 uPhA;
vec3 cover(vec2 uv) { return mix(texture2D(uA, uv).rgb, texture2D(uB, uv).rgb, uMix); }
#line 1
`;

/**
 * The scenes (silk, aurora, lava, reeded glass) are painted, not made of the cover:
 * they take four of its colours (uC0..uC3, the most present first) and fade
 * them with the cover. They get the beat, the phases and the blurred cover too.
 */
const SCENE_PREFIX = TONE + `
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uBeat;
uniform float uMid;
uniform vec4 uPhA;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;

vec3 cover(vec2 uv) { return mix(texture2D(uA, uv).rgb, texture2D(uB, uv).rgb, uMix); }
mat2 rot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
float hash1(float n) { return fract(sin(n) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash1(i), hash1(i + 1.0), f * f * (3.0 - 2.0 * f));
}
/** One of the four colours by number (0..3). */
vec3 pal(float k) { return k < 0.5 ? uC0 : k < 1.5 ? uC1 : k < 2.5 ? uC2 : uC3; }
/** The colour as a light: the same hue at full strength, so dark covers still glow. */
vec3 glow(vec3 c) {
  float m = max(max(c.r, c.g), c.b);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  return mix(vec3(l), c, 1.25) / max(m, 0.22);
}
`;

/**
 * Silk: a sheet of satin pouring across the screen like water. Broad folds
 * run diagonally and travel along, bending as they go; their slopes catch a
 * wide, soft gloss, their hollows sink into deep shade. The cloth is the
 * cover's main colour with its second colour rising on the folds, and soft
 * specks of light float in front. A beat makes the gloss flare.
 */
const SILK_FRAG = SCENE_PREFIX + `
/** Height of the cloth at q: folds that travel and bend as they go. */
float silk(vec2 q, float t) {
  vec4 a = uPhA;
  float f = t * 0.5;
  // The folds' line bends in waves that run along it.
  q.y += 0.22 * sin(q.x * 1.7 - f * 1.1 + a.x) + 0.09 * sin(q.x * 3.9 + f * 0.8 + a.y);
  float h = sin(q.y * 2.6 + 1.1 * sin(q.x * 1.15 + f * 0.55 + a.z) - f);
  h += 0.5 * sin(q.y * 5.3 + 1.7 * sin(q.x * 2.1 - f * 0.7 + a.w) + f * 1.3);
  h += 0.22 * sin(dot(q, vec2(1.3, 2.2)) - f * 0.9 + a.x);
  return h;
}

void main() {
  float t = uTime;
  vec2 p = vUv - 0.5;
  p.x *= uAspect;
  vec2 q = rot(0.8) * p * 1.65;
  float e = 0.004;
  float h = silk(q, t);
  vec2 g = vec2(silk(q + vec2(e, 0.0), t) - h, silk(q + vec2(0.0, e), t) - h) / e;
  vec3 n = normalize(vec3(-g * 0.42, 1.0));
  vec3 L = normalize(vec3(-0.35, 0.6, 0.72));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float nh = max(dot(n, H), 0.0);
  // Satin: a wide soft gloss, a narrower brighter core, light along the edges of the folds.
  float gloss = pow(nh, 10.0);
  float core = pow(nh, 46.0);
  float rim = pow(1.0 - n.z, 2.2);
  float hollow = smoothstep(-1.5, 0.9, h);

  // The main colour; the second rises on the folds, in slow bands.
  float band = 0.5 + 0.5 * sin(dot(p, vec2(0.9, -1.3)) * 1.4 + t * 0.12 + uPhA.x);
  vec3 c0 = uC0;
  vec3 c1 = uC1;
  vec3 cloth = mix(c0, c1, smoothstep(0.1, 1.3, h) * band * 0.85);
  vec3 sheen = mix(glow(cloth), vec3(1.0), 0.3);

  vec3 col = cloth * (0.44 + 0.75 * pow(diff, 1.4)) * (0.66 + 0.34 * hollow);
  col += sheen * (0.5 * gloss + 0.4 * core) * (1.0 + 1.1 * uBeat);
  col += mix(cloth, glow(c1), 0.5) * 0.35 * rim * hollow;

  // Soft specks of light, drifting.
  for (int i = 0; i < 18; i++) {
    float fi = float(i);
    float s1 = hash1(fi * 5.31 + 0.4), s2 = hash1(fi * 9.17 + 0.9), s3 = hash1(fi * 3.7 + 0.2);
    vec2 c = vec2(s1, s2) + vec2(0.006, 0.01) * t * (0.4 + s3) + 0.015 * vec2(sin(t * 0.3 + fi), cos(t * 0.23 + fi * 1.7));
    c = (fract(c) * 2.0 - 1.0) * vec2(uAspect * 0.5 + 0.05, 0.56);
    float r = 0.005 + 0.02 * s3 * s3;
    float d = length(p - c);
    float a = (0.1 + 0.18 * (1.0 - s3)) * (0.55 + 0.45 * sin(t * (0.6 + s1) + fi * 1.9));
    col += mix(vec3(1.0), glow(c1), 0.25) * a * exp(-d * d / (r * r));
  }
  col *= 1.3;
  gl_FragColor = vec4(tone(col), 1.0);
}`;

/**
 * Aurora: curtains of light over a night sky. Each has a sharp lower edge that
 * waves slowly, rays that bunch up in its folds, and fades upward from one
 * colour of the cover into another. Stars twinkle faintly behind; a beat
 * makes the curtains flare.
 */
const AURORA_FRAG = SCENE_PREFIX + `
/** x: how bright the curtain is here; y: how far above its lower edge. */
vec2 curtain(vec2 p, float base, float t, float ph, float fade) {
  float x = p.x;
  float edge = base + 0.16 * sin(x * 1.3 + t * 0.11 + ph) + 0.06 * sin(x * 2.9 - t * 0.19 + ph * 1.7)
             + 0.02 * sin(x * 6.2 + t * 0.37 + ph);
  float d = p.y - edge;
  float xw = x + 0.07 * sin(x * 3.1 + t * 0.17 + ph) + 0.02 * d * sin(t * 0.3 + ph);
  float rays = 0.3 + 0.7 * noise(xw * 24.0 + t * 0.3 + ph * 5.0);
  rays *= 0.55 + 0.45 * noise(xw * 7.0 - t * 0.12 + ph * 3.0);
  float patches = 0.25 + 0.75 * smoothstep(0.15, 0.85, noise(x * 1.4 + t * 0.06 + ph * 2.0));
  float lower = smoothstep(-0.02, 0.01, d);
  // Rays reach up to different heights; the lower edge burns brightest.
  float reach = 0.35 + 0.65 * noise(xw * 9.0 + t * 0.1 + ph * 4.0);
  float upper = exp(-max(d, 0.0) * fade / reach);
  float edgeGlow = 1.0 + 1.4 * exp(-max(d, 0.0) * 40.0);
  return vec2(lower * upper * rays * patches * edgeGlow, d);
}

void main() {
  vec2 p = vUv - 0.5;
  p.x *= uAspect;
  float t = uTime;
  vec3 deep = vec3(0.01, 0.018, 0.04) + 0.04 * uC3;
  vec3 col = mix(deep, vec3(0.025, 0.05, 0.075) + 0.05 * uC0, smoothstep(0.55, -0.5, p.y));

  vec2 sg = vec2(vUv.x * uAspect, vUv.y) * 70.0;
  float s = hash2(floor(sg));
  float star = step(0.975, s) * smoothstep(0.45, 0.0, length(fract(sg) - 0.5));
  col += vec3(0.75, 0.8, 1.0) * star * (0.35 + 0.35 * sin(t * (1.0 + 2.0 * s) + s * 90.0)) * smoothstep(-0.2, 0.45, p.y);

  vec3 low = glow(uC0);
  vec3 high = glow(uC1);
  vec3 third = glow(uC2);
  float flare = 1.0 + 0.85 * uBeat;
  vec2 c1 = curtain(p, -0.02 + 0.04 * sin(t * 0.05 + uPhA.x), t, uPhA.x, 5.0);
  vec2 c2 = curtain(p, 0.16 + 0.04 * cos(t * 0.04 + uPhA.y), t * 1.2, uPhA.y + 2.1, 7.0);
  vec2 c3 = curtain(p, -0.17 + 0.03 * sin(t * 0.06 + uPhA.z), t * 0.85, uPhA.z + 4.2, 8.0);
  col += mix(low, high, smoothstep(0.0, 0.22, c1.y)) * c1.x * 0.85 * flare;
  col += mix(third, high, smoothstep(0.0, 0.18, c2.y)) * c2.x * 0.6 * flare;
  col += mix(low, third, smoothstep(0.0, 0.16, c3.y)) * c3.x * 0.5 * flare;
  // The glow they cast low over the horizon.
  col += low * 0.05 * smoothstep(0.1, -0.55, p.y);
  gl_FragColor = vec4(tone(col), 1.0);
}`;

/**
 * Lava: a lava lamp. Big drops of the cover's colours rise and sink slowly,
 * merge and pull apart, glossy inside with a soft halo around them.
 * A beat makes them swell for a moment.
 */
const LAVA_FRAG = SCENE_PREFIX + `
void main() {
  vec2 p = vUv - 0.5;
  p.x *= uAspect;
  float t = uTime * 0.55;
  float swell = 1.0 + 0.14 * uBeat;
  float f = 0.0;
  vec3 tint = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float s1 = hash1(fi * 7.13 + 1.0), s2 = hash1(fi * 3.71 + 2.0), s3 = hash1(fi * 1.93 + 3.0);
    float x = ((fi + 0.5) / 6.0 - 0.5 + 0.12 * (s1 - 0.5)) * uAspect * 0.9 + 0.08 * sin(t * (0.07 + 0.05 * s3) + fi * 2.0 + uPhA.x);
    float y = 0.55 * sin(t * (0.05 + 0.05 * s2) + s3 * 6.283 + uPhA.y);
    float r = (0.13 + 0.09 * s2) * swell;
    // Drops stretch a little as they rise and sink.
    vec2 d = (p - vec2(x, y)) * vec2(1.0, 0.82);
    float k = r * r / (dot(d, d) + 0.0004);
    f += k;
    tint += pal(mod(fi, 4.0)) * k;
  }
  // The lamp's warm pool at the bottom, where the wax gathers.
  float pool = 0.05 / (pow(max(p.y + 0.62, 0.0), 2.0) + 0.02) * 0.04;
  f += pool;
  tint += uC0 * pool;
  tint /= max(f, 0.0001);
  tint = mix(vec3(dot(tint, vec3(0.299, 0.587, 0.114))), tint, 1.25);

  vec3 bg = mix(uC3 * 0.22, uC2 * 0.12, vUv.y) + 0.015;
  float inside = smoothstep(0.9, 1.06, f);
  // Glossy wax: lighter inside, a bright rim where the drop's surface turns away.
  float core = smoothstep(1.0, 4.0, f);
  float rim = smoothstep(1.0, 1.1, f) * (1.0 - smoothstep(1.15, 1.7, f));
  vec3 drop = tint * (0.75 + 0.55 * core) + glow(tint) * 0.22 * rim;
  float halo = smoothstep(0.35, 0.95, f) * 0.35;
  vec3 col = mix(bg + glow(tint) * 0.25 * halo, drop, inside);
  gl_FragColor = vec4(tone(col), 1.0);
}`;

/**
 * Reeded glass: the cover's colours, softly blurred and drifting, seen through
 * a pane of vertical flutes. Each flute is a small lens that mirrors and
 * stretches the slice behind it, lit along its left edge and shaded into the
 * groove on its right. A beat makes the edges flash.
 */
const REEDED_FRAG = SCENE_PREFIX + `
/** What is behind the glass: the cover's colours, slowly flowing. */
vec3 field(vec2 q, float t) {
  vec2 w = q - 0.5;
  w += 0.09 * vec2(sin(q.y * 3.1 + t * 0.23 + uPhA.x), cos(q.x * 2.3 - t * 0.19 + uPhA.y));
  w = rot(0.35 * sin(t * 0.045 + uPhA.z)) * w * 0.8;
  vec3 c = cover(w + 0.5);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.4);
  // Tongues of shade rising through the colours, like flames behind the glass.
  float tongue = 0.5 + 0.5 * sin(q.x * 5.0 + 1.6 * sin(q.y * 2.6 - t * 0.35 + uPhA.w) + t * 0.12);
  return c * (0.25 + 1.0 * smoothstep(0.2, 0.8, tongue));
}

void main() {
  float t = uTime;
  float n = 17.0;
  float fx = vUv.x * uAspect * n;
  float id = floor(fx), u = fract(fx), k = u - 0.5;
  // The lens: each flute shows a mirrored, magnified slice, bent a little up and down.
  vec2 s = vec2((id + 0.5 - k * 1.7) / (uAspect * n), vUv.y + k * k * 0.08 + 0.012 * sin(id * 1.7));
  vec3 c = field(s, t);
  float shade = mix(1.08, 0.5, smoothstep(0.12, 1.0, u));
  float groove = smoothstep(0.0, 0.035, u) * smoothstep(1.0, 0.965, u);
  float edge = exp(-pow((u - 0.06) / 0.03, 2.0));
  float inner = exp(-pow((u - 0.78) / 0.12, 2.0));
  vec3 col = c * shade * (0.25 + 0.75 * groove);
  col += mix(glow(c), vec3(1.0), 0.45) * edge * (0.22 + 0.5 * uBeat) * (0.4 + 0.8 * max(max(c.r, c.g), c.b));
  col += glow(c) * inner * 0.06;
  gl_FragColor = vec4(tone(col * 1.15), 1.0);
}`;

const SCENES: Record<SceneLook, string> = { silk: SILK_FRAG, aurora: AURORA_FRAG, lava: LAVA_FRAG, reeded: REEDED_FRAG };
/** How dark each scene is next to its colours, for the window's own background (see tone()). */
const SCENE_TONE: Record<SceneLook, number> = { silk: 0.9, aurora: 0.25, lava: 0.5, reeded: 0.55 };

const TEX = 64;
const SCALE = 1 / 6;
const FADE_S = 1.8;

export class MeshBackground {
  private gl: WebGLRenderingContext;
  private texA: WebGLTexture;
  private texB: WebGLTexture;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private mix = 0;
  private fading = false;
  private theme = 0;
  private themeTarget = 0;
  private time = Math.random() * 100;
  private acc = 0;
  private fps = 30;
  private playing = true;
  private dirty = true;
  private readonly unsubscribe: () => void;
  private readonly ro: ResizeObserver | null = null;
  private loadToken = 0;
  private brightness = 1;
  private saturation = 1;
  private speed = 1;
  private average: [number, number, number] = [70, 58, 110];
  /** Beat pulse: `kick` jumps on a beat and decays; `beat` follows it softly. */
  private kick = 0;
  private beat = 0;
  /** Gradient look: random phases and strengths of its moves, eased toward a new roll per song. */
  private seed = rollSeed();
  private seedTarget = this.seed.slice();
  /** Scenes: the four colours of the cover on screen (A) and of the one fading in (B). */
  private palA: Palette;
  private palB: Palette;
  private readonly look: BackgroundLook;
  onTone: ((rgb: [number, number, number]) => void) | null = null;

  /** The gradient and a theme's shader: a sharper texture at a higher resolution. */
  private readonly rich: boolean;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    look: BackgroundLook = "cover",
    /** For "custom": the theme's fragment shader. */
    fragment?: string,
    /** A fixed size in pixels, for a still picture (see snapshot()): no resizing, no animation. */
    fixed?: { width: number; height: number },
  ) {
    this.rich = look !== "cover";
    this.look = look;
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: !!fixed,
    });
    if (!gl) throw new Error("WebGL is not available");
    this.gl = gl;

    const prog = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [
        gl.FRAGMENT_SHADER,
        look === "custom" ? THEME_PREFIX + (fragment ?? "") : isScene(look) ? SCENES[look] : look === "gradient" ? GRADIENT_FRAG : COVER_FRAG,
      ],
    ] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "shader link");
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const name of ["uA", "uB", "uMix", "uTime", "uTheme", "uAspect", "uBright", "uSat", "uBeat", "uMid", "uPhA", "uPhB", "uPhC", "uAmpW", "uAmpF", "uC0", "uC1", "uC2", "uC3"])
      this.u[name] = gl.getUniformLocation(prog, name);
    gl.uniform1i(this.u.uA, 0);
    gl.uniform1i(this.u.uB, 1);

    this.texA = this.makeTexture(0);
    this.texB = this.makeTexture(1);
    const idle = fallbackCover();
    this.palA = this.palB = palette(idle);
    this.upload(this.texA, 0, downsample(idle, this.rich));

    if (fixed) {
      canvas.width = fixed.width;
      canvas.height = fixed.height;
      gl.viewport(0, 0, fixed.width, fixed.height);
      this.unsubscribe = () => {};
      return;
    }
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.unsubscribe = onFrame(this.frame);
  }

  destroy() {
    this.unsubscribe();
    this.ro?.disconnect();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  setFps(fps: number) {
    this.fps = fps;
  }

  setPlaying(playing: boolean) {
    this.playing = playing;
  }

  /** Brightness/saturation multipliers and drift speed (0 freezes the motion). */
  setScene(brightness: number, saturation: number, speed: number) {
    this.brightness = brightness;
    this.saturation = saturation;
    this.speed = speed;
    this.dirty = true;
    this.onTone?.(this.tone());
  }

  /** A beat in the song, strength 0..1 (the gradient and a theme's shader). */
  pulse(strength: number) {
    // Ordinary beats come in around 0.3–0.4: lift them so each one shows.
    this.kick = Math.max(this.kick, 0.55 + 0.45 * strength);
  }

  setTheme(light: boolean) {
    this.themeTarget = light ? 1 : 0;
    this.onTone?.(this.tone());
  }

  /**
   * Approximate overall color of the background as the shader renders it.
   * The window uses it as its native background, so areas uncovered while
   * resizing match the picture instead of flashing dark.
   */
  tone(): [number, number, number] {
    const [r, g, b] = this.average;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const light = this.themeTarget === 1;
    return [r, g, b].map((c) => {
      const sat = this.saturation;
      const v = light
        ? (l + (c - l) * 0.8 * sat) * 0.42 + 0.56 * 255 * Math.min(this.brightness, 1.2)
        : (l + (c - l) * 1.35 * sat) * 0.6 * 0.9 * this.brightness * (isScene(this.look) ? SCENE_TONE[this.look] : 1);
      return Math.round(Math.min(255, Math.max(0, v)));
    }) as [number, number, number];
  }

  /** Fades to a new cover; resolves once its picture is in (or failed to load). */
  setCover(url: string | null): Promise<void> {
    const token = ++this.loadToken;
    let done = () => {};
    const loaded = new Promise<void>((resolve) => (done = resolve));
    const apply = (src: CanvasImageSource) => {
      done();
      if (token !== this.loadToken) return;
      // Commit any running fade so the new cover fades from what is on screen.
      if (this.fading) this.swap();
      const small = downsample(src, this.rich);
      this.average = averageColor(small);
      if (isScene(this.look)) this.palB = palette(src);
      this.upload(this.texB, 1, small);
      // A new song rearranges the moves a little.
      this.seedTarget = rollSeed(this.seedTarget);
      this.onTone?.(this.tone());
      this.mix = 0;
      this.fading = true;
    };
    if (!url) {
      apply(fallbackCover());
      return loaded;
    }
    const img = new Image();
    img.decoding = "async";
    img.onload = () => apply(img);
    img.onerror = () => done();
    img.src = url;
    return loaded;
  }

  /**
   * The picture as it settles, at `time` seconds into its motion, as a JPEG
   * data URL: any fade and theme change finished, no beat. For a background
   * made with a fixed size.
   */
  snapshot(time: number): string {
    if (this.fading) this.swap();
    this.theme = this.themeTarget;
    this.seed = this.seedTarget.slice();
    this.kick = this.beat = 0;
    this.time = time;
    this.draw();
    return this.canvas.toDataURL("image/jpeg", 0.85);
  }

  private swap() {
    [this.texA, this.texB] = [this.texB, this.texA];
    [this.palA, this.palB] = [this.palB, this.palA];
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texB);
    this.mix = 0;
    this.fading = false;
  }

  private makeTexture(unit: number): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    return tex;
  }

  private upload(tex: WebGLTexture, unit: number, src: TexImageSource) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    this.dirty = true;
  }

  private resize() {
    // Silk's thin highlights need more pixels than the soft looks.
    const scale = this.look === "silk" || this.look === "reeded" ? 0.5 : this.rich ? GRADIENT_SCALE : SCALE;
    const w = Math.max(48, Math.round(this.canvas.clientWidth * scale));
    const h = Math.max(48, Math.round(this.canvas.clientHeight * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      // Resizing clears the buffer; draw right away so no black frame shows.
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
      this.draw();
    }
  }

  private draw() {
    const gl = this.gl;
    gl.uniform1f(this.u.uTime, this.time);
    gl.uniform1f(this.u.uMix, smoothstep(this.mix));
    gl.uniform1f(this.u.uTheme, smoothstep(this.theme));
    gl.uniform1f(this.u.uAspect, this.canvas.width / this.canvas.height);
    gl.uniform1f(this.u.uBright, this.brightness);
    gl.uniform1f(this.u.uSat, this.saturation);
    gl.uniform1f(this.u.uBeat, this.beat);
    const [r, g, b] = this.average;
    gl.uniform1f(this.u.uMid, (0.299 * r + 0.587 * g + 0.114 * b) / 255);
    if (this.rich) {
      const r = this.seed;
      gl.uniform4f(this.u.uPhA, r[0], r[1], r[2], r[3]);
      gl.uniform4f(this.u.uPhB, r[4], r[5], r[6], r[7]);
      gl.uniform4f(this.u.uPhC, r[8], r[9], r[10], r[11]);
      gl.uniform4f(this.u.uAmpW, r[12], r[13], r[14], r[15]);
      gl.uniform3f(this.u.uAmpF, r[16], r[17], r[18]);
    }
    if (isScene(this.look)) {
      const m = smoothstep(this.mix);
      const names = ["uC0", "uC1", "uC2", "uC3"] as const;
      names.forEach((name, i) => {
        const [a, b] = [this.palA[i], this.palB[i]];
        gl.uniform3f(this.u[name], a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m);
      });
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private frame = (_ts: number, dt: number) => {
    // Slow drift while paused, like the real thing.
    this.time += dt * (this.playing ? 1 : 0.3) * this.speed;
    if (this.fading) {
      this.mix = Math.min(1, this.mix + dt / FADE_S);
      if (this.mix >= 1) {
        this.swap();
        this.dirty = true;
      }
    }
    if (this.theme !== this.themeTarget) {
      const step = dt / 0.35;
      this.theme = this.themeTarget > this.theme ? Math.min(this.themeTarget, this.theme + step) : Math.max(this.themeTarget, this.theme - step);
    }

    // Quick to change, a little slower to settle back.
    this.kick *= Math.exp(-dt / 0.28);
    this.beat += (this.kick - this.beat) * Math.min(1, dt / 0.06);
    const pulsing = this.beat > 0.003 || this.kick > 0.003;
    let settling = false;
    const k = Math.min(1, dt / 3);
    for (let i = 0; i < this.seed.length; i++) {
      const d = this.seedTarget[i] - this.seed[i];
      if (Math.abs(d) > 1e-4) settling = true;
      this.seed[i] += d * k;
    }

    this.acc += dt;
    const moving = this.speed > 0 || this.fading || this.theme !== this.themeTarget || pulsing || settling;
    if (!moving && !this.dirty) return;
    if (this.acc < 1 / this.fps - 0.002 && !this.dirty) return;
    this.acc = 0;
    this.dirty = false;
    this.draw();
  };
}

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/**
 * Phases (12) and strengths (4 whirls, 3 folds) of the gradient's moves.
 * Without `from`, a fresh random set; with it, that set nudged for a new song
 * (phases shift, strengths are rolled again), so changes stay gentle.
 */
function rollSeed(from?: number[]): number[] {
  const phases = Array.from({ length: 12 }, (_, i) => (from ? from[i] + rand(-0.7, 0.7) : rand(0, Math.PI * 2)));
  // A whirl may turn either way (fixed per window); a fold may be nearly gone for a song.
  // Each song keeps the way its whirls turn: reversing them would unwind the picture.
  const whirls = Array.from({ length: 4 }, (_, i) => rand(0.6, 1.1) * Math.sign(from ? from[12 + i] : Math.random() - 0.3));
  const folds = Array.from({ length: 3 }, () => (Math.random() < 0.35 ? rand(0, 0.2) : rand(0.6, 1.1)));
  return [...phases, ...whirls, ...folds];
}

const smoothstep = (x: number) => x * x * (3 - 2 * x);

function downsample(src: CanvasImageSource, rich = false): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const size = rich ? GRADIENT_TEX : TEX;
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  // The gradient keeps only the colors: small details melt into their surroundings
  // (large, soft areas, like Apple Music).
  ctx.filter = rich ? "blur(16px) saturate(1.1)" : "blur(2px) saturate(1.25)";
  // Overdraw so the blur does not pull in transparent edges.
  const o = rich ? 32 : 4;
  ctx.drawImage(src, -o, -o, size + 2 * o, size + 2 * o);
  return c;
}

type Palette = [number, number, number][];

/**
 * Four colours of a cover for the scenes, 0..1: the most present first, each
 * clearly different from those before it. Vivid colours count for more than
 * their area, so a small bright detail can win over a large grey field.
 * A cover with fewer colours gets lighter and darker shades of the ones it has.
 */
export function palette(src: CanvasImageSource): Palette {
  const N = 24;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.filter = "blur(1px)";
  ctx.drawImage(src, -1, -1, N + 2, N + 2);
  return pickPalette(ctx.getImageData(0, 0, N, N).data);
}

/** palette() on raw RGBA pixels. */
export function pickPalette(d: ArrayLike<number>): Palette {
  const bins = new Map<number, { r: number; g: number; b: number; n: number; w: number }>();
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    const bin = bins.get(key) ?? { r: 0, g: 0, b: 0, n: 0, w: 0 };
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bin.n += 1;
    bin.w += 1 + 3 * sat;
    bins.set(key, bin);
  }
  const ranked = [...bins.values()].sort((x, y) => y.w - x.w).map((b) => [b.r / b.n, b.g / b.n, b.b / b.n] as [number, number, number]);
  const out: [number, number, number][] = [];
  const far = (c: number[], min: number) => out.every((o) => Math.hypot(c[0] - o[0], c[1] - o[1], c[2] - o[2]) > min);
  for (const min of [72, 40, 16]) {
    for (const c of ranked) if (out.length < 4 && far(c, min)) out.push(c);
    if (out.length >= 4) break;
  }
  if (!out.length) out.push([70, 58, 110]);
  for (let i = 0; out.length < 4; i++) {
    const [r, g, b] = out[i % out.length];
    const k = i % 2 ? 0.55 : 1.45;
    const lift = k > 1 ? 18 : 0;
    out.push([Math.min(255, r * k + lift), Math.min(255, g * k + lift), Math.min(255, b * k + lift)]);
  }
  return out.map((c) => c.map((v) => v / 255) as [number, number, number]);
}

function averageColor(c: HTMLCanvasElement): [number, number, number] {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < d.length; i += 4) {
    r += d[i];
    g += d[i + 1];
    b += d[i + 2];
  }
  const n = d.length / 4;
  return [r / n, g / n, b / n];
}

function fallbackCover(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = TEX;
  const ctx = c.getContext("2d")!;
  // Monochrome idle look: near-black with slate and graphite haze.
  ctx.fillStyle = "#0b0d0f";
  ctx.fillRect(0, 0, TEX, TEX);
  const blobs: [number, number, number, string][] = [
    [0.18, 0.3, 0.55, "rgba(64, 86, 96, 0.95)"],
    [0.7, 0.62, 0.5, "rgba(78, 80, 82, 0.85)"],
    [0.35, 0.85, 0.45, "rgba(50, 70, 80, 0.9)"],
    [0.9, 0.12, 0.35, "rgba(44, 50, 54, 0.8)"],
  ];
  for (const [x, y, r, color] of blobs) {
    const g = ctx.createRadialGradient(x * TEX, y * TEX, 0, x * TEX, y * TEX, r * TEX);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(11, 13, 15, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, TEX, TEX);
  }
  return c;
}

/** A tiny tiled noise texture that hides banding in the stretched gradient. */
export function noiseDataUrl(): string {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL("image/png");
}

export interface ThumbOptions {
  light: boolean;
  brightness: number;
  saturation: number;
  width: number;
  height: number;
  /** For "custom": the theme's shader. */
  fragment?: string;
  /** Where in its motion to catch it, seconds. */
  time?: number;
}

/**
 * A still picture of a background look with this cover, for the background
 * picker. One short-lived WebGL context per picture; null if WebGL or the
 * shader fails.
 */
export async function renderThumb(look: BackgroundLook, cover: string | null, o: ThumbOptions): Promise<string | null> {
  let bg: MeshBackground;
  try {
    bg = new MeshBackground(document.createElement("canvas"), look, o.fragment, { width: o.width, height: o.height });
  } catch {
    return null;
  }
  try {
    bg.setTheme(o.light);
    bg.setScene(o.brightness, o.saturation, 0);
    await bg.setCover(cover);
    return bg.snapshot(o.time ?? 40);
  } finally {
    bg.destroy();
  }
}
