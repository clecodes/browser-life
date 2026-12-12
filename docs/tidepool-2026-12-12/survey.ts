// deno run --no-lock docs/tidepool-2026-12-12/survey.ts 11 23 37 41 53 67
// Use "long" instead of seed numbers for 120 days on seed 1.
import {
  arc,
  members,
  plant,
  residual,
  unlink,
  type Grain,
  type Tank,
} from "../../apps/lab/src/tidepool/matter.ts";
import { tick } from "../../apps/lab/src/tidepool/kernel.ts";
import { census } from "../../apps/lab/src/tidepool/observe.ts";
import { DAY, TIDE, type Mode } from "../../apps/lab/src/tidepool/water.ts";

function step(s: Tank) {
  tick(s);
  if (residual(s)) throw Error("unbalanced matter at " + s.tick);
}
function mature(group: Set<Grain>, now: number) {
  for (const p of group) {
    const a = arc(p);
    if (a[0].prev && a.every((q) => now - q.rimAt >= 30)) return true;
  }
  return false;
}
function paired(s: Tank) {
  for (const e of s.log) {
    if (e.at !== s.tick) break;
    if (e.kind !== "dock" || Math.min(e.left, e.right) < 6) continue;
    const cut = structuredClone(s);
    const p = cut.grains.find((g) => g.id === e.a)!;
    if (!p.joint) continue;
    const q = p.joint.b;
    unlink(cut, p.joint, true);
    const a = members(p),
      b = members(q);
    if (a.has(q) || !mature(a, s.tick) || !mature(b, s.tick)) continue;
    const ids = new Set([...a, ...b].map((g) => g.id));
    const live = structuredClone(s),
      origin = live.grains.find((g) => g.id === e.a)!;
    const joint = origin.joint;
    let added = 0,
      without = 0,
      joined = false;
    for (let i = 0; i < TIDE; i++) {
      step(live);
      step(cut);
      for (const entry of live.log) {
        if (entry.at !== live.tick) break;
        if (entry.kind === "grow" && ids.has(entry.a)) added++;
        if (
          entry.kind === "dock" &&
          origin.joint === joint &&
          [...members(origin)].some((g) => g.id === entry.a)
        )
          joined = true;
      }
      for (const entry of cut.log) {
        if (entry.at !== cut.tick) break;
        if (entry.kind === "grow" && ids.has(entry.a)) without++;
      }
    }
    const kept = origin.joint === joint;
    return {
      at: s.tick,
      a: e.a,
      b: e.b,
      kept,
      again: kept && joined,
      added,
      without,
    };
  }
}
const round = (n: number) => Math.round(n * 100) / 100;
function window(s: Tank) {
  const start = { ...s.counts },
    events: NonNullable<ReturnType<typeof paired>>[] = [];
  let samples = 0,
    rings = 0,
    multi = 0,
    dominant = 0,
    old = 0,
    peak = 0,
    pop = 0,
    upper = 0;
  const trials = s.mode === "ocean" && s.tick === DAY * 8;
  for (let day = 0; day < 8; day++) {
    let taken = false;
    for (let k = 1; k <= DAY; k++) {
      const prev = s.counts.docks;
      step(s);
      if (trials && !taken && s.counts.docks > prev) {
        const hit = paired(s);
        if (hit) {
          events.push(hit);
          taken = true;
        }
      }
      if (k % 40) continue;
      const c = census(s);
      samples++;
      rings += c.loops.size;
      multi += c.high;
      old += c.old;
      pop += s.grains.length;
      upper += c.layers[2];
      if (c.largest.length > s.grains.length / 2) dominant++;
      peak = Math.max(peak, c.largest.length);
    }
  }
  const diff = (key: keyof typeof start) => s.counts[key] - start[key];
  console.log(
    JSON.stringify({
      seed: s.seed,
      mode: s.mode,
      day: s.tick / DAY,
      grains: round(pop / samples),
      rings: round(rings / samples),
      multi: round(multi / samples),
      upper: round((upper / Math.max(1, pop)) * 100),
      peak,
      dominant,
      old: round(old / samples),
      docks: diff("docks"),
      splits: diff("splits"),
      made: diff("builds"),
      lost: diff("losses"),
      carry: diff("carried"),
      events,
    }),
  );
}
if (Deno.args[0] === "long") {
  const s = plant(1);
  for (let k = 0; k < Number(Deno.args[1] ?? 15); k++) window(s);
} else {
  for (const seed of Deno.args.map(Number)) {
    if (!Number.isSafeInteger(seed) || seed < 1) throw Error("Invalid seed");
    for (const mode of [
      "ocean",
      "shifted",
      "clear",
      "steady",
      "quiet",
    ] as Mode[]) {
      const s = plant(seed, mode);
      for (let k = 0; k < DAY * 8; k++) step(s);
      window(s);
    }
  }
}
