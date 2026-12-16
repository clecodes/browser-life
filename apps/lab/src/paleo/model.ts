import { DAY, H, L, W, popcount8, soaAccelerator } from "../accelerator/model.ts";
import { key } from "../tidepool/water.ts";

export type PaleoMode = "evolve_extinction" | "no_extinction" | "stasis_extinction" | "gradual_cooling";

export const PALEO_DAYS = 300;
export const PALEO_TICKS = PALEO_DAYS * DAY; // 288,000 ticks
export const PRE_IMPACT_DAY = 115;
export const IMPACT_START_DAY = 120;
export const IMPACT_END_DAY = 130;
export const STASIS_DAY = 100;
export const GRADUAL_START_DAY = 60;
export const GRADUAL_END_DAY = 180;

/** Exact integer per-mille solar multiplier: evolve_extinction & gradual_cooling share exact 9,000 per-mille-day deficit! */
export function paleoSunPermille(mode: PaleoMode, tick: number): number {
  const day = Math.floor((tick - 1) / DAY); // 0-indexed day 0..299
  if (mode === "evolve_extinction" || mode === "stasis_extinction") {
    return day >= IMPACT_START_DAY && day < IMPACT_END_DAY ? 100 : 1000;
  }
  if (mode === "gradual_cooling") {
    return day >= GRADUAL_START_DAY && day < GRADUAL_END_DAY ? 925 : 1000;
  }
  return 1000;
}

export function guildOfBody(mass: number, rxPath: number, rxRate: number, toxinKey: number): number {
  const sizeBin = Math.min(3, Math.floor(Math.log2(Math.max(1, mass))) >> 1);
  const chemRole = rxRate === 0 ? 0 : (rxPath % 6) + 1;
  const keyClass = (toxinKey >>> 6) & 3;
  return sizeBin * 28 + chemRole * 4 + keyClass;
}

export interface PaleoCensus {
  day: number;
  pop: number;
  biomass: number;
  maxGeneration: number;
  survivingLineages: number;
  brayCurtisTurnover: number;
  rarefiedDisparity: number;
  rarefiedShadowDisparity: number;
  occupiedGuilds: number;
  novelGuildsPostImpact: number;
}

export interface PaleoOptions {
  mode?: PaleoMode;
  shadowSalt?: number;
}

