/** Post-panel review only. Inspect the preceding frame and food input for recorded feeding pairs. Never changes a score. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { file, folder, recorded } from './steering-meals-confirm.ts';
import { ancestry, eq, type Event, replay, verified } from './steering-meals-confirm-scan.ts';
import { type Checks, score } from './steering-meals-confirm-score.ts';
import { samples, tileOf } from './steering-two-meals.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
const load = (p: string) => JSON.parse(readFileSync(p + '.json', 'utf8'));
const seed = load(folder + '/results').rows[+argv[2]].seed;
const t = recorded(seed, 'evolved'), checks: Checks = load(file(seed, 'evolved') + '-checks');
const winners = score(t, checks).fed;
const source = verified(), n = ancestry(t, source), due = new Map<number, Event[]>();
const evidence: { id: number; step: number; route: number; earlier: boolean; masked: number | null }[] = [];
for (const e of checks.flat()) {
  if (!winners.includes(e.id)) continue;
  for (const j of [e.start - 1, e.start]) due.set(j, [...due.get(j) ?? [], e]);
}
const earlier = new Set<number>();
if (winners.length) {
  replay(t, source, (w) => {
    for (const e of due.get(w.step) ?? []) {
      if (w.step < e.start) {
        if (w.step < t.births[e.id].step) continue;
        const c = find(w, e.id), tiles = samples(w, c), k = e.side === 1 ? 1 : 0;
        if (tiles[k] === e.tile && w.food[e.tile] && !w.food[tiles[1 - k]] && tileOf(w, c) !== e.tile) {
          earlier.add(e.id * 2 + e.route);
        }
        continue;
      }
      const v = copy(w), c = find(v, e.id);
      if (v.sigA[c] || v.sigB[c]) throw Error('signals');
      v.setPulse(c, n[e.id].with(3, 0).with(4, 0).with(13, 0).with(14, 0));
      while (v.step < e.step) v.stepOnce();
      v.checkInvariants();
      if (v.census().residual !== 0) throw Error('matter');
      const masked = v.alive[c] && v.cid[c] === e.id ? (e.route ? v.sigB : v.sigA)[c] : null;
      const old = checks.find((g) => g[0].id === e.id)!.find((x) => x.route === e.route)!.donors[1]?.result.route;
      if (old && !eq(masked, old.masked)) throw Error('mask mismatch');
      evidence.push({ id: e.id, step: e.step, route: e.route, earlier: earlier.has(e.id * 2 + e.route), masked });
    }
  });
}
if (evidence.length !== winners.length * 2) throw Error('missing cases');
writeFileSync(folder + '/onset-' + seed + '.json', JSON.stringify({ seed, evidence }) + '\n');
