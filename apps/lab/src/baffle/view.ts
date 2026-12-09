import { GAP_SITE, HEIGHT, WIDTH, mix } from "./kernel.ts";
import type { BaffleWorld } from "./kernel.ts";

export const FRAME_SCALE = 4;
export const FRAME_WIDTH = WIDTH * FRAME_SCALE;
export const FRAME_HEIGHT = HEIGHT * FRAME_SCALE;
export const SECTION_ROW = 29;

const clamp = (v: number): number => Math.max(0, Math.min(255, v));

function mediumColor(world: BaffleWorld, i: number): [number, number, number] {
  const food = Math.min(105, Math.sqrt(world.food[i]) * 5);
  const waste = Math.min(98, Math.sqrt(world.waste[i]) * 5);
  const speed = Math.min(24, (Math.abs(world.flow.fluxX[i]) + Math.abs(world.flow.fluxY[i])) / 26);
  return [8 + waste, 14 + food + waste * 0.42, 24 + food * 0.93 + speed - waste * 0.12];
}

const palettes = [
  [255, 149, 116], [175, 170, 255], [249, 213, 121], [255, 151, 218],
  [154, 229, 175], [144, 184, 255], [239, 235, 183], [227, 164, 142],
  [162, 204, 237], [219, 158, 255], [215, 235, 136], [255, 185, 157],
];

function bodyColor(genome: number): [number, number, number] {
  const hash = mix(genome);
  const base = palettes[hash % palettes.length];
  return [
    clamp(base[0] + ((hash >>> 12) & 31) - 15),
    clamp(base[1] + ((hash >>> 17) & 31) - 15),
    clamp(base[2] + ((hash >>> 22) & 31) - 15),
  ];
}

/** One raster for the lab, contact sheets, and movies. */
export function renderFrame(world: BaffleWorld, phase: number, pixels = new Uint8ClampedArray(FRAME_WIDTH * FRAME_HEIGHT * 4)): Uint8ClampedArray {
  function pixel(x: number, y: number, r: number, g: number, b: number): void {
    const offset = (y * FRAME_WIDTH + x) * 4;
    pixels[offset] = r;
    pixels[offset + 1] = g;
    pixels[offset + 2] = b;
    pixels[offset + 3] = 255;
  }

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const i = y * WIDTH + x;
      const [r, g, b] = mediumColor(world, i);
      for (let dy = 0; dy < FRAME_SCALE; dy++) {
        for (let dx = 0; dx < FRAME_SCALE; dx++) pixel(x * FRAME_SCALE + dx, y * FRAME_SCALE + dy, r, g, b);
      }
    }
  }

  // Stagger the dashes on a fine lattice. They lean with the local Darcy
  // vector, and their intensity and displacement follow its magnitude.
  for (let y = 2; y < HEIGHT - 2; y += 4) {
    for (let x = 2 + (y & 4); x < WIDTH - 2; x += 6) {
      const i = y * WIDTH + x;
      const fx = world.flow.fluxX[i] + world.flow.fluxX[i - 1];
      const fy = world.flow.fluxY[i] + world.flow.fluxY[i - WIDTH];
      const norm = Math.max(Math.abs(fx), Math.abs(fy));
      if (norm < 45) continue;
      const v = Math.min(1.7, norm / 512);
      const offset = (((phase * 0.115 * v + (mix(i) % 32)) % 26) - 13) * 0.63;
      const length = 2 + Math.min(6, Math.round(v * 4));
      const alpha = 13 + Math.min(40, v * 22);
      for (let n = 0; n < length; n++) {
        const sx = Math.round(x * FRAME_SCALE + (offset + n) * fx / norm);
        const sy = Math.round(y * FRAME_SCALE + (offset + n) * fy / norm);
        if (sx < 0 || sy < 0 || sx >= FRAME_WIDTH || sy >= FRAME_HEIGHT) continue;
        const dst = (sy * FRAME_WIDTH + sx) * 4;
        const light = alpha * ((n + 2) / (length + 1));
        pixels[dst] += light * 0.58;
        pixels[dst + 1] += light * 0.84;
        pixels[dst + 2] += light;
      }
    }
  }

  for (const i of world.active) {
    const x = i % WIDTH * FRAME_SCALE;
    const y = ((i / WIDTH) | 0) * FRAME_SCALE;
    const [r, g, b] = bodyColor(world.genome[i]);
    const links = world.bonds[i];
    if (links & 1) {
      pixel(x + 3, y + 1, r * 0.71, g * 0.71, b * 0.71);
      pixel(x + 4, y + 1, r * 0.71, g * 0.71, b * 0.71);
    }
    if (links & 2) {
      pixel(x + 1, y + 3, r * 0.71, g * 0.71, b * 0.71);
      pixel(x + 1, y + 4, r * 0.71, g * 0.71, b * 0.71);
    }
    pixel(x + 1, y + 1, r, g, b);
    pixel(x + 2, y + 1, r, g, b);
    pixel(x + 1, y + 2, r, g, b);
    pixel(x + 2, y + 2, r * 0.81, g * 0.81, b * 0.81);
  }

  if (world.preset === "assay") {
    const x = (GAP_SITE % WIDTH) * FRAME_SCALE;
    const y = SECTION_ROW * FRAME_SCALE;
    for (let n = -2; n <= 5; n++) {
      pixel(x + n, y - 2, 247, 240, 208);
      pixel(x + n, y + 5, 247, 240, 208);
    }
  }
  return pixels;
}

export function sectionLine(world: BaffleWorld, row: number): Uint8ClampedArray<ArrayBuffer> {
  const line = new Uint8ClampedArray(WIDTH * 4);
  for (let x = 0; x < WIDTH; x++) {
    const site = row * WIDTH + x;
    const color = world.genome[site] ? bodyColor(world.genome[site]) : mediumColor(world, site);
    line.set([...color, 255], x * 4);
  }
  return line;
}