export function paleo(seed: number, options: PaleoOptions = {}) {
  const mode: PaleoMode = options.mode ?? "evolve_extinction";
  const stasisAt = mode === "stasis_extinction" ? STASIS_DAY * DAY : 0;
  const core = soaAccelerator(seed, {
    mode: "soa_evolve",
    stasisAt,
    maxBodies: 2048,
    shadowSalt: options.shadowSalt,
    sunPermilleFn: (tick) => paleoSunPermille(mode, tick),
  });

  // Observer-only lineage & guild tracking (NEVER read by physics or RNG!)
  const lineageOfId = new Map<number, number>();
  const baselineLineageBiomass = new Map<number, number>();
  let baselineTagged = false;
  const preImpactGuilds = new Set<number>();
  const postImpactGuildWindows = new Map<number, number>();
  const censuses: PaleoCensus[] = [];
  let extinctionDay = -1;

  function updateLineageMap() {
    if (!baselineTagged) return;
    for (let i = 0; i < core.bodyCount; i++) {
      const id = core.bId[i];
      if (!lineageOfId.has(id)) {
        const pid = core.bParent[i];
        const lin = lineageOfId.get(pid) ?? -1;
        lineageOfId.set(id, lin);
      }
    }
  }

  function computeRarefiedDisparity(tick: number): { live: number; shadow: number } {
    const n = core.bodyCount;
    if (n < 2) return { live: 0, shadow: 0 };
    const take = Math.min(64, n);
    // Counter-RNG rarefied sample of N=64 indices without replacement
    const idx = new Int32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    for (let k = 0; k < take; k++) {
      const j = k + (key(seed, tick, 38901 + k) % (n - k));
      const tmp = idx[k]; idx[k] = idx[j]; idx[j] = tmp;
    }
    const variance = (vals: Float64Array) => {
      let m = 0; for (let i = 0; i < take; i++) m += vals[i];
      m /= take;
      let v = 0; for (let i = 0; i < take; i++) { const d = vals[i] - m; v += d * d; }
      return v / take;
    };
    const l0 = new Float64Array(take), l1 = new Float64Array(take), l2 = new Float64Array(take), l3 = new Float64Array(take), l4 = new Float64Array(take);
    const s0 = new Float64Array(take), s1 = new Float64Array(take), s2 = new Float64Array(take), s3 = new Float64Array(take), s4 = new Float64Array(take);
    for (let k = 0; k < take; k++) {
      const i = idx[k];
      l0[k] = Math.log2(Math.max(1, core.bMass[i]));
      l1[k] = core.gRxPath[i] / 2;
      l2[k] = popcount8(core.gToxKey[i]) / 2;
      l3[k] = popcount8(core.gDetKey[i]) / 2;
      l4[k] = core.gRxRate[i];
      s0[k] = Math.log2(Math.max(1, core.shDivM[i]));
      s1[k] = core.shRxPath[i] / 2;
      s2[k] = popcount8(core.shToxKey[i]) / 2;
      s3[k] = popcount8(core.shDetKey[i]) / 2;
      s4[k] = core.shRxRate[i];
    }
    return {
      live: variance(l0) + variance(l1) + variance(l2) + variance(l3) + variance(l4),
      shadow: variance(s0) + variance(s1) + variance(s2) + variance(s3) + variance(s4),
    };
  }

  function recordCensus(day: number) {
    let biomass = 0;
    const curLinBio = new Map<number, number>();
    const curGuildCounts = new Map<number, number>();
    for (let i = 0; i < core.bodyCount; i++) {
      const m = core.bMass[i];
      biomass += m;
      const g = guildOfBody(m, core.gRxPath[i], core.gRxRate[i], core.gToxKey[i]);
      curGuildCounts.set(g, (curGuildCounts.get(g) ?? 0) + 1);
      if (baselineTagged) {
        const lin = lineageOfId.get(core.bId[i]) ?? -1;
        if (lin >= 0) curLinBio.set(lin, (curLinBio.get(lin) ?? 0) + m);
      }
    }

    if (day <= IMPACT_END_DAY) {
      for (const [g, c] of curGuildCounts.entries()) if (c >= 2) preImpactGuilds.add(g);
    } else {
      for (const [g, c] of curGuildCounts.entries()) {
        if (c >= 2 && !preImpactGuilds.has(g)) {
          postImpactGuildWindows.set(g, (postImpactGuildWindows.get(g) ?? 0) + 1);
        }
      }
    }

    let bc = 0;
    if (baselineTagged && baselineLineageBiomass.size > 0) {
      let num = 0, den = 0;
      const allLins = new Set<number>([...baselineLineageBiomass.keys(), ...curLinBio.keys()]);
      for (const lin of allLins) {
        const a = baselineLineageBiomass.get(lin) ?? 0;
        const b = curLinBio.get(lin) ?? 0;
        num += Math.abs(a - b);
        den += a + b;
      }
      bc = den > 0 ? num / den : 1;
    }

    let novelPers = 0;
    for (const c of postImpactGuildWindows.values()) if (c >= 2) novelPers++;

    const disp = computeRarefiedDisparity(core.t);
    censuses.push({
      day,
      pop: core.bodyCount,
      biomass,
      maxGeneration: core.maxGeneration,
      survivingLineages: curLinBio.size,
      brayCurtisTurnover: bc,
      rarefiedDisparity: disp.live,
      rarefiedShadowDisparity: disp.shadow,
      occupiedGuilds: Array.from(curGuildCounts.values()).filter((c) => c >= 2).length,
      novelGuildsPostImpact: novelPers,
    });
  }

  function step() {
    core.step();
    if (core.bodyCount === 0 && extinctionDay < 0) extinctionDay = Math.floor(core.t / DAY);
    // Tag all living Day-115 bodies as lineages (observer-only)
    if (core.t === PRE_IMPACT_DAY * DAY) {
      baselineTagged = true;
      for (let i = 0; i < core.bodyCount; i++) {
        const id = core.bId[i];
        lineageOfId.set(id, id);
        baselineLineageBiomass.set(id, core.bMass[i]);
      }
      recordCensus(PRE_IMPACT_DAY);
    } else if (baselineTagged) {
      updateLineageMap(); // every tick so no unobserved parent can ever drop lineage tags!
    }
    if (core.t === IMPACT_END_DAY * DAY) {
      recordCensus(IMPACT_END_DAY);
    }
    if (core.t === 250 * DAY) {
      recordCensus(250);
    }
    if (core.t > 0 && core.t % (15 * DAY) === 0) {
      const day = core.t / DAY;
      if (day !== PRE_IMPACT_DAY && day !== IMPACT_END_DAY && day !== 250) recordCensus(day);
    }
  }

  return {
    step,
    check: () => core.check(),
    matter: () => core.matter(),
    snapshot: () => core.snapshot(),
    core,
    mode,
    censuses,
    get extinctionDay() { return extinctionDay; },
    get t() { return core.t; },
    get bodyCount() { return core.bodyCount; },
    get totalIncidentPhotons() { return core.totalIncidentPhotons; },
  };
}

export type PaleoWorld = ReturnType<typeof paleo>;
export { DAY, H, L, W };
