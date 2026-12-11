// Frame rendering for the tissue world: 4x scale, 512x512 RGB. Views: phases, flow, solute. Mortar (M) is near-black violet.
import { HEIGHT, WIDTH, type Snapshot } from "./kernel.ts";

export type TissueView = "phases" | "flow" | "solute";
export const SCALE = 4;
export const FRAME = WIDTH * SCALE;

const clamp8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

export function renderFrame(s: Snapshot, view: TissueView = "phases"): Uint8Array {
  const out = new Uint8Array(FRAME * HEIGHT * SCALE * 3);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const i = y * WIDTH + x;
      let r: number, g: number, b: number;
      if (view === "phases" || view === "solute") {
        // C1 red, C2 orange, H blue, M dark, W pale; mixture is the unit-weighted average
        const w = s.W[i], c1 = s.C1[i], c2 = s.C2[i], h = s.H[i], m = s.M[i];
        r = (w * 240 + c1 * 200 + c2 * 250 + h * 40 + m * 40) / 8;
        g = (w * 240 + c1 * 40 + c2 * 150 + h * 110 + m * 35) / 8;
        b = (w * 232 + c1 * 40 + c2 * 20 + h * 220 + m * 40) / 8;
        // mortar is drawn on top in near-black with a violet cast, strongly enough to read at one unit: no other phase is dark
        if (m > 0) {
          const k = Math.min(0.95, 0.45 + 0.17 * m);
          r = r * (1 - k) + 45 * k;
          g = g * (1 - k) + 10 * k;
          b = b * (1 - k) + 60 * k;
        }
        const f = Math.min(40, s.F[i] * 2);
        r -= f * 0.3;
        g += f * 0.2;
        b -= f * 0.3;
        if (view === "solute") {
          // food and waste: the cells fade to a pale ghost so the dissolved tints show; green = food F, pink/magenta = waste A
          r = 150 + r * 0.4; g = 150 + g * 0.4; b = 150 + b * 0.4;
          const fa = Math.min(110, s.F[i] * 30), aa = Math.min(110, s.A[i] * 14);
          r += -fa * 0.9 + aa * 0.5; g += fa * 0.3 - aa * 0.7; b += -fa * 0.9 + aa * 0.2;
        }
      } else if (view === "flow") {
        const v = (Math.abs(s.fluxX[i]) + Math.abs(s.fluxY[i])) >> 1;
        r = g = b = 255 - clamp8(v / 2);
      } else {
        r = g = b = 255 - clamp8(s.F[i] + s.A[i]);
      }
      const R = clamp8(r), G = clamp8(g), B = clamp8(b);
      for (let dy = 0; dy < SCALE; dy++) {
        let o = ((y * SCALE + dy) * FRAME + x * SCALE) * 3;
        for (let dx = 0; dx < SCALE; dx++) {
          out[o++] = R;
          out[o++] = G;
          out[o++] = B;
        }
      }
    }
  }
  return out;
}
