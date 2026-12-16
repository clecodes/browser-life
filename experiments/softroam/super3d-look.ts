// super3d scratch line: one headless look at Soft Roam 3D with any config, on the CPU reference.
//   deno run -A --no-lock experiments/softroam/super3d-look.ts <world> <seed> <steps> <outdir> '<config json>' [censusEvery=500] [frameEvery=500]
// Prints one JSON line per census and writes it to <outdir>/census.jsonl; frames f<step>.png (hue = founder family) and
// d<step>.png (hue = diet: red hunter bodies, blue shells, green grazers). Matter residual must be 0 at every census.
import { foundRoam3d, KIND_MOUTH, KIND_SHELL, roam3dWorldPreset } from '@bl/softroam3d-ref';
import { snapshot, writeFramePng } from './super3d-draw.ts';

const [world, seedS, stepsS, out, json = '{}', everyS = '500', frameS = '500'] = Deno.args;
const preset = roam3dWorldPreset(world as 'tank');
const extra = JSON.parse(json);
const cfg: Record<string, unknown> = { ...preset.config(Number(seedS)) };
for (const [k, v] of Object.entries(extra)) {
  if (v === null) delete cfg[k];
  else if (typeof v === 'string' && v.startsWith('x')) cfg[k] = Math.floor((cfg[k] as number) * Number(v.slice(1)));
  else cfg[k] = v;
}
// deno-lint-ignore no-explicit-any
const w: any = foundRoam3d(cfg as never, { founders: preset.founders });
await Deno.mkdir(out, { recursive: true });
const c = w.cells;
const steps = Number(stepsS), every = Number(everyS), frameEvery = Number(frameS);
const r = (x: number, k = 3) => Number(x.toFixed(k));

// Death causes, counted from the same draws the kernel makes (wear first, else starved; "drained" = starved with a taker).
const cause = { wear: 0, starve: 0, drained: 0, hunterStarve: 0 };
const oDie = w.die.bind(w);
w.die = () => {
  const N = w.liveN, ord = w.order, P = w.params;
  for (let q = 0; q < N; q++) {
    const s = ord[q];
    if (c.store[s] >= P.minStore) continue;
    if (w.bMouth[c.root[s]] > 0) cause.hunterStarve++;
    else if (P.drain > 0 && w.takers[s] > 0) cause.drained++;
    else cause.starve++;
  }
  oDie();
};

let last = { deaths: 0, worn: 0, drainedAmt: 0, ...cause };
let prevBig = new Map<number, Set<number>>();
const rows: unknown[] = [];
function census(): void {
  const live: number[] = w.liveSlots();
  const bodies = new Map<number, { n: number; mouths: number; cids: number[] }>();
  const fam = new Map<number, number>();
  let mouths = 0, shells = 0, storeSum = 0, full = 0;
  for (const s of live) {
    let b = bodies.get(c.root[s]);
    if (!b) bodies.set(c.root[s], (b = { n: 0, mouths: 0, cids: [] }));
    b.n++; b.cids.push(c.cid[s]);
    if (c.kind[s] === KIND_MOUTH) { b.mouths++; mouths++; }
    else if (c.kind[s] === KIND_SHELL) shells++;
    fam.set(c.fam[s], (fam.get(c.fam[s]) ?? 0) + 1);
    storeSum += c.store[s];
    if (c.store[s] >= 180) full++;
  }
  const hunt = w.params.hunters !== 0;
  let hunterCells = 0, hunterBodies = 0, big = 0, largest = 0, singles = 0, bigHunter = 0;
  // Cells of bodies without a mouth whose own plan has a mouth entry: the young of hunter lineages, still grazing.
  const hasMouthPlan = (slot: number): boolean => {
    for (let k = 0; k < 8; k++) { const pw = w.PL[k][slot]; if (((pw >>> 12) & 3) === KIND_MOUTH || ((pw >>> 28) & 3) === KIND_MOUTH) return true; }
    return false;
  };
  let grazersWithMouthPlan = 0;
  if (hunt) for (const sl of live) if (bodies.get(c.root[sl])!.mouths === 0 && hasMouthPlan(sl)) grazersWithMouthPlan++;
  const bigNow = new Map<number, Set<number>>();
  for (const [root, b] of bodies) {
    if (hunt && b.mouths > 0) { hunterCells += b.n; hunterBodies++; if (b.n >= 8) bigHunter++; }
    if (b.n >= 8) { big++; bigNow.set(root, new Set(b.cids)); }
    if (b.n === 1) singles++;
    if (b.n > largest) largest = b.n;
  }
  // A body of 8+ is new when under half of its cells were in any one body of 8+ at the last census.
  let born = 0;
  for (const cids of bigNow.values()) {
    let best = 0;
    for (const old of prevBig.values()) { let k = 0; for (const q of cids) if (old.has(q)) k++; if (k > best) best = k; }
    if (2 * best < cids.size) born++;
  }
  prevBig = bigNow;
  let water = 0, floor = 0;
  for (const v of w.fields.waterFood) water += v;
  for (const v of w.fields.floorFood) floor += v;
  const n = live.length;
  const residual = w.residual();
  if (residual !== 0) throw new Error(`residual ${residual} at step ${w.step}`);
  const dDeaths = w.deaths - last.deaths;
  const row = {
    step: w.step, cells: n, bodies: bodies.size, singles, big, largest, born8: born,
    topFam: n ? r(Math.max(...fam.values()) / n) : 0, fams: fam.size,
    hunterCells, hunterBodies, bigHunter, mouths, shells, grazersWithMouthPlan,
    meanStore: n ? r(storeSum / n, 1) : 0, fullShare: n ? r(full / n) : 0,
    inCells: r(storeSum / w.params.matter), reservoir: w.reservoir, water, floor,
    deaths: dDeaths, wear: w.worn - last.worn, starve: cause.starve - last.starve, drainedDead: cause.drained - last.drained,
    hunterStarve: cause.hunterStarve - last.hunterStarve, drainedAmt: w.drained - last.drainedAmt,
  };
  last = { deaths: w.deaths, worn: w.worn, drainedAmt: w.drained, ...cause };
  rows.push(row);
  console.log(JSON.stringify(row));
}

async function frame(): Promise<void> {
  w.labelBodies(); w.bodyStats(); // bMouth and roots as the cells stand now, not as the last step started
  const s = snapshot(w);
  const name = String(w.step).padStart(7, '0');
  await writeFramePng(`${out}/f${name}.png`, s, 3);
  if (w.params.kinds) {
    const live: number[] = w.liveSlots();
    s.hue = live.map((slot) => (w.bMouth[c.root[slot]] > 0 || c.kind[slot] === KIND_MOUTH ? 0.0 : c.kind[slot] === KIND_SHELL ? 0.62 : 0.33));
    await writeFramePng(`${out}/d${name}.png`, s, 3);
  }
}

const t0 = Date.now();
for (let t = 0; t <= steps; t++) {
  if (t > 0) w.stepOnce();
  if (t % every === 0) { w.labelBodies(); w.bodyStats(); census(); }
  if (t % frameEvery === 0 && t > 0) await frame();
  if (w.liveN === 0) { console.log(JSON.stringify({ extinct: w.step })); break; }
}
await Deno.writeTextFile(`${out}/census.jsonl`, rows.map((x) => JSON.stringify(x)).join('\n') + '\n');
await Deno.writeTextFile(`${out}/config.json`, JSON.stringify({ world, seed: Number(seedS), steps, extra, seconds: r((Date.now() - t0) / 1000, 1) }, null, 1));
