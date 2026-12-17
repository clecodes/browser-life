/**
 * Stage 3: Bit-Exact Integer/Fixed-Point WGSL Compute Shaders for Uncapped Modular
 * Cassette Genomes, Matter-Paying Gene Pool, Inducible Phage Sensing, Reef Solid Phase,
 * and Phage Transduction.
 *
 * Line-for-line WGSL twin of `CassetteKernelRef` in `cassette-kernel.ts`.
 * - ZERO floating-point arithmetic, ZERO atomics.
 * - Uses only 4 storage buffers (stepBuf, state, state2, scratch).
 * - Packed state layout (27N u32 words):
 *     A[0..N), F[N..2N), W[2N..8N), P[8N..14N), R[14N..15N), G[15N..21N), PT[21N..27N)
 */

export const CASSETTE_WG = 64;

export const CASSETTE_SHADER_WGSL = /* wgsl */ `
const SLOTS: u32 = 6u;
const CASSETTES: u32 = 8u;
const MAX_COPIES: u32 = 3u;
const SCALE: u32 = 1024u;

struct Params {
  width: u32,
  height: u32,
  seed: u32,
  bulkBQ16: u32,
  kappa6Q16: u32,
  chiQ16: u32,
  mobQ16: u32,
  diffWQ16: u32,
  noiseQ8: u32,
  diffFQ16: u32,
  diffAQ16: u32,
  kLightQ16: u32,
  kSynBaseQ16: u32,
  kDegBaseQ16: u32,
  mutMotifU32: u32,
  coreMinInt: u32,
  kInfectQ16: u32,
  neutralPhage: u32,
  phageYieldQ16: u32,
  diffPQ16: u32,
  kDecayPQ16: u32,
  mutPhageU32: u32,
  kGeneCostQ16: u32,
  kDegMinQ16: u32,
  kSynBonusQ16: u32,
  kCalcifyUnitQ16: u32,
  kBoreUnitQ16: u32,
  kWeatherQ16: u32,
  rCap: u32,
  reefPhageGateK: u32,
  reefInfectGateK: u32,
  reefLightShadeQ16: u32,
  shieldGateK: u32,
  kShieldSynTaxQ16: u32,
  kSenseCostQ16: u32,
  senseThresh: u32,
  pInduceSwitchU32: u32,
  switchEnabled: u32,
  kRepairBonusQ16: u32,
  kRepairSynTaxQ16: u32,
  kHarvestBonusQ16: u32,
  mutGeneU32: u32,
  pPackageU32: u32,
  pTransduceU32: u32,
  compMult: u32,
  maxGenomeLen: u32,
  reefEnabled: u32,
  _pad0: u32,
};

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read_write> stepBuf: array<u32>;
@group(0) @binding(2) var<storage, read_write> state: array<u32>;
@group(0) @binding(3) var<storage, read_write> state2: array<u32>;
@group(0) @binding(4) var<storage, read_write> scratch: array<i32>;

fn hash32(seed: u32, step: u32, tile: u32, ch: u32) -> u32 {
  var h: u32 = seed ^ (step * 0x9e3779b1u) ^ (tile * 0x85ebca6bu) ^ (ch * 0xc2b2ae35u);
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}

fn mulStochQ16(val: u32, rateQ16: u32, rnd: u32) -> u32 {
  let hi: u32 = (val >> 16u) * rateQ16;
  let lo: u32 = (val & 0xffffu) * rateQ16 + (rnd & 0xffffu);
  return hi + (lo >> 16u);
}

fn diffOut(val: u32, rateQ16: u32, rnd: u32) -> u32 {
  if (val == 0u || rateQ16 == 0u) { return 0u; }
  var out: u32 = mulStochQ16(val, rateQ16, rnd);
  if (out > val) { out = val; }
  return out;
}

fn diffSend(val: u32, rateQ16: u32, rnd: u32, dir: u32) -> u32 {
  if (val == 0u || rateQ16 == 0u) { return 0u; }
  var out: u32 = mulStochQ16(val, rateQ16, rnd);
  if (out > val) { out = val; }
  if (out == 0u) { return 0u; }
  let q: u32 = out >> 2u;
  let rem: u32 = out & 3u;
  var extra: u32 = 0u;
  if (rem == 1u) {
    if (((rnd >> 16u) & 3u) == dir) { extra = 1u; }
  } else if (rem == 2u) {
    let pairIdx: u32 = (rnd >> 16u) % 6u;
    var a: u32 = 2u;
    var b: u32 = 3u;
    if (pairIdx < 3u) {
      a = 0u;
      b = pairIdx + 1u;
    } else if (pairIdx < 5u) {
      a = 1u;
      b = pairIdx - 1u;
    }
    if (dir == a || dir == b) { extra = 1u; }
  } else if (rem == 3u) {
    if (((rnd >> 16u) & 3u) != dir) { extra = 1u; }
  }
  return q + extra;
}

fn cassetteLength(g: u32) -> u32 {
  var len: u32 = 0u;
  for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
    len = len + ((g >> (c * 4u)) & 3u);
  }
  return len;
}

fn isCassetteAllowed(c: u32) -> bool {
  if (c == 4u && params.switchEnabled == 0u) { return false; }
  if ((c == 1u || c == 2u) && params.reefEnabled == 0u) { return false; }
  return true;
}

fn mutateGenome(g: u32, op: u32, r1: u32, r2: u32) -> u32 {
  let len: u32 = cassetteLength(g);
  if (op == 0u) {
    if (len >= params.maxGenomeLen) { return g; }
    var eligCount: u32 = 0u;
    for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
      if (isCassetteAllowed(c) && ((g >> (c * 4u)) & 3u) < MAX_COPIES) {
        eligCount = eligCount + 1u;
      }
    }
    if (eligCount == 0u) { return g; }
    let pick: u32 = r1 % eligCount;
    var seen: u32 = 0u;
    for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
      let cnt: u32 = (g >> (c * 4u)) & 3u;
      if (isCassetteAllowed(c) && cnt < MAX_COPIES) {
        if (seen == pick) {
          let sh: u32 = c * 4u;
          return (g & ~(0xfu << sh)) | ((cnt + 1u) << sh);
        }
        seen = seen + 1u;
      }
    }
    return g;
  } else if (op == 1u) {
    if (len <= 1u) { return g; }
    var presCount: u32 = 0u;
    for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
      if (((g >> (c * 4u)) & 3u) > 0u) { presCount = presCount + 1u; }
    }
    if (presCount == 0u) { return g; }
    let pick: u32 = r1 % presCount;
    var seen: u32 = 0u;
    for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
      let cnt: u32 = (g >> (c * 4u)) & 3u;
      if (cnt > 0u) {
        if (seen == pick) {
          let sh: u32 = c * 4u;
          return (g & ~(0xfu << sh)) | ((cnt - 1u) << sh);
        }
        seen = seen + 1u;
      }
    }
    return g;
  } else {
    if (len == 0u) { return g; }
    var presCount: u32 = 0u;
    for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
      if (((g >> (c * 4u)) & 3u) > 0u) { presCount = presCount + 1u; }
    }
    if (presCount == 0u) { return g; }
    let pick1: u32 = r1 % presCount;
    var c1: u32 = 99u;
    var seen: u32 = 0u;
    for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
      if (((g >> (c * 4u)) & 3u) > 0u) {
        if (seen == pick1) { c1 = c; break; }
        seen = seen + 1u;
      }
    }
    if (c1 >= CASSETTES) { return g; }
    var eligCount: u32 = 0u;
    for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
      if (c != c1 && isCassetteAllowed(c) && ((g >> (c * 4u)) & 3u) < MAX_COPIES) {
        eligCount = eligCount + 1u;
      }
    }
    if (eligCount == 0u) { return g; }
    let pick2: u32 = r2 % eligCount;
    seen = 0u;
    for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
      let cnt2: u32 = (g >> (c * 4u)) & 3u;
      if (c != c1 && isCassetteAllowed(c) && cnt2 < MAX_COPIES) {
        if (seen == pick2) {
          let cnt1: u32 = (g >> (c1 * 4u)) & 3u;
          let s1: u32 = c1 * 4u;
          let s2: u32 = c * 4u;
          var out: u32 = (g & ~(0xfu << s1)) | ((cnt1 - 1u) << s1);
          out = (out & ~(0xfu << s2)) | ((cnt2 + 1u) << s2);
          return out;
        }
        seen = seen + 1u;
      }
    }
    return g;
  }
}

fn insertCassette(g: u32, cIdx: u32) -> u32 {
  if (cIdx >= CASSETTES || !isCassetteAllowed(cIdx)) { return g; }
  if (cassetteLength(g) >= params.maxGenomeLen) { return g; }
  let sh: u32 = cIdx * 4u;
  let cnt: u32 = (g >> sh) & 3u;
  if (cnt >= MAX_COPIES) { return g; }
  return (g & ~(0xfu << sh)) | ((cnt + 1u) << sh);
}

fn effDiffPQ16(tile: u32, offR: u32) -> u32 {
  if (params.reefEnabled == 0u || params.reefPhageGateK == 0u) {
    return params.diffPQ16;
  }
  let rCapGate: u32 = min(state[offR + tile], 0xffffffu);
  return (params.diffPQ16 * params.reefPhageGateK) / (params.reefPhageGateK + rCapGate);
}

@compute @workgroup_size(1)
fn pass0_tick() {
  stepBuf[0] = stepBuf[0] + 1u;
}

@compute @workgroup_size(${CASSETTE_WG})
fn pass1_chem(@builtin(global_invocation_id) gid: vec3<u32>) {
  let N: u32 = params.width * params.height;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let offF: u32 = N;
  let offW: u32 = 2u * N;
  let offP: u32 = 8u * N;
  let offR: u32 = 14u * N;
  let offG: u32 = 15u * N;
  let offPT: u32 = 21u * N;
  let step: u32 = stepBuf[0];
  let seed: u32 = params.seed;
  let base: u32 = i * SLOTS;
  var a: u32 = state[i];
  var f: u32 = state[offF + i];
  var r: u32 = state[offR + i];

  var wSum: u32 = 0u;
  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
    wSum = wSum + state[offW + base + s];
  }
  var rShade: u32 = 0u;
  if (params.reefEnabled != 0u && params.reefLightShadeQ16 > 0u && r > 0u) {
    rShade = (min(r, 4096u) * params.reefLightShadeQ16) >> 16u;
  }
  let occ: u32 = wSum + rShade;
  var solvQ10: u32 = 0u;
  if (occ < SCALE) { solvQ10 = SCALE - occ; }

  // 1a. Light
  if (a > 0u && params.kLightQ16 > 0u && solvQ10 > 0u) {
    let lightRateQ16: u32 = (params.kLightQ16 * solvQ10) >> 10u;
    var dAF: u32 = mulStochQ16(a, lightRateQ16, hash32(seed, step, i, 10u));
    if (dAF > a) { dAF = a; }
    a = a - dAF;
    f = f + dAF;
  }

  // 1b. Modular cassette hydrolysis & synthesis
  let f0: u32 = f;
  var synDem: array<u32, 6>;
  var demSum: u32 = 0u;
  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
    synDem[s] = 0u;
    var wm: u32 = state[offW + base + s];
    if (wm == 0u) {
      state[offG + base + s] = 0u;
      continue;
    }
    let g: u32 = state[offG + base + s];
    let n0: u32 = g & 3u;
    let n3: u32 = (g >> 12u) & 3u;
    let n4: u32 = (g >> 16u) & 3u;
    let n5: u32 = (g >> 20u) & 3u;
    let n6: u32 = (g >> 24u) & 3u;
    let len: u32 = cassetteLength(g);

    let degRaw: u32 = params.kDegBaseQ16 + len * params.kGeneCostQ16 + n4 * params.kSenseCostQ16;
    let repSub: u32 = n5 * params.kRepairBonusQ16;
    var kDegEff: u32 = 0u;
    if (degRaw > repSub) { kDegEff = degRaw - repSub; }
    if (kDegEff < params.kDegMinQ16) { kDegEff = params.kDegMinQ16; }
    if (kDegEff > 65536u) { kDegEff = 65536u; }

    var dWA: u32 = mulStochQ16(wm, kDegEff, hash32(seed, step, i, 20u + s));
    if (dWA > wm) { dWA = wm; }
    wm = wm - dWA;
    a = a + dWA;
    state[offW + base + s] = wm;

    if (f0 > 0u) {
      let wm0: u32 = wm + dWA;
      var c: u32 = wm0;
      if (c > 1536u) { c = 1536u; }
      let c2Q10: u32 = (c * c) >> 10u;
      var synRaw: u32 = params.kSynBaseQ16 + n0 * params.kSynBonusQ16;
      if (f0 < 256u && n6 > 0u) {
        synRaw = synRaw + n6 * params.kHarvestBonusQ16;
      }
      let synTax: u32 = n3 * params.kShieldSynTaxQ16 + n5 * params.kRepairSynTaxQ16;
      var kSynEff: u32 = 0u;
      if (synRaw > synTax) { kSynEff = min(synRaw - synTax, 655360u); }
      var clampedRate: u32 = (kSynEff * c2Q10) >> 10u;
      if (clampedRate > 65536u) { clampedRate = 65536u; }
      var f0Clamped: u32 = f0;
      if (f0Clamped > 0xffffu) { f0Clamped = 0xffffu; }
      let demQ8: u32 = (f0Clamped * clampedRate) >> 8u;
      synDem[s] = demQ8;
      demSum = demSum + demQ8;
    }
  }

  if (demSum > 0u && f0 > 0u) {
    var f0Clamped: u32 = f0;
    if (f0Clamped > 0xffffu) { f0Clamped = 0xffffu; }
    let f0Q8: u32 = f0Clamped << 8u;
    var fLeft: u32 = f0;
    let m0: u32 = hash32(seed, step, i, 35u) % SLOTS;
    for (var off: u32 = 0u; off < SLOTS; off = off + 1u) {
      if (fLeft == 0u) { break; }
      let s: u32 = (m0 + off) % SLOTS;
      let dem: u32 = synDem[s];
      if (dem == 0u) { continue; }
      var effQ8: u32 = dem;
      if (demSum > f0Q8) {
        let num: u32 = f0Q8 >> 8u;
        var den: u32 = demSum >> 8u;
        if (den == 0u) { den = 1u; }
        var scaleQ16: u32 = (num << 16u) / den;
        if (scaleQ16 > 65536u) { scaleQ16 = 65536u; }
        effQ8 = mulStochQ16(dem, scaleQ16, 0u);
      }
      let rnd: u32 = hash32(seed, step, i, 40u + s) & 0xffu;
      var dFW: u32 = (effQ8 + rnd) >> 8u;
      if (dFW > fLeft) { dFW = fLeft; }
      fLeft = fLeft - dFW;
      f = f - dFW;
      state[offW + base + s] = state[offW + base + s] + dFW;
    }
  }
  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
    if (state[offW + base + s] == 0u) { state[offG + base + s] = 0u; }
  }

  // 1b2-1b4. Reef calcification (CALC=1), boring (BORE=2), weathering
  if (params.reefEnabled != 0u) {
    let mStart: u32 = hash32(seed, step, i, 505u) % SLOTS;
    for (var off: u32 = 0u; off < SLOTS; off = off + 1u) {
      if (r >= params.rCap) { break; }
      let s: u32 = (mStart + off) % SLOTS;
      let wm: u32 = state[offW + base + s];
      if (wm == 0u) { continue; }
      let n1: u32 = (state[offG + base + s] >> 4u) & 3u;
      if (n1 == 0u) { continue; }
      let kCalc: u32 = min(n1 * params.kCalcifyUnitQ16, 65536u);
      var dWR: u32 = mulStochQ16(wm, kCalc, hash32(seed, step, i, 500u + s));
      let headroom: u32 = params.rCap - r;
      if (dWR > wm) { dWR = wm; }
      if (dWR > headroom) { dWR = headroom; }
      if (dWR > 0u) {
        let wNext: u32 = wm - dWR;
        state[offW + base + s] = wNext;
        if (wNext == 0u) { state[offG + base + s] = 0u; }
        r = r + dWR;
      }
    }

    if (r > 0u) {
      var boreRateQ16: u32 = 0u;
      for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
        let wm: u32 = state[offW + base + s];
        if (wm == 0u) { continue; }
        let n2: u32 = (state[offG + base + s] >> 8u) & 3u;
        if (n2 == 0u) { continue; }
        let kB: u32 = min(n2 * params.kBoreUnitQ16, 262144u);
        let wmCap: u32 = min(wm, 1536u);
        boreRateQ16 = boreRateQ16 + ((kB * wmCap) >> 10u);
      }
      if (boreRateQ16 > 0u) {
        let boreClamped: u32 = min(boreRateQ16, 65536u);
        var dRF: u32 = mulStochQ16(r, boreClamped, hash32(seed, step, i, 510u));
        if (dRF > r) { dRF = r; }
        r = r - dRF;
        f = f + dRF;
      }
    }

    if (r > 0u && params.kWeatherQ16 > 0u) {
      var dRA: u32 = mulStochQ16(r, params.kWeatherQ16, hash32(seed, step, i, 511u));
      if (dRA > r) { dRA = r; }
      r = r - dRA;
      a = a + dRA;
    }
  }

  // 1c. Phage infection + SHIELD / Reef attenuation + Cassette packaging into PT
  if (params.kInfectQ16 > 0u) {
    var pTotNeutral: u32 = 0u;
    if (params.neutralPhage != 0u) {
      for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
        pTotNeutral = pTotNeutral + state[offP + base + s];
      }
    }
    for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
      let wm: u32 = state[offW + base + s];
      var pDens: u32 = state[offP + base + s];
      var targetP: u32 = s;
      if (params.neutralPhage != 0u) {
        pDens = pTotNeutral;
        targetP = 0u;
      }
      if (wm == 0u || pDens == 0u) { continue; }
      let pCap: u32 = min(pDens, 4096u);
      var rateQ16: u32 = (params.kInfectQ16 * pCap) >> 10u;
      if (rateQ16 > 62259u) { rateQ16 = 62259u; }
      if (params.reefEnabled != 0u && params.reefInfectGateK > 0u && r > 0u) {
        rateQ16 = (rateQ16 * params.reefInfectGateK) / (params.reefInfectGateK + min(r, 0xffffffu));
      }
      let g: u32 = state[offG + base + s];
      let n3: u32 = (g >> 12u) & 3u;
      if (n3 > 0u && params.shieldGateK > 0u) {
        rateQ16 = (rateQ16 * params.shieldGateK) / (params.shieldGateK + (n3 << 8u));
      }
      var d: u32 = mulStochQ16(wm, rateQ16, hash32(seed, step, i, 400u + s));
      if (d > wm) { d = wm; }
      if (d > 0u) {
        var dP: u32 = mulStochQ16(d, params.phageYieldQ16, hash32(seed, step, i, 410u + s));
        if (dP > d) { dP = d; }
        let dA: u32 = d - dP;
        let wNext: u32 = wm - d;
        state[offW + base + s] = wNext;
        state[offP + base + targetP] = state[offP + base + targetP] + dP;
        a = a + dA;
        if (dP > 0u && params.pPackageU32 > 0u && g != 0u && hash32(seed, step, i, 540u + s) < params.pPackageU32) {
          var pres: u32 = 0u;
          for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
            if (((g >> (c * 4u)) & 3u) > 0u) { pres = pres + 1u; }
          }
          if (pres > 0u) {
            let pick: u32 = hash32(seed, step, i, 550u + s) % pres;
            var seen: u32 = 0u;
            for (var c: u32 = 0u; c < CASSETTES; c = c + 1u) {
              if (((g >> (c * 4u)) & 3u) > 0u) {
                if (seen == pick) {
                  state[offPT + base + targetP] = c + 1u;
                  break;
                }
                seen = seen + 1u;
              }
            }
          }
        }
        if (wNext == 0u) { state[offG + base + s] = 0u; }
      }
    }
  }

  // 1d. Phage decay
  if (params.kDecayPQ16 > 0u) {
    for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
      let pm: u32 = state[offP + base + s];
      if (pm == 0u) {
        state[offPT + base + s] = 0u;
        continue;
      }
      var dec: u32 = mulStochQ16(pm, params.kDecayPQ16, hash32(seed, step, i, 420u + s));
      if (dec > pm) { dec = pm; }
      if (dec > 0u) {
        let pNext: u32 = pm - dec;
        state[offP + base + s] = pNext;
        if (pNext == 0u) { state[offPT + base + s] = 0u; }
        a = a + dec;
      }
    }
  }

  // 1e. Prophage emergence
  if (params.mutPhageU32 > 0u && hash32(seed, step, i, 430u) < params.mutPhageU32) {
    var domM: i32 = -1;
    var domW: u32 = 0u;
    for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
      let wm: u32 = state[offW + base + s];
      if (wm > domW) { domW = wm; domM = i32(s); }
    }
    if (domM >= 0 && domW >= 10u) {
      var targetM: u32 = 0u;
      if (params.neutralPhage == 0u) {
        targetM = hash32(seed, step, i, 431u) % SLOTS;
      }
      var q: u32 = 5u;
      if (domW < 5u) { q = domW; }
      state[offW + base + u32(domM)] = domW - q;
      state[offP + base + targetM] = state[offP + base + targetM] + q;
    }
  }

  state[i] = a;
  state[offF + i] = f;
  state[offR + i] = r;
}

@compute @workgroup_size(${CASSETTE_WG})
fn pass2_mu(@builtin(global_invocation_id) gid: vec3<u32>) {
  let width: u32 = params.width;
  let height: u32 = params.height;
  let N: u32 = width * height;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let offW: u32 = 2u * N;
  let x: u32 = i % width;
  let y: u32 = i / width;
  let xL: u32 = select(width - 1u, x - 1u, x > 0u);
  let xR: u32 = select(0u, x + 1u, x + 1u < width);
  let yU: u32 = select(height - 1u, y - 1u, y > 0u) * width;
  let y0: u32 = y * width;
  let yD: u32 = select(0u, y + 1u, y + 1u < height) * width;
  let base: u32 = i * SLOTS;

  var wTot: u32 = 0u;
  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) { wTot = wTot + state[offW + base + s]; }

  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
    let wm: u32 = state[offW + base + s];
    let c: i32 = i32(min(wm, 2048u));
    let cOther: i32 = i32(min(wTot - wm, 4096u));

    let wmCap: i32 = i32(min(wm, 4096u));
    let card: i32 = i32(
      min(state[offW + (y0 + xR) * SLOTS + s], 4096u) +
      min(state[offW + (y0 + xL) * SLOTS + s], 4096u) +
      min(state[offW + (yD + x) * SLOTS + s], 4096u) +
      min(state[offW + (yU + x) * SLOTS + s], 4096u)
    );
    let diag: i32 = i32(
      min(state[offW + (yU + xL) * SLOTS + s], 4096u) +
      min(state[offW + (yU + xR) * SLOTS + s], 4096u) +
      min(state[offW + (yD + xL) * SLOTS + s], 4096u) +
      min(state[offW + (yD + xR) * SLOTS + s], 4096u)
    );
    let lap9Raw: i32 = (4 * card + diag) - 20 * wmCap;
    let lapClamped: i32 = clamp(lap9Raw, -65536, 65536);
    let lapTerm: i32 = (i32(params.kappa6Q16) * lapClamped) >> 16u;

    let t1: i32 = (c * (1024 - c)) >> 10u;
    let t2: i32 = (t1 * (1024 - 2 * c)) >> 10u;
    var pack: i32 = 0;
    if (c > 1024) { pack = 2 * (c - 1024); }
    let bulkTerm: i32 = (i32(params.bulkBQ16) * (t2 + pack)) >> 16u;
    let chiTerm: i32 = (i32(params.chiQ16) * cOther) >> 16u;

    scratch[base + s] = bulkTerm + chiTerm - lapTerm;
  }
}

@compute @workgroup_size(${CASSETTE_WG})
fn pass3_flux(@builtin(global_invocation_id) gid: vec3<u32>) {
  let width: u32 = params.width;
  let height: u32 = params.height;
  let N: u32 = width * height;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let offW: u32 = 2u * N;
  let offJE: u32 = 6u * N;
  let offJS: u32 = 12u * N;
  let step: u32 = stepBuf[0];
  let seed: u32 = params.seed;
  let x: u32 = i % width;
  let y: u32 = i / width;
  let xR: u32 = select(0u, x + 1u, x + 1u < width);
  let yD: u32 = select(0u, y + 1u, y + 1u < height) * width;
  let iE: u32 = y * width + xR;
  let iS: u32 = yD + x;
  let base: u32 = i * SLOTS;
  let baseE: u32 = iE * SLOTS;
  let baseS: u32 = iS * SLOTS;

  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
    let wi: u32 = state[offW + base + s];
    let mui: i32 = scratch[base + s];

    // East edge
    {
      let we: u32 = state[offW + baseE + s];
      let r: u32 = hash32(seed, step, i, 100u + s * 2u);
      let nSigned: i32 = i32(r >> 16u) - 32768;
      var noiseQ16: i32 = 0;
      if (params.noiseQ8 > 0u) { noiseQ16 = (nSigned * i32(params.noiseQ8)) >> 8u; }
      let dMu: i32 = clamp(mui - scratch[baseE + s], -65535, 65535);
      let dW: i32 = i32(wi) - i32(we);
      let diffHi: i32 = i32(params.diffWQ16) * (dW >> 16u);
      let diffLo: i32 = i32(params.diffWQ16) * (dW & 0xffff);
      let rawQ16: i32 = i32(params.mobQ16) * dMu + diffLo + noiseQ16 + i32(r & 0xffffu);
      var j: i32 = diffHi + (rawQ16 >> 16u);
      j = clamp(j, -i32(we >> 2u), i32(wi >> 2u));
      scratch[offJE + base + s] = j;
    }

    // South edge
    {
      let ws: u32 = state[offW + baseS + s];
      let r: u32 = hash32(seed, step, i, 101u + s * 2u);
      let nSigned: i32 = i32(r >> 16u) - 32768;
      var noiseQ16: i32 = 0;
      if (params.noiseQ8 > 0u) { noiseQ16 = (nSigned * i32(params.noiseQ8)) >> 8u; }
      let dMu: i32 = clamp(mui - scratch[baseS + s], -65535, 65535);
      let dW: i32 = i32(wi) - i32(ws);
      let diffHi: i32 = i32(params.diffWQ16) * (dW >> 16u);
      let diffLo: i32 = i32(params.diffWQ16) * (dW & 0xffff);
      let rawQ16: i32 = i32(params.mobQ16) * dMu + diffLo + noiseQ16 + i32(r & 0xffffu);
      var j: i32 = diffHi + (rawQ16 >> 16u);
      j = clamp(j, -i32(ws >> 2u), i32(wi >> 2u));
      scratch[offJS + base + s] = j;
    }
  }
}

@compute @workgroup_size(${CASSETTE_WG})
fn pass4_apply_diff(@builtin(global_invocation_id) gid: vec3<u32>) {
  let width: u32 = params.width;
  let height: u32 = params.height;
  let N: u32 = width * height;
  let i: u32 = gid.x;
  if (i >= N) { return; }

  let offF: u32 = N;
  let offW: u32 = 2u * N;
  let offP: u32 = 8u * N;
  let offR: u32 = 14u * N;
  let offG: u32 = 15u * N;
  let offPT: u32 = 21u * N;
  let offJE: u32 = 6u * N;
  let offJS: u32 = 12u * N;
  let step: u32 = stepBuf[0];
  let seed: u32 = params.seed;
  let x: u32 = i % width;
  let y: u32 = i / width;
  let xL: u32 = select(width - 1u, x - 1u, x > 0u);
  let xR: u32 = select(0u, x + 1u, x + 1u < width);
  let yU: u32 = select(height - 1u, y - 1u, y > 0u) * width;
  let y0: u32 = y * width;
  let yD: u32 = select(0u, y + 1u, y + 1u < height) * width;
  let iE: u32 = y0 + xR;
  let iW: u32 = y0 + xL;
  let iS: u32 = yD + x;
  let iN: u32 = yU + x;
  let base: u32 = i * SLOTS;

  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
    let w0: u32 = state[offW + base + s];
    let jFromW: i32 = scratch[offJE + iW * SLOTS + s];
    let jToE: i32 = scratch[offJE + base + s];
    let jFromN: i32 = scratch[offJS + iN * SLOTS + s];
    let jToS: i32 = scratch[offJS + base + s];
    let wNew: u32 = u32(i32(w0) + jFromW - jToE + jFromN - jToS);
    state2[offW + base + s] = wNew;

    if (wNew == 0u) {
      state2[offG + base + s] = 0u;
    } else {
      let outE: u32 = u32(max(jToE, 0));
      let outS: u32 = u32(max(jToS, 0));
      let outW: u32 = u32(max(-jFromW, 0));
      let outN: u32 = u32(max(-jFromN, 0));
      let wSelf: u32 = w0 - outE - outS - outW - outN;
      let inW: u32 = u32(max(jFromW, 0));
      let inE: u32 = u32(max(-jToE, 0));
      let inN: u32 = u32(max(jFromN, 0));
      let inS: u32 = u32(max(-jToS, 0));

      var bestMass: u32 = wSelf;
      var bestG: u32 = state[offG + base + s];
      if (inW > bestMass) { bestMass = inW; bestG = state[offG + iW * SLOTS + s]; }
      if (inE > bestMass) { bestMass = inE; bestG = state[offG + iE * SLOTS + s]; }
      if (inN > bestMass) { bestMass = inN; bestG = state[offG + iN * SLOTS + s]; }
      if (inS > bestMass) { bestMass = inS; bestG = state[offG + iS * SLOTS + s]; }
      state2[offG + base + s] = bestG;
    }
  }

  state2[offR + i] = state[offR + i];

  // F diffusion
  {
    let f0: u32 = state[offF + i];
    let outF: u32 = diffOut(f0, params.diffFQ16, hash32(seed, step, i, 200u));
    let inW: u32 = diffSend(state[offF + iW], params.diffFQ16, hash32(seed, step, iW, 200u), 0u);
    let inE: u32 = diffSend(state[offF + iE], params.diffFQ16, hash32(seed, step, iE, 200u), 1u);
    let inN: u32 = diffSend(state[offF + iN], params.diffFQ16, hash32(seed, step, iN, 200u), 2u);
    let inS: u32 = diffSend(state[offF + iS], params.diffFQ16, hash32(seed, step, iS, 200u), 3u);
    state2[offF + i] = f0 - outF + inW + inE + inN + inS;
  }

  // A diffusion
  {
    let a0: u32 = state[i];
    let outA: u32 = diffOut(a0, params.diffAQ16, hash32(seed, step, i, 201u));
    let inW: u32 = diffSend(state[iW], params.diffAQ16, hash32(seed, step, iW, 201u), 0u);
    let inE: u32 = diffSend(state[iE], params.diffAQ16, hash32(seed, step, iE, 201u), 1u);
    let inN: u32 = diffSend(state[iN], params.diffAQ16, hash32(seed, step, iN, 201u), 2u);
    let inS: u32 = diffSend(state[iS], params.diffAQ16, hash32(seed, step, iS, 201u), 3u);
    state2[i] = a0 - outA + inW + inE + inN + inS;
  }

  // P diffusion + majority-donor PT cargo inheritance
  let rPI: u32 = effDiffPQ16(i, offR);
  let rPW: u32 = effDiffPQ16(iW, offR);
  let rPE: u32 = effDiffPQ16(iE, offR);
  let rPN: u32 = effDiffPQ16(iN, offR);
  let rPS: u32 = effDiffPQ16(iS, offR);
  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
    let ch: u32 = 440u + s;
    let p0: u32 = state[offP + base + s];
    let outP: u32 = diffOut(p0, rPI, hash32(seed, step, i, ch));
    let inW: u32 = diffSend(state[offP + iW * SLOTS + s], rPW, hash32(seed, step, iW, ch), 0u);
    let inE: u32 = diffSend(state[offP + iE * SLOTS + s], rPE, hash32(seed, step, iE, ch), 1u);
    let inN: u32 = diffSend(state[offP + iN * SLOTS + s], rPN, hash32(seed, step, iN, ch), 2u);
    let inS: u32 = diffSend(state[offP + iS * SLOTS + s], rPS, hash32(seed, step, iS, ch), 3u);
    let pSelf: u32 = p0 - outP;
    let pNew: u32 = pSelf + inW + inE + inN + inS;
    state2[offP + base + s] = pNew;
    if (pNew == 0u) {
      state2[offPT + base + s] = 0u;
    } else {
      var bestP: u32 = pSelf;
      var bestPT: u32 = state[offPT + base + s];
      if (inW > bestP) { bestP = inW; bestPT = state[offPT + iW * SLOTS + s]; }
      if (inE > bestP) { bestP = inE; bestPT = state[offPT + iE * SLOTS + s]; }
      if (inN > bestP) { bestP = inN; bestPT = state[offPT + iN * SLOTS + s]; }
      if (inS > bestP) { bestP = inS; bestPT = state[offPT + iS * SLOTS + s]; }
      state2[offPT + base + s] = bestPT;
    }
  }
}

@compute @workgroup_size(${CASSETTE_WG})
fn pass5_evolve_copy(@builtin(global_invocation_id) gid: vec3<u32>) {
  let width: u32 = params.width;
  let height: u32 = params.height;
  let N: u32 = width * height;
  let j: u32 = gid.x;
  if (j >= N) { return; }

  let offF: u32 = N;
  let offW: u32 = 2u * N;
  let offP: u32 = 8u * N;
  let offR: u32 = 14u * N;
  let offG: u32 = 15u * N;
  let offPT: u32 = 21u * N;
  let step: u32 = stepBuf[0];
  let seed: u32 = params.seed;
  let jb: u32 = j * SLOTS;

  state[j] = state2[j];
  state[offF + j] = state2[offF + j];
  state[offR + j] = state2[offR + j];
  for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
    state[offW + jb + s] = state2[offW + jb + s];
    state[offP + jb + s] = state2[offP + jb + s];
    state[offG + jb + s] = state2[offG + jb + s];
    state[offPT + jb + s] = state2[offPT + jb + s];
  }

  let x: i32 = i32(j % width);
  let y: i32 = i32(j / width);
  let wi: i32 = i32(width);
  let hi: i32 = i32(height);

  // 5a. Antigen switching (random mutMotif OR inducible SWITCH cassette)
  if (params.mutMotifU32 > 0u || (params.switchEnabled != 0u && params.pInduceSwitchU32 > 0u)) {
    var bestPrio: u32 = 0u;
    var bestIdx: i32 = -1;
    var bestDomM: u32 = 0u;
    var bestNewM: u32 = 0u;

    for (var dy: i32 = -3; dy <= 3; dy = dy + 1) {
      let cy: u32 = u32((((y + dy) % hi) + hi) % hi);
      let row: u32 = cy * width;
      for (var dx: i32 = -3; dx <= 3; dx = dx + 1) {
        if (dx * dx + dy * dy > 9) { continue; }
        let cx: u32 = u32((((x + dx) % wi) + wi) % wi);
        let cIdx: u32 = row + cx;
        let cb: u32 = cIdx * SLOTS;

        var domM: i32 = -1;
        var domW: u32 = 0u;
        for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
          let wm: u32 = state2[offW + cb + s];
          if (wm > domW) { domW = wm; domM = i32(s); }
        }
        if (domM < 0 || domW < params.coreMinInt) { continue; }

        let randHit: bool = params.mutMotifU32 > 0u && hash32(seed, step, cIdx, 310u) < params.mutMotifU32;
        var indHit: bool = false;
        if (!randHit && params.switchEnabled != 0u && params.pInduceSwitchU32 > 0u) {
          let n4: u32 = (state2[offG + cb + u32(domM)] >> 16u) & 3u;
          if (n4 > 0u && state2[offP + cb + u32(domM)] >= params.senseThresh) {
            let indProb: u32 = n4 * params.pInduceSwitchU32;
            if (hash32(seed, step, cIdx, 315u) < indProb) { indHit = true; }
          }
        }
        if (!randHit && !indHit) { continue; }

        let prio: u32 = hash32(seed, step, cIdx, 312u);
        if (bestIdx < 0 || prio > bestPrio || (prio == bestPrio && i32(cIdx) > bestIdx)) {
          bestPrio = prio;
          bestIdx = i32(cIdx);
          bestDomM = u32(domM);
          bestNewM = (u32(domM) + 1u + (hash32(seed, step, cIdx, 311u) % (SLOTS - 1u))) % SLOTS;
        }
      }
    }

    if (bestIdx >= 0) {
      let wm: u32 = state[offW + jb + bestDomM];
      if (wm > 0u) {
        let wDst: u32 = state[offW + jb + bestNewM];
        let gSrc: u32 = state[offG + jb + bestDomM];
        state[offW + jb + bestDomM] = 0u;
        state[offG + jb + bestDomM] = 0u;
        state[offW + jb + bestNewM] = wDst + wm;
        if (wm > wDst || state[offG + jb + bestNewM] == 0u) {
          state[offG + jb + bestNewM] = gSrc;
        }
      }
    }
  }

  // 5b. Vertical cassette mutation (r = 3 coherent patch)
  if (params.mutGeneU32 > 0u) {
    var bestPrio: u32 = 0u;
    var bestIdx: i32 = -1;
    var bestDomM: u32 = 0u;
    var bestOp: u32 = 0u;
    var bestR1: u32 = 0u;
    var bestR2: u32 = 0u;

    for (var dy: i32 = -3; dy <= 3; dy = dy + 1) {
      let cy: u32 = u32((((y + dy) % hi) + hi) % hi);
      let row: u32 = cy * width;
      for (var dx: i32 = -3; dx <= 3; dx = dx + 1) {
        if (dx * dx + dy * dy > 9) { continue; }
        let cx: u32 = u32((((x + dx) % wi) + wi) % wi);
        let cIdx: u32 = row + cx;
        if (hash32(seed, step, cIdx, 610u) >= params.mutGeneU32) { continue; }

        let cb: u32 = cIdx * SLOTS;
        var domM: i32 = -1;
        var domW: u32 = 0u;
        for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
          let wm: u32 = state2[offW + cb + s];
          if (wm > domW) { domW = wm; domM = i32(s); }
        }
        if (domM < 0 || domW < params.coreMinInt || state2[offG + cb + u32(domM)] == 0u) { continue; }

        let prio: u32 = hash32(seed, step, cIdx, 612u);
        if (bestIdx < 0 || prio > bestPrio || (prio == bestPrio && i32(cIdx) > bestIdx)) {
          bestPrio = prio;
          bestIdx = i32(cIdx);
          bestDomM = u32(domM);
          bestOp = hash32(seed, step, cIdx, 613u) % 3u;
          bestR1 = hash32(seed, step, cIdx, 614u);
          bestR2 = hash32(seed, step, cIdx, 615u);
        }
      }
    }

    if (bestIdx >= 0 && state[offW + jb + bestDomM] > 0u && state[offG + jb + bestDomM] != 0u) {
      state[offG + jb + bestDomM] = mutateGenome(state[offG + jb + bestDomM], bestOp, bestR1, bestR2);
    }
  }

  // 5c. Horizontal phage transduction (r = 2 coherent patch)
  if (params.pTransduceU32 > 0u) {
    var bestPrio: u32 = 0u;
    var bestIdx: i32 = -1;
    var bestDomM: u32 = 0u;
    var bestCargo: u32 = 0u;

    for (var dy: i32 = -2; dy <= 2; dy = dy + 1) {
      let cy: u32 = u32((((y + dy) % hi) + hi) % hi);
      let row: u32 = cy * width;
      for (var dx: i32 = -2; dx <= 2; dx = dx + 1) {
        if (dx * dx + dy * dy > 4) { continue; }
        let cx: u32 = u32((((x + dx) % wi) + wi) % wi);
        let cIdx: u32 = row + cx;
        let cb: u32 = cIdx * SLOTS;

        var domM: i32 = -1;
        var domW: u32 = 0u;
        for (var s: u32 = 0u; s < SLOTS; s = s + 1u) {
          let wm: u32 = state2[offW + cb + s];
          if (wm > domW) { domW = wm; domM = i32(s); }
        }
        if (domM < 0 || domW < params.coreMinInt) { continue; }
        if (state2[offP + cb + u32(domM)] == 0u) { continue; }
        let cargo: u32 = state2[offPT + cb + u32(domM)];
        if (cargo == 0u || cargo > CASSETTES) { continue; }

        let n7: u32 = (state2[offG + cb + u32(domM)] >> 28u) & 3u;
        let effProb: u32 = params.pTransduceU32 * (1u + n7 * params.compMult);
        if (hash32(seed, step, cIdx, 620u) >= effProb) { continue; }

        let prio: u32 = hash32(seed, step, cIdx, 622u);
        if (bestIdx < 0 || prio > bestPrio || (prio == bestPrio && i32(cIdx) > bestIdx)) {
          bestPrio = prio;
          bestIdx = i32(cIdx);
          bestDomM = u32(domM);
          bestCargo = cargo;
        }
      }
    }

    if (bestIdx >= 0 && state[offW + jb + bestDomM] > 0u && state[offG + jb + bestDomM] != 0u) {
      state[offG + jb + bestDomM] = insertCassette(state[offG + jb + bestDomM], bestCargo - 1u);
    }
  }
}
`;
