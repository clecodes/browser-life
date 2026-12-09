// Headless ablation & evolutionary contest runner for Allosteric Reef (Node 24+):
//   node tools/allosteric.ts [--mode evolve|physics] [--steps 8000] [--seed 1] [--out runs/allosteric/evolve]
//
// In --mode evolve: runs evolve, evolve-tidal, evolve-uniform, neutral, and nomut, prints hierarchy +
// heritable trait shifts, runs a head-to-head mutation-off contest (evolved stock vs founder stock,
// plus neutral stock vs founder stock), and writes PNG contact sheets in both tier and geometry views.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import {
  AllostericWorld,
  FOUNDER_RECIPE,
  type MonomerRecipe,
} from "../apps/lab/src/allosteric/kernel.ts";
import { measureWorld, type HierarchyStats } from "../apps/lab/src/allosteric/measure.ts";
import { PRESETS, presetById, type PresetId } from "../apps/lab/src/allosteric/presets.ts";
import { DEFAULT_VIEW, renderFrameRgba } from "../apps/lab/src/allosteric/view.ts";

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.allocUnsafe(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, "ascii");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4;
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", deflateSync(raw, { level: 6 })), pngChunk("IEND", Buffer.alloc(0))]);
}

function composeSheet(frames: { width: number; height: number; rgba: Uint8Array }[], cols = 2): { width: number; height: number; rgba: Uint8Array } {
  const fw = frames[0].width;
  const fh = frames[0].height;
  const pad = 6;
  const rows = Math.ceil(frames.length / cols);
  const w = cols * fw + (cols + 1) * pad;
  const h = rows * fh + (rows + 1) * pad;
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 16;
    rgba[i * 4 + 1] = 24;
    rgba[i * 4 + 2] = 36;
    rgba[i * 4 + 3] = 255;
  }
  for (let idx = 0; idx < frames.length; idx++) {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x0 = pad + col * (fw + pad);
    const y0 = pad + row * (fh + pad);
    const src = frames[idx].rgba;
    for (let y = 0; y < fh; y++) {
      const dstOff = ((y0 + y) * w + x0) * 4;
      rgba.set(src.subarray(y * fw * 4, (y + 1) * fw * 4), dstOff);
    }
  }
  return { width: w, height: h, rgba };
}

/**
 * Head-to-head mutation-off contest: plants 50% candidate stock (cladeId=2) vs 50% founder stock (cladeId=1)
 * in fresh tanks with mutation off and measures the candidate's share of active particles at the end.
 */
function runContest(
  stock: readonly MonomerRecipe[],
  baseCfg: typeof PRESETS[number]["config"],
  contestSeeds: readonly number[],
  contestSteps: number,
): { shares: number[]; meanShare: number; meanL3Share: number } {
  const shares: number[] = [];
  const l3Shares: number[] = [];
  const half = Math.max(1, Math.min(stock.length, 320));
  const mixed: MonomerRecipe[] = [];
  for (let i = 0; i < half; i++) {
    mixed.push({ ...stock[i], cladeId: 2 });
    mixed.push({ ...FOUNDER_RECIPE, cladeId: 1 });
  }
  for (const s of contestSeeds) {
    const w = new AllostericWorld({ ...baseCfg, seed: s, mutation: false, neutral: false }, mixed);
    w.stepMany(contestSteps);
    let cand = 0;
    let total = 0;
    let candAnch = 0;
    let totalAnch = 0;
    for (let i = 0; i < w.n; i++) {
      if (!w.alive[i]) continue;
      total++;
      if (w.cladeId[i] === 2) cand++;
      if (w.anchored[i]) {
        totalAnch++;
        if (w.cladeId[i] === 2) candAnch++;
      }
    }
    shares.push(total > 0 ? cand / total : 0);
    l3Shares.push(totalAnch > 0 ? candAnch / totalAnch : 0);
  }
  const meanShare = shares.reduce((a, b) => a + b, 0) / shares.length;
  const meanL3Share = l3Shares.reduce((a, b) => a + b, 0) / l3Shares.length;
  return { shares, meanShare, meanL3Share };
}

function parseArg(flag: string, fallback: string): string {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback;
}

const mode = parseArg("--mode", "evolve");
const steps = Math.max(400, Number(parseArg("--steps", mode === "evolve" ? "8000" : "3500")));
const seed = Number(parseArg("--seed", "1"));
const outDir = parseArg("--out", `runs/allosteric/${mode}`);
const snaps = [Math.round(steps * 0.15), Math.round(steps * 0.4), Math.round(steps * 0.7), steps];

const presetIds: PresetId[] =
  mode === "physics"
    ? ["full", "no-allostery", "ghost-wake", "uniform-flow", "no-erosion", "tidal", "tidal-no-erosion", "dock-anywhere", "no-reef-ports"]
    : ["evolve", "evolve-tidal", "evolve-uniform", "neutral", "nomut"];

mkdirSync(outDir, { recursive: true });

const rows: { preset: string; final: HierarchyStats; elapsedMs: number }[] = [];
const stocks = new Map<string, MonomerRecipe[]>();

