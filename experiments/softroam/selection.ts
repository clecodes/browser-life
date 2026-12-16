import {
  foundSoftRoam,
  softPulseDraw,
} from "../../apps/lab/src/softroam/view.ts";
import { rhythm } from "./selection-panel.ts";
import pairs from "./selection-panel.json" with { type: "json" };

const seed = Number(Deno.args[0]),
  coupled = Number(Deno.args[1]),
  swap = Number(Deno.args[2]);
if (
  !Number.isSafeInteger(seed) || ![0, 1].includes(coupled) ||
  ![0, 1].includes(swap)
) throw Error("seed coupled(0/1) swap(0/1)");
const w = foundSoftRoam({
  start: "bodies",
  size: 128,
  founders: 120,
  seed,
  pulse: true,
  pulseMut: 0,
  ...(coupled ? {} : { pulseThrust: 0, pulseFlex: 0 }),
});
const founders = Array.from(w.alive.keys()).filter((c) => w.alive[c]).sort((
  a,
  b,
) => w.cid[a] - w.cid[b]);
const plans = Map.groupBy(founders, (c) => w.pid[c]);
const lookup = new Map<string, number>(),
  live = new Map<number, number>(),
  beat = new Set<number>();
const births = new Uint32Array(120);
const index = (c: number) => w.pulseW.subarray(c * 40, c * 40 + 40).join(",");
let pairIndex = 0;
for (const slots of plans.values()) {
  if (slots.length % 2) throw Error("unequal assignment");
  for (let j = 0; j < slots.length; j += 2) {
    const p = pairs[pairIndex++];
    for (let side = 0; side < 2; side++) {
      const c = slots[j + side], f = founders.indexOf(c);
      const isBeat = (side + j / 2 + seed + swap) % 2 === 0;
      w.setPulse(c, softPulseDraw(7021, isBeat ? p.beat : p.still, 64));
      if (isBeat) beat.add(f);
      lookup.set(index(c), f);
      live.set(c, f);
    }
  }
}
if (lookup.size !== 120 || beat.size !== 60) {
  throw Error("invalid immutable founder tags");
}
const checks = [], expression = [];
let window = new Map<number, [number[], number[]]>();
for (let t = 1; t <= 12000; t++) {
  w.stepOnce();
  for (const c of w.events.births) {
    const f = lookup.get(index(c));
    if (f === undefined) throw Error("unknown founder");
    births[f]++;
    live.set(c, f);
  }
  if (t % 2000 === 1873) window.clear();
  if (t % 2000 >= 1873 || t % 2000 === 0) {
    for (const [c] of live) {
      if (!w.alive[c]) {
        live.delete(c);
        continue;
      }
      const id = w.cid[c];
      let s = window.get(id);
      if (!s) {
        s = [[], []];
        window.set(id, s);
      }
      s[0].push(w.pulseGo[c]);
      s[1].push(w.pulseFlex[c]);
    }
  }
  if (t % 128 === 0 || t % 2000 === 0) {
    w.checkInvariants();
    if (!coupled) checks.push(w.digest(false));
  }
  if (t % 2000 === 0) {
    const counts = [{ eligible: 0, beat: 0 }, { eligible: 0, beat: 0 }];
    for (const [c, f] of live) {
      if (!w.alive[c]) continue;
      const s = window.get(w.cid[c]);
      if (!s || s[0].length < 32) continue;
      const arm = counts[Number(beat.has(f))];
      arm.eligible++;
      if (Math.max(rhythm(s[0]), rhythm(s[1])) === 2) arm.beat++;
    }
    expression.push(counts);
  }
}
const counts = new Uint32Array(120);
for (let c = 0; c < w.cap; c++) {
  if (w.alive[c]) {
    const f = lookup.get(index(c));
    if (f === undefined || live.get(c) !== f) throw Error("ancestry mismatch");
    counts[f]++;
  }
}
const lineages = founders.map((_, f) => ({
  beat: beat.has(f),
  living: counts[f],
  births: births[f],
  deaths: 1 + births[f] - counts[f],
}));
const score = lineages.reduce((s, l) => s + (l.beat ? 1 : -1) * l.living, 0) /
  120;
console.log(
  JSON.stringify({ seed, coupled, swap, score, checks, expression, lineages }),
);
