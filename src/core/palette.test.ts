import { describe, expect, it } from "vitest";

import { pickPalette } from "./background";

/** RGBA pixels: `n` of each colour. */
const pixels = (...runs: [number, [number, number, number]][]) =>
  runs.flatMap(([n, [r, g, b]]) => Array.from({ length: n }, () => [r, g, b, 255]).flat());

const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const rgb = (c: number[]) => c.map((v) => v * 255);

describe("scene palette", () => {
  it("gives four clearly different colours, the most present first", () => {
    const p = pickPalette(pixels([300, [20, 30, 120]], [120, [230, 80, 40]], [60, [40, 200, 90]], [20, [240, 230, 60]]));
    expect(p).toHaveLength(4);
    expect(distance(rgb(p[0]), [20, 30, 120])).toBeLessThan(10);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(distance(rgb(p[i]), rgb(p[j]))).toBeGreaterThan(40);
  });

  it("lets a small vivid detail win over grey of the same size", () => {
    const p = pickPalette(pixels([100, [128, 128, 128]], [100, [220, 30, 60]]));
    expect(distance(rgb(p[0]), [220, 30, 60])).toBeLessThan(10);
  });

  it("makes shades of a one-colour cover, all in range", () => {
    const p = pickPalette(pixels([200, [90, 40, 160]]));
    expect(p).toHaveLength(4);
    for (const c of p) for (const v of c) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(1);
    expect(new Set(p.map((c) => c.join())).size).toBe(4);
  });
});