for (const id of presetIds) {
  const preset = presetById(id);
  const t0 = performance.now();
  const world = new AllostericWorld({ ...preset.config, seed });
  const frames: { width: number; height: number; rgba: Uint8Array }[] = [];
  let prev = 0;
  for (const target of snaps) {
    world.stepMany(target - prev);
    prev = target;
    frames.push(renderFrameRgba(world, 4, { ...DEFAULT_VIEW, colorMode: mode === "evolve" ? "geometry" : "tiers" }));
  }
  const elapsedMs = performance.now() - t0;
  const final = measureWorld(world);
  rows.push({ preset: preset.id, final, elapsedMs });
  stocks.set(preset.id, world.sampleRecipes(320));

  const sheet = composeSheet(frames, 2);
  writeFileSync(join(outDir, `${preset.id}-seed${seed}.png`), encodePng(sheet.width, sheet.height, sheet.rgba));
  const hiTier = renderFrameRgba(world, 6, { ...DEFAULT_VIEW, colorMode: "tiers" });
  writeFileSync(join(outDir, `${preset.id}-tiers-seed${seed}.png`), encodePng(hiTier.width, hiTier.height, hiTier.rgba));
  if (mode === "evolve") {
    const hiGeom = renderFrameRgba(world, 6, { ...DEFAULT_VIEW, colorMode: "geometry" });
    writeFileSync(join(outDir, `${preset.id}-geom-seed${seed}.png`), encodePng(hiGeom.width, hiGeom.height, hiGeom.rgba));
  }
}

console.log(`\nAllosteric Reef (${mode}) · seed=${seed}, steps=${steps} (founder: arc=${FOUNDER_RECIPE.arcDeg}°, cap=${FOUNDER_RECIPE.capDeg}°, mix=${FOUNDER_RECIPE.mixArc}/${FOUNDER_RECIPE.mixJoint}/${100 - FOUNDER_RECIPE.mixArc - FOUNDER_RECIPE.mixJoint}%)`);
console.log(
  "preset".padEnd(15),
  "pop".padStart(5),
  "rings".padStart(6),
  "L2".padStart(4),
  "L3".padStart(4),
  "mInL3".padStart(6),
  "maxR".padStart(5),
  "xT3".padStart(4),
  "shed".padStart(5),
  "gel".padStart(5),
  "L4".padStart(4),
  "rInL4".padStart(6),
  "xT4".padStart(4),
  "b/d".padStart(11),
  "gen".padStart(5),
  "arcDeg".padStart(9),
  "capDeg".padStart(7),
  "A/J/C%".padStart(11),
  "anch".padStart(5),
  "res".padStart(4),
  "ms/s".padStart(6),
);
for (const r of rows) {
  const m = r.final;
  const bd = `${m.births}/${m.deaths}`;
  const arc = `${m.meanArcDeg.toFixed(1)}±${m.stdArcDeg.toFixed(1)}`;
  const mix = `${m.meanMixArc.toFixed(0)}/${m.meanMixJoint.toFixed(0)}/${m.meanMixCap.toFixed(0)}`;
  console.log(
    r.preset.padEnd(15),
    String(m.activeParticles).padStart(5),
    String(m.l1ClosedRings).padStart(6),
    String(m.l2Modules).padStart(4),
    String(m.l3Reefs).padStart(4),
    String(m.modulesInL3).padStart(6),
    String(m.largestReefModules).padStart(5),
    String(m.interModuleT3Bonds).padStart(4),
    String(m.shedEvents).padStart(5),
    m.gelFraction.toFixed(2).padStart(5),
    String(m.l4Colonies).padStart(4),
    String(m.reefsInL4).padStart(6),
    String(m.interReefT4Bonds).padStart(4),
    bd.padStart(11),
    m.meanGeneration.toFixed(1).padStart(5),
    arc.padStart(9),
    m.meanCapDeg.toFixed(1).padStart(7),
    mix.padStart(11),
    String(m.anchoredCaps).padStart(5),
    String(m.matterResidual).padStart(4),
    (r.elapsedMs / steps).toFixed(2).padStart(6),
  );
}

let contestSummary: Record<string, unknown> | undefined;
if (mode === "evolve") {
  const contestSeeds = [101, 102, 103];
  const contestSteps = 4000;
  const evolveStock = stocks.get("evolve") ?? [];
  const neutralStock = stocks.get("neutral") ?? [];
  const baseCfg = presetById("evolve").config;
  const evRes = runContest(evolveStock, baseCfg, contestSeeds, contestSteps);
  const nuRes = runContest(neutralStock, baseCfg, contestSeeds, contestSteps);
  contestSummary = { contestSeeds, contestSteps, evolveVsFounder: evRes, neutralVsFounder: nuRes };
  console.log(`\nHead-to-head mutation-off contest (${contestSteps} steps, seeds ${contestSeeds.join(",")}):`);
  console.log(
    `  evolve  vs founder: mean share = ${(evRes.meanShare * 100).toFixed(1)}% [${evRes.shares.map((s) => `${(s * 100).toFixed(0)}%`).join(", ")}] · anchored share = ${(evRes.meanL3Share * 100).toFixed(1)}%`,
  );
  console.log(
    `  neutral vs founder: mean share = ${(nuRes.meanShare * 100).toFixed(1)}% [${nuRes.shares.map((s) => `${(s * 100).toFixed(0)}%`).join(", ")}] · anchored share = ${(nuRes.meanL3Share * 100).toFixed(1)}%`,
  );
}

writeFileSync(join(outDir, `summary-seed${seed}.json`), JSON.stringify({ rows, contestSummary }, null, 2));
console.log(`\nWrote PNG contact sheets + JSON to ${outDir}`);
