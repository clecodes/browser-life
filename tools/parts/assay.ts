/**
 * Parts probe, step 2: the kill test. No evolution, no births, no wear. Hand-drawn bodies of six cells are put in each
 * food regime, one shape per world and then all together, and their intake is read. If the ranking of shapes does not
 * cross between regimes, shape has nothing to offer and the probe stops here.
 *
 *   node tools/parts/assay.ts [seeds=3] [steps=3000]
 */
import { CH_DRIFT, CH_GRIP, CH_GROUND, PartsWorld, defaultPartsConfig, hash4, programFrom, type Body } from '../../apps/lab/src/parts/kernel.ts';

// Six cells each. The cursor starts on the first cell facing +x (down-current); > turns toward +y, < toward -y.
export const SHAPES: Record<string, string> = {
  /** A 2 by 3 block, no motor. */
  block: 'P>P>P<P<P',
  /** A wall of five across the current with one cell behind, no motor. */
  wall: '(>PP)(<PP)P',
  /** A cup of five opening up-current with one cell behind, no motor. */
  cup: '(>P>P)(<P<P)P',
  /** A line of five along the current with a motor at its head. */
  cruiser: 'PPPPM',
  /** One nose motor on each side of the first cell, and one more plain cell: it climbs ground scent. */
  seeker: '(N)(>N)(<N)<<NP',
  /** The cup with a motor on one prong pulling it up-current. */
  jaw: '(>P>PM)(<P<P)',
};

const seeds = Number(process.argv[2] ?? 3);
const steps = Number(process.argv[3] ?? 3000);
const REGIMES: [string, number][] = [['ground only', 0], ['half and half', 128], ['drift only', 256]];

interface Row { n: number; alive: number; cells: number; ground: number; drift: number; grip: number }

function run(shapes: string[], driftShare: number, seed: number, seedlings = 0): Map<string, Row> {
  const cfg = { ...defaultPartsConfig(seed), driftShare, noBirth: true, life: 1 << 30, birthStore: 140 };
  const w = new PartsWorld(cfg);
  const kind = new Map<number, string>();
  const rows = new Map<string, Row>(shapes.map((s) => [s, { n: 0, alive: 0, cells: 0, ground: 0, drift: 0, grip: 0 }]));
  const tally = (b: Body) => {
    const r = rows.get(kind.get(b.id) ?? '');
    if (!r) return;
    r.ground += b.intake[CH_GROUND]; r.drift += b.intake[CH_DRIFT]; r.grip += b.intake[CH_GRIP];
  };
  w.onDeath = tally;
  // 36 places on a grid, dealt to the shapes in an order shuffled by the seed, so no shape always sits up-current.
  const order = Array.from({ length: 36 }, (_, i) => i);
  for (let i = 35; i > 0; i--) { const j = hash4(seed, i, 77, 1) % (i + 1); const v = order[i]!; order[i] = order[j]!; order[j] = v; }
  order.forEach((place, k) => {
    const name = shapes[k % shapes.length]!;
    const b = w.found(5 + (place % 6) * 10 + (hash4(seed, place, 78, 2) % 5), 5 + Math.floor(place / 6) * 10, programFrom(SHAPES[name]!));
    if (b) { kind.set(b.id, name); rows.get(name)!.n++; }
  });
  if (seedlings > 0) {
    rows.set('seedling', { n: 0, alive: 0, cells: 0, ground: 0, drift: 0, grip: 0 });
    for (let i = 0; i < seedlings; i++) {
      const b = w.found((i * 37) % 64, (i * 23 + 11) % 64, new Uint8Array(0));
      if (b) { kind.set(b.id, 'seedling'); rows.get('seedling')!.n++; b.store = 60; w.reservoir -= 60 - cfg.birthStore; }
    }
  }
  for (let s = 0; s < steps; s++) w.stepOnce();
  if (w.census().residual !== 0) throw new Error('matter not conserved');
  for (const b of w.bodies) { tally(b); const r = rows.get(kind.get(b.id) ?? ''); if (r) { r.alive++; r.cells += b.cells.length; } }
  return rows;
}

function report(title: string, shapes: string[], seedlings = 0): void {
  console.log(`\n## ${title}\n`);
  console.log('| regime | shape | alive at end | cells at end | ground | drift | grip | intake per body per 100 steps |');
  console.log('|---|---|---:|---:|---:|---:|---:|---:|');
  for (const [regime, share] of REGIMES) {
    const sum = new Map<string, Row>();
    for (let seed = 1; seed <= seeds; seed++) {
      for (const [name, r] of run(shapes, share, seed, seedlings)) {
        const a = sum.get(name) ?? { n: 0, alive: 0, cells: 0, ground: 0, drift: 0, grip: 0 };
        a.n += r.n; a.alive += r.alive; a.cells += r.cells; a.ground += r.ground; a.drift += r.drift; a.grip += r.grip;
        sum.set(name, a);
      }
    }
    for (const [name, a] of sum) {
      const rate = (100 * (a.ground + a.drift + a.grip)) / (a.n * steps);
      console.log(`| ${regime} | ${name} | ${a.alive} of ${a.n} | ${a.cells} | ${a.ground} | ${a.drift} | ${a.grip} | ${rate.toFixed(1)} |`);
    }
  }
}

console.log(`# Parts assay: fixed shapes, ${seeds} seeds, ${steps} steps, no births, no wear`);
if (process.argv[4] === 'alone') for (const name of Object.keys(SHAPES)) report(`${name} alone (36 bodies)`, [name]);
report('All six together (6 of each)', Object.keys(SHAPES));
report('Jaws among 60 one-cell seedlings', ['jaw', 'cup'], 60);
