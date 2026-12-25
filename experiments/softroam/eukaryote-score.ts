/**
 * Frozen founder assay, levels 0–5. Usage from the repository root:
 * deno run -A --no-lock experiments/softroam/eukaryote-score.ts inlet 1
 * Repeat for seed 2. Then replace the seed with pair12 (or pair34).
 * No option for prepared cells, mutations off, shorter windows or other seeds.
 * Run only the control whose absence is being tested, stopping at the first miss.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { HABITATS, FOUNDER_RIM, type CompartmentRules } from '../../apps/lab/src/softroam/compartments.ts';
import { markers, paintSpecks, speckOptions } from '../../apps/lab/src/softroam/eukaryote.ts';
import { SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { foundSoftRoam, ROAM_PLANS } from '../../apps/lab/src/softroam/view.ts';
import { writePng } from '../bodies/png.ts';

const DIR = 'runs/softroam/eukaryote';
const STEPS = 120000, WINDOW = 40000;
const ARMS = ['main', 'digest15', 'swap', 'noInterference', 'beforeSplit', 'room1'] as const;
type Arm = typeof ARMS[number];
const pct = (n: number, d: number) => d ? n / d : 0;
const sha = () => createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');

function physicsHash() {
  const h = createHash('sha256');
  for (const name of ['roam/kernel', 'roam/view', 'softroam/kernel', 'softroam/compartments',
    'softroam/solutes', 'softroam/eukaryote', 'softroam/view']) {
    h.update(name).update(readFileSync(new URL('../../apps/lab/src/' + name + '.ts', import.meta.url)));
  }
  return h.digest('hex');
}

export function armRules(r: CompartmentRules, arm: Arm): CompartmentRules {
  switch (arm) {
    case 'digest15': return { ...r, fixedDigest: true };
    case 'swap': return { ...r, randomPartitionControl: true };
    case 'noInterference': return { ...r, interference: 0, machinery: 0, freeJobUpkeep: true };
    case 'room1': return { ...r, room: 1 };
    default: return r;
  }
}

export function checkedWorld(r: CompartmentRules, seed: number) {
  const w = foundSoftRoam(speckOptions(seed, 'founders', r)), p = w.compartments!;
  w.checkInvariants();
  if (!w.cfg.mut || w.cfg.planMut || w.census().singles !== 120 || p.members.size) throw Error('Invalid start');
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) {
    if (p.gulp[c] !== 1 || p.digest[c] !== 15 || p.leak[c] || p.share[c] || p.hostCid[c] ||
        [0, 1, 2, 3].some(j => p.jobs[4*c+j] !== 4) || w.store[c] !== 119 ||
        [384, 64, -256, 0, 0].some((v, j) => w.genes[5*c+j] !== v) ||
        (r.tide && FOUNDER_RIM.some((v, j) => v !== p.rim[16*c+j]))) throw Error('Nonidentical founders');
  }
  return w;
}

function diverged(jobs: Uint8Array, h: number, g: number) {
  let distance = 0, host = false, inner = false;
  for (let j = 0; j < 4; j++) {
    const a = jobs[4*h+j], b = jobs[4*g+j];
    distance += Math.abs(a - b);
    host ||= a !== 4;
    inner ||= b !== 4;
  }
  return distance >= 12 && host && inner;
}

// A tie is not evidence for any one main job.
function mainJob(jobs: Uint8Array, c: number) {
  let best = 0, which = -1;
  for (let j = 0; j < 4; j++) {
    const b = jobs[4*c+j];
    if (b > best) { best = b; which = j; }
    else if (b === best) which = -1;
  }
  return which;
}

export function phenotype(w: SoftRoamWorld, h: number, list: number[]) {
  const p = w.compartments!;
  let survives = false, inherited = false, divided = false, two = false;
  let different = false;
  for (let i = 0; i < list.length; i++) {
    const g = list[i];
    survives ||= Boolean(p.bornInside[g]) || w.step - p.capture[g] >= 1000;
    const split = diverged(p.jobs, h, g);
    different ||= split;
    if (p.passed[g] < 5) continue;
    inherited = true;
    divided ||= split;
    const a = mainJob(p.jobs, g);
    if (a < 0) continue;
    for (let j = 0; j < i; j++) {
      const other = list[j], b = mainJob(p.jobs, other);
      if (p.passed[other] >= 5 && p.origin[other] !== p.origin[g] && b >= 0 && a !== b) two = true;
    }
  }
  return { survives, inherited, divided, two, different };
}

export function specimen(w: SoftRoamWorld, h: number, list: number[]) {
  const p = w.compartments!;
  return [h, ...list].map(c => ({
    id: w.cid[c], step: w.step, store: w.store[c], mode: w.mode[c], genes: Array.from(w.genes.subarray(5*c, 5*c+5)),
    motion: [w.vx[c], w.vy[c], w.heading[c], w.turnLeft[c], w.orient[c], w.carryX[c], w.carryY[c]],
    rim: Array.from(p.rim.subarray(16*c, 16*c+16)), jobs: Array.from(p.jobs.subarray(4*c, 4*c+4)),
    membrane: [p.gulp[c], p.digest[c], p.leak[c], p.share[c]],
    pools: p.solutes ? Array.from(p.solutes.pools.subarray(3*c, 3*c+3)) : [],
  }));
}
type Group = ReturnType<typeof specimen>;

// Compare matched copies in the same habitat. Both dishes start with the
// same cells, stocks, velocities, site coordinates, seed and total matter.
// The freed cells start at the point of release, as they do on outer death.
// Count live descendants after two nominal lifetimes, excluding originals.
export function sideDish(main: SoftRoamWorld, groups: Group[], intact: boolean) {
  const w = new SoftRoamWorld({ ...main.cfg, compartments: { ...main.compartments!.rules, noCapture: true } });
  const p = w.compartments!;
  const pid = w.addPlan(ROAM_PLANS.speck);
  const outer = new Set<number>();
  let i = 0;
  for (const group of groups) {
    let h = -1;
    for (const cell of group) {
      const x = (i * 11 % w.size) * 1024, y = (Math.floor(i / w.size) * 13 % w.size) * 1024;
      const c = w.found(x, y, cell.genes, 1, cell.store, pid);
      if (c < 0) throw Error('Could not pay for every matched copy');
      w.mode[c] = cell.mode;
      p.jobs.set(cell.jobs, c*4);
      if (p.rules.tide) p.setRim(c, cell.rim);
      [p.gulp[c], p.digest[c], p.leak[c], p.share[c]] = cell.membrane;
      p.solutes?.pools.set(cell.pools, 3*c);
      [w.vx[c], w.vy[c], w.heading[c], w.turnLeft[c], w.orient[c], w.carryX[c], w.carryY[c]] = cell.motion;
      if (h === -1) {
        h = c;
        outer.add(w.cid[h]);
      } else {
        w.x[c] = w.prevX[c] = w.x[h];
        w.y[c] = w.prevY[c] = w.y[h];
        if (intact) p.enter(h, c);
      }
      i++;
    }
  }
  w.checkInvariants();
  for (let t = 0; t < 1000; t++) {
    w.stepOnce();
    if (w.census().residual) throw Error('Side dish residual');
  }
  w.checkInvariants();
  let hosts = 0, inner = 0;
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.bornStep[c]) {
    if (outer.has(p.founder[c])) hosts++;
    else inner++;
  }
  if (p.swallowed) throw Error('Matched dish allowed new capture');
  return { hosts, inner, newCaptures: p.swallowed, residual: 0 };
}

export function dependenceProgress(intact: number, separated: number): number {
  // Equal counts are zero progress. The threshold is strictly below half.
  if (!intact) return 0;
  if (2 * separated < intact) return 1;
  return Math.min(0.99, Math.max(0, 2 * (1 - separated / intact)));
}

function dependence(w: SoftRoamWorld, groups: Group[]) {
  // Equal sample sizes for both dates. An absent comparison cannot pass.
  if (groups.length !== 24) return null;
  const together = sideDish(w, groups, true), apart = sideDish(w, groups, false);
  return { groups: groups.map(g => ({ step: g[0].step, cells: g.map(c => c.id) })), together, apart,
    progress: Math.min(dependenceProgress(together.hosts, apart.hosts), dependenceProgress(together.inner, apart.inner)),
    holds: 2 * apart.hosts < together.hosts && 2 * apart.inner < together.inner };
}

function diagnostics(w: SoftRoamWorld) {
  const p = w.compartments!;
  const lost = () => ({ free: [0, 0, 0, 0], hosts: [0, 0, 0, 0], inner: [0, 0, 0, 0] });
  const firstLoss = lost(), history: {step: number; counts: ReturnType<typeof lost>}[] = [];
  const released = new Map<number, number[]>();
  let livedOn = 0, born = 0, recent = 0, guests = 0, less = 0, equal = 0, more = 0;
  let contests = new Map<number, Map<number, {size: number; leak: number}>>();
  function update() {
    const t = w.step;
    if (p.released.length) released.set(t + 1000, p.released.slice());
    if (released.has(t)) {
      const living = new Set<number>();
      for (let c = 0; c < w.cap; c++) if (w.alive[c]) living.add(w.cid[c]);
      for (const id of released.get(t)!) if (living.has(id)) livedOn++;
      released.delete(t);
    }
    if (t % 100 !== 0) return;
    const counts = lost();
    for (let c = 0; c < w.cap; c++) if (w.alive[c]) {
      const role = p.hostCid[c] ? 'inner' : p.members.has(c) ? 'hosts' : 'free';
      for (let j = 0; j < 4; j++) if (p.jobs[c*4+j] <= 1) {
        counts[role][j]++;
        firstLoss[role][j] ||= t;
      }
    }
    if (t % 10000 === 0) history.push({ step: t, counts });
    const now: typeof contests = new Map();
    for (const [h, list] of p.members) {
      const lines = new Map<number, {size: number; leak: number}>();
      for (const g of list) {
        if (t > STEPS - WINDOW) {
          guests++;
          born += p.bornInside[g];
          if (!p.bornInside[g] && t - p.capture[g] < 1000) recent++;
        }
        const line = lines.get(p.origin[g]) ?? { size: 0, leak: 0 };
        line.size++;
        line.leak += p.leak[g];
        lines.set(p.origin[g], line);
      }
      const last = contests.get(w.cid[h]);
      if (last && last.size > 1) for (const [id, winner] of lines) {
        const prev = last.get(id);
        if (!prev || winner.size <= prev.size) continue;
        for (const [other, loser] of last) if (!lines.has(other)) {
          const delta = prev.leak * loser.size - loser.leak * prev.size;
          if (delta < 0) less++;
          else if (delta > 0) more++;
          else equal++;
        }
      }
      if (lines.size > 1) now.set(w.cid[h], lines);
      else if (last) now.delete(w.cid[h]);
    }
    contests = now;
  }
  return { update, report: () => ({
    every: 100, bornInside: pct(born, guests), swallowedRecently: pct(recent, guests), guestsSampled: guests,
    released: p.freed, alive1000AfterRelease: livedOn, firstLoss, history, winnerLeaks: { less, equal, more },
  }) };
}

// Every step checks the complete ledger. Omit unrelated speed alarms and
// gene averages from the hot loop. Any attached daughter violates the plan.
export function ledger(w: SoftRoamWorld) {
  let cells = 0, residual = w.total - w.reservoir - w.leafPool;
  for (let i = 0; i < w.n; i++) residual -= w.food[i];
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) {
    if (w.mother[c] >= 0) throw Error('Bonded cell at ' + w.step);
    residual -= w.store[c];
    cells++;
  }
  if (residual) throw Error('Invalid ledger at ' + w.step);
  return { residual, cells, cellDeaths: w.cellDeaths };
}

function run(r: CompartmentRules, seed: number, arm: Arm, prefix: string) {
  const w = checkedWorld(armRules(r, arm), seed), p = w.compartments!;
  const observe = diagnostics(w), before: Group[] = [], after: Group[] = [];
  const used = new Set<number>();
  let splitSeen = false;
  const traces: { step: number; outer: number; cells: unknown[] }[] = [];
  let lastN = 120, dead = 0, turnovers = 0;
  let outer = 0, survives = 0, inherited = 0, divided = 0, two = 0, minCells = Infinity;
  const scale = 6, side = scale * w.size;
  const strip = new Uint8Array(side * side * 4 * 5);
  const frames = [0, 30000, 60000, 90000, STEPS];
  const started = performance.now();
  const history = [];
  for (let t = 0; t <= STEPS; t++) {
    if (t) w.stepOnce();
    const census = ledger(w);
    turnovers += (census.cellDeaths - dead) / Math.max(1, lastN);
    dead = census.cellDeaths;
    lastN = census.cells;
    if (t % 100 === 0) w.checkInvariants();
    if (t) observe.update();
    const late = t > STEPS - WINDOW;
    if (late) minCells = Math.min(minCells, census.cells);
    const sample = arm === 'main' && t % 100 === 0;
    if (late || sample) {
      let inner = 0, livingGroups = 0, dividedGroups = 0;
      const earlyCandidates: number[] = [];
      for (const [h, list] of p.members) {
        inner += list.length;
        const f = phenotype(w, h, list);
        if (late) {
          if (f.survives) survives++;
          if (f.inherited) inherited++;
          if (f.divided) divided++;
          if (f.two) two++;
        }
        if (!sample) continue;
        if (f.survives) livingGroups++;
        if (f.divided) dividedGroups++;
        if (!used.has(w.cid[h])) {
          if (late && f.divided && after.length < 24) {
            after.push(specimen(w, h, list));
            used.add(w.cid[h]);
          } else if (!splitSeen && before.length < 24 && f.survives && !f.different &&
            [h, ...list].every(c => [0, 1, 2, 3].reduce((sum, j) => sum + Math.abs(p.jobs[4*c+j] - 4), 0) < 12)) {
            earlyCandidates.push(h);
          }
        }
        if (late && f.two && traces.length < 3 && !traces.some(a => a.outer === w.cid[h])) {
          traces.push({ step: t, outer: w.cid[h], cells: [h, ...list].map(c => ({
            id: w.cid[c], origin: p.origin[c], capture: p.capture[c], passed: p.passed[c],
            jobs: [...p.jobs.subarray(c*4, c*4+4)], ancestry: p.ancestry(w.cid[c]),
          })) });
        }
      }
      const exposed = census.cells - inner;
      if (late) outer += exposed;
      if (sample && exposed) {
        // Take the control only in the observed level-1 population phase.
        // Stop sampling at the first population-level split, even if it later vanishes.
        if (20 * dividedGroups >= exposed) splitSeen = true;
        if (!splitSeen && census.cells >= 200 && 20 * livingGroups >= exposed)
          for (const h of earlyCandidates) {
            if (before.length === 24) break;
            before.push(specimen(w, h, p.members.get(h)!));
            used.add(w.cid[h]);
          }
      }
    }
    if (t % 10000 === 0) {
      const row = { seed, arm, t, cells: census.cells, carriers: p.members.size, turnovers: +turnovers.toFixed(3),
        observed: { outer, survives, inherited, divided, two }, before: before.length, after: after.length,
        swallowed: p.swallowed, innerBirths: p.innerBirths, residual: census.residual };
      history.push(row);
      console.log(JSON.stringify(row));
    }
    const k = frames.indexOf(t);
    if (k >= 0 && arm === 'main') {
      const px = new Uint8Array(side * side * 4);
      paintSpecks(w, scale, 1, px);
      for (let y = 0; y < side; y++) strip.set(px.subarray(y * side * 4, (y + 1) * side * 4),
        4 * side * (y * frames.length + k));
      const marks = markers(w, 1);
      writeFileSync(prefix + '-t' + t + '.json', JSON.stringify({ seed, t, marks, residual: 0 }));
    }
  }
  const picture = prefix + '.png';
  if (arm === 'main') writePng(picture, side * frames.length, side, strip);
  const stats = { outer, survives, inherited, divided, two, minCells, turnovers, residual: 0 };
  const result = { arm, seed, steps: STEPS, window: WINDOW, rules: p.rules, stats, history,
    digest: w.digest().toString(16), notes: observe.report(), traces, seconds: (performance.now() - started) / 1000 };
  writeFileSync(prefix + '-' + arm + '.json', JSON.stringify(result));
  console.log(JSON.stringify({ ...result, history: undefined, traces: traces.length }));
  return { result, w, before, after, picture };
}

type Stats = ReturnType<typeof run>['result']['stats'];

// Pool all outer-cell observations in the last 40,000 steps, including
// empty carriers in the denominator. Extinction cannot meet a percentage.
export function fractions(s: Stats) {
  return [s.minCells / 200, pct(s.survives * 20, s.outer), pct(s.inherited * 20, s.outer),
    pct(s.divided * 20, s.outer), 0, pct(s.two * 20, s.outer)];
}

function evaluate(habitat: string, seed: number, baseline: string, physics: string) {
  const r = HABITATS[habitat];
  const prefix = DIR + '/score-' + habitat + '-' + seed;
  const main = run(r, seed, 'main', prefix);
  if (main.result.stats.turnovers < 200) throw Error('Fewer than 200 turnovers. No score.');
  const progress = fractions(main.result.stats);
  const controls: { level: number; arm: Arm; outcome: string; thresholdFraction?: number; turnovers?: number }[] = [];
  let level = progress[0] >= 1 ? 0 : -1;
  let treatment = null, early = null;
  for (let l = 1; l <= 5 && level === l - 1; l++) {
    const arm = ARMS[l];
    if (l === 4) {
      treatment = dependence(main.w, main.after);
      early = dependence(main.w, main.before);
      const valid = !!early && early.together.hosts > 0 && early.together.inner > 0;
      controls.push({ level: l, arm, outcome: !valid ? 'missing' : early!.holds ? 'held' : 'failed' });
      progress[l] = treatment?.progress ?? 0;
    } else {
      const trial = run(r, seed, arm, prefix).result.stats;
      if (trial.turnovers < 200) throw Error('Fewer than 200 turnovers in ' + arm + '. No score.');
      const fraction = fractions(trial)[l];
      controls.push({ level: l, arm, outcome: fraction >= 1 ? 'held' : 'failed', thresholdFraction: fraction, turnovers: trial.turnovers });
    }
    if (controls.at(-1)!.outcome === 'failed' && progress[l] >= 1) level = l;
    else break;
  }
  const score = level + Math.min(0.99, progress[level + 1] ?? 0);
  if (physics !== physicsHash() || sha() !== baseline) throw Error('Sources changed during trial. No score.');
  const result = { habitat, seed, steps: STEPS, baseline, physics, config: main.w.cfg, level, score, controls, progress,
    stats: main.result.stats, digest: main.result.digest, treatment, early, picture: main.picture, rules: r };
  writeFileSync(prefix + '.json', JSON.stringify(result));
  console.log('FOUNDER RESULT', JSON.stringify(result));
  return result;
}

if (import.meta.main) {
  const [habitat, key] = Deno.args;
  if (Deno.args.length !== 2 || !Object.hasOwn(HABITATS, habitat) || !/^(1|2|3|4|pair12|pair34)$/.test(key))
    throw Error('Expected habitat and seed 1 to 4 or pair12/pair34');
  mkdirSync(DIR, { recursive: true });
  const actual = sha(), physics = physicsHash();
  const log = readFileSync(DIR + '/log.jsonl', 'utf8').trim().split('\n').map(s => JSON.parse(s));
  if (log.filter(r => r.baseline).at(-1)?.baseline !== actual) throw Error('Record the committed scorer hash before running');
  if (key.startsWith('pair')) {
    const runs = key.slice(-2).split('').map(Number).map(seed => {
      const path = DIR + '/score-' + habitat + '-' + seed + '.json';
      if (!existsSync(path)) throw Error('Missing score for seed ' + seed);
      const r: ReturnType<typeof evaluate> = JSON.parse(readFileSync(path, 'utf8'));
      if (r.seed !== seed || r.habitat !== habitat || r.steps !== STEPS || r.baseline !== actual ||
          r.physics !== physics || JSON.stringify(r.config) !== JSON.stringify(checkedWorld(HABITATS[habitat], seed).cfg) ||
          JSON.stringify(r.rules) !== JSON.stringify(HABITATS[habitat]) || r.stats.residual || r.stats.turnovers < 200 ||
          r.controls.length !== Math.min(5, r.level + 1) ||
          r.controls.slice(0, Math.max(0, r.level)).some((c, i) => c.level !== i + 1 || c.outcome !== 'failed'))
        throw Error('Incompatible seed result ' + path);
      console.log('seed', seed, 'steps', STEPS, 'turnovers', r.stats.turnovers, 'residual', r.stats.residual, 'level', r.level, r.controls);
      return r;
    });
    console.log(key, 'lower level', Math.min(...runs.map(r => r.level)), 'score', Math.min(...runs.map(r => r.score)), 'sha256', actual);
  } else evaluate(habitat, Number(key), actual, physics);
}
