/**
 * The summit and slope tests of the eukaryote goal: a dish of half one kind of hand-placed cell and half another, mutation off, and who is left.
 *   node --experimental-strip-types experiments/softroam/eukaryote-summit.ts --seed 1 --steps 10000 --a founder --b compound --ov '{"room":4}'
 * Kinds are in KINDS: an outer cell and its guests. What a cell is counted as follows its founder family (kept by every descendant), so it is exact.
 * Placed by hand: nothing printed here evolved.
 */
import { ROAM_PLANS, softRoamConfig } from '../../apps/lab/src/softroam/view.ts';
import { roamHash, SOFT_U, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

type Cell = { jobs: number[]; sw: number[]; part?: number };
const F = [4, 4, 4, 4];
const LIGHT: Cell = { jobs: [0, 16, 0, 0], sw: [0, 0, 8, 0], part: 0 };
const RECOVER: Cell = { jobs: [0, 0, 16, 0], sw: [0, 0, 4, 0], part: 1 };
export const KINDS: Record<string, { host: Cell; guests: Cell[] }> = {
  founder: { host: { jobs: F, sw: [1, 15, 0, 0] }, guests: [] },
  // The finished compound cell: a feeding and swimming host with two light guests and two recovering guests, all leaking to it (the kind that passed).
  compound: { host: { jobs: [8, 0, 0, 8], sw: [0, 0, 0, 0] }, guests: [LIGHT, RECOVER, LIGHT, RECOVER] },
  // The same host, still a poor hunter, so it can take free cells back in.
  hunter: { host: { jobs: [8, 0, 0, 8], sw: [1, 0, 0, 0] }, guests: [LIGHT, RECOVER, LIGHT, RECOVER] },
  light1: { host: { jobs: [8, 0, 0, 8], sw: [0, 0, 0, 0] }, guests: [LIGHT, LIGHT] },
  recover1: { host: { jobs: [8, 0, 0, 8], sw: [0, 0, 0, 0] }, guests: [RECOVER, RECOVER] },
  // Halfway cells: founders' jobs, with slow or no digestion.
  slow: { host: { jobs: F, sw: [1, 3, 0, 0] }, guests: [{ jobs: F, sw: [1, 3, 0, 0] }] },
  none: { host: { jobs: F, sw: [1, 0, 0, 0] }, guests: [{ jobs: F, sw: [1, 0, 0, 0] }] },
  leaky: { host: { jobs: F, sw: [1, 0, 0, 0] }, guests: [{ jobs: F, sw: [1, 0, 3, 0] }] },
  // The host of the compound cell without guests, and free specialists.
  bare: { host: { jobs: [8, 0, 0, 8], sw: [0, 0, 0, 0] }, guests: [] },
  lightfree: { host: { jobs: [0, 16, 0, 0], sw: [0, 0, 0, 0] }, guests: [] },
};
const args: Record<string, string> = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const seed = Number(args.seed ?? 1);
const steps = Number(args.steps ?? 10000);
const names = [args.a ?? 'founder', args.b ?? 'compound'];
const ov = JSON.parse(args.ov ?? '{}');
Object.assign(KINDS, JSON.parse(args.kinds ?? '{}'));
const w = new SoftRoamWorld(softRoamConfig({ seed, start: 'cells', mut: 0, overrides: { jobMut: 0, startPatches: 4, ...ov } }));
const plan = w.addPlan(ROAM_PLANS.speck);
const GENES = [256, 128, 0, 0, 0];
const each = Number(args.n ?? 150);
const placed = [0, 0];
for (let t = 0; t < 20000 && placed[0] + placed[1] < 2 * each; t++) {
  const k = placed[0] <= placed[1] ? 0 : 1;
  const kind = KINDS[names[k]];
  if (!kind) throw new Error(`Unknown kind ${names[k]}: ${Object.keys(KINDS).join(', ')}`);
  const c = w.found(roamHash(seed, 0, t, 41) % (w.size * SOFT_U), roamHash(seed, 0, t, 42) % (w.size * SOFT_U), GENES, 1 + k * 10, 90, plan);
  if (c < 0) continue;
  w.setCell(c, kind.host.jobs, kind.host.sw);
  kind.guests.forEach((g, i) => { const s = w.foundInside(c, GENES, 2 + (g.part ?? i) + k * 10, 45, plan); if (s < 0) throw new Error('no room for a guest'); w.setCell(s, g.jobs, g.sw); });
  placed[k]++;
}
const t0 = performance.now();
function count(): { hosts: number[]; whole: number; some: number; freeGuests: number; guests: number[] } {
  const hosts = [0, 0];
  const inside = new Map<number, Set<number>>();
  const guests = [0, 0, 0];
  let freeGuests = 0;
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    const k = w.fam[c] > 10 ? 1 : 0;
    const part = w.fam[c] - k * 10; // 1 host, 2.. guests
    if (part === 1) { if (w.inHost[c] < 0) hosts[k]++; } else { guests[part - 1]++; if (w.inHost[c] < 0) freeGuests++; else { const h = w.inHost[c]; if (!inside.has(h)) inside.set(h, new Set()); inside.get(h)!.add(part); } }
  }
  const need = new Set(KINDS[names[1]].guests.map((g, i) => g.part ?? i)).size;
  let whole = 0, some = 0;
  for (const [h, set] of inside) if (w.fam[h] === 11) { some++; if (set.size >= need) whole++; }
  return { hosts, whole, some, freeGuests, guests };
}
const cuts = Number(args.rows ?? 5);
for (let i = 1; i <= steps; i++) {
  w.stepOnce();
  if (w.step % Math.max(1, Math.floor(steps / cuts)) === 0) {
    const n = count();
    const c = w.census();
    console.log(`seed ${seed} step ${w.step}: ${names[0]} ${n.hosts[0]} | ${names[1]} hosts ${n.hosts[1]}, with every guest ${n.whole}, with any ${n.some}; its guests ${n.guests.slice(1).join('+')} (${n.freeGuests} free) | cells ${c.cells} food ${c.food} reservoir ${c.reservoir} residual ${c.residual} fed ${w.fedIncome} light ${w.lightIncome} recovered ${w.recovered} swallowed ${w.swallowedN}`);
  }
}
console.log(`seed ${seed} END ov=${JSON.stringify(ov)} placed ${placed.join('/')} ${((performance.now() - t0) / 1000).toFixed(0)}s`);
