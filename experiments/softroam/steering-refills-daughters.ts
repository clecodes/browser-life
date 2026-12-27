/** Post-exploration paired forks. One newborn at each funded compact site, chosen without looking at her later life. */
import { argv } from 'node:process';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { PULSE_W, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
import { disk, type Local, read, rule, save, type Tank, traits } from './steering-refills.ts';

const span = 320;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function fork(source: SoftRoamWorld, e: Local, t: Tank, move: boolean, cut: boolean, net: number[]) {
  const w = copy(source), c = find(w, e.child), s = t.sites[e.site];
  if (!w.events.births.includes(c) || w.step !== e.step || w.cfg.foodSpread) throw Error('wrong moment');
  if (cut) w.setPulse(c, net.with(13, 0));
  const tiles = disk(s.x, s.y), other = disk(s.x + 32, s.y);
  let births = 0, portions = 0;
  for (let j = 0; j < span; j++) {
    // A portion on the birth step is movable because new food lands after all cells divide.
    if (move) {
      for (const p of w.events.portions) {
        if (p.born === s.step - 1) {
          if (!p.part || p.units !== 200 || p.radius !== 1 || p.x !== s.x || p.y !== s.y) {
            throw Error('unexpected food');
          }
          for (let i = 0; i < 5; i++) {
            if (w.food[tiles[i]] < 40) throw Error('not funded');
            w.food[tiles[i]] -= 40;
            w.food[other[i]] += 40;
          }
          portions++;
        }
      }
    }
    w.stepOnce();
    if (w.events.birthParents.includes(e.child)) births++;
    if (j % 128 === 0) w.checkInvariants();
  }
  w.checkInvariants();
  if (w.census().residual !== 0 || move && portions !== 5 - Math.ceil((e.step - s.step) / 60)) {
    throw Error('branch mismatch');
  }
  return births;
}
export function daughters(t: Tank, part?: number) {
  if (t.gap !== 60) throw Error('requires local refills every 60 steps');
  const seed = t.seed,
    { nets, masks } = traits(t),
    w = steeringWorld(seed, 48, .3, true, false, 2000, 'short', 1, rule(60));
  const kin = new Set<number>();
  if (seed === 1) kin.add(7979);
  const due = new Map<number, Local>(), first = new Set<number>(), born: number[][] = t.births.map(() => []);
  for (const [id, b] of t.births.entries()) {
    if (kin.has(b.parent)) kin.add(id);
    born[b.parent].push(b.step);
  }
  for (const e of t.local) {
    const time = t.sites[e.site].step;
    if (first.has(e.site) || e.step > time + 240 || time + 240 + span > t.steps) continue;
    first.add(e.site);
    if (part === undefined || e.site % 2 === part) due.set(e.child, e);
  }
  const cases = [];
  // Independently reconstruct every qualifying bite from replay, including ones the saved
  // list could have missed. Register each first portion only after processing the births.
  const latest = new Map<number, number>();
  let bi = 31, opened = 0, bites = 0;
  while (w.step < t.steps) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    for (const [i, c] of w.events.births.entries()) {
      const id = w.cid[c], b = t.births[id], n = nets[id];
      if (
        id !== bi++ || b.step !== w.step || b.parent !== w.events.birthParents[i] ||
        n.some((v, k) => v !== w.pulseW[c * PULSE_W + k])
      ) throw Error('bad replay');
      const parent = find(w, b.parent), tile = (w.x[parent] >>> 10) + 64 * (w.y[parent] >>> 10);
      const where = latest.get(tile), amount = w.ateFromGround(parent);
      if (amount > 0 && where !== undefined && w.step <= t.sites[where].step + 640) {
        const event = t.local[bites++];
        if (!event || event.child !== id || event.id !== b.parent || event.step !== w.step ||
            event.site !== where || event.tile !== tile || event.amount !== amount) throw Error('incomplete bite log');
      }
      const e = due.get(id);
      if (!e) continue;
      if (amount <= 0 || where !== e.site || e.id !== b.parent || e.step !== w.step) throw Error('wrong bite');
      const original = born[id].filter((step) => step <= w.step + span).length;
      const away = fork(w, e, t, true, false, n);
      // Evaluate the same ancestral connection in actual carriers with the two-route response.
      let edits;
      if (kin.has(id) && masks[id] === 2 && n[13] === -16) {
        edits = { cut: fork(w, e, t, false, true, n), both: fork(w, e, t, true, true, n) };
        const before = w.digest();
        w.setPulse(c, n.with(13, 0));
        w.setPulse(c, n);
        if (before !== w.digest()) throw Error('repair');
      }
      cases.push({ ...e, original, away, ability: masks[id], edits });
    }
    for (const {part: portion, x, y, radius} of w.events.portions) {
      if (portion) continue;
      const site = t.sites[opened];
      if (!site || site.step !== w.step || site.x !== x || site.y !== y || site.radius !== radius) {
        throw Error('wrong opening');
      }
      if (radius === 1) for (const tile of disk(x, y)) latest.set(tile, opened);
      opened++;
    }
  }
  w.checkInvariants();
  if (opened !== t.sites.length || bites !== t.local.length) throw Error('extra observations');
  if (!same(w.digest(), t.digest) || bi !== t.births.length || cases.length !== due.size) throw Error('wrong history');
  return { seed, part, eligible: first.size, digest: t.digest, cases };
}
type Case = Local & { original: number; away: number; ability: number; edits?: { cut: number; both: number } };
function report(seed: number) {
  const files = [0, 1].map((part) => read('daughters-' + seed + '-' + part));
  const all: Case[] = files.flatMap((r) => r.cases);
  if (
    all.length !== new Set(all.map((c) => c.site)).size ||
    files.some((r, i) => r.seed !== seed || r.part !== i || r.eligible !== all.length || r.digest !== files[0].digest)
  ) throw Error('missing or duplicate');
  return compareDaughters(seed, all);
}
export function compareDaughters(seed: number, all: Case[]) {
  const paired = (x: Case[], a: (v: Case) => number, b: (v: Case) => number) => ({
    total: x.length,
    left: x.filter((t) => a(t)).length,
    right: x.filter((t) => b(t)).length,
    leftOnly: x.filter((t) => a(t) && !b(t)).length,
    rightOnly: x.filter((t) => !a(t) && b(t)).length,
    leftBirths: x.reduce((s, t) => s + a(t), 0),
    rightBirths: x.reduce((s, t) => s + b(t), 0),
  });
  const compare = (x: Case[]) => paired(x, (v) => v.original, (v) => v.away);
  const family = all.filter((c) => c.edits);
  return {
    seed,
    all: compare(all),
    neither: compare(all.filter((c) => !c.ability)),
    memory: compare(all.filter((c) => c.ability)),
    family: compare(family),
    linkLocal: paired(family, (v) => v.original, (v) => v.edits!.cut),
    linkAway: paired(family, (v) => v.away, (v) => v.edits!.both),
  };
}
if (import.meta.main) {
  if (argv[2] === 'summary') {
    const rows = [1, 2].map(report);
    save('daughters', rows);
    console.log(JSON.stringify(rows));
  } else {
    const j = Number(argv[2]);
    if (![0, 1, 2, 3].includes(j)) throw Error('development only');
    const seed = 1 + Math.floor(j / 2), part = j % 2;
    save('daughters-' + seed + '-' + part, daughters(read('s' + seed + '-local60'), part));
  }
}
