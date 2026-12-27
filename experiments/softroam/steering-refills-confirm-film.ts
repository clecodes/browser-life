/** Make the first complete local example, including negative outcomes. Never search for a prettier replay. */
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { disk, rule, type Tank } from './steering-refills.ts';
import { type row } from './steering-refills-confirm-score.ts';
import { dir, forks, panel, tank } from './steering-refills-confirm.ts';
import { matched } from './steering-window.ts';
import { find } from './steering-two-meals-encounters.ts';

const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const source = readFileSync(dir + 'results.json');
assert.deepEqual(JSON.parse(readFileSync(dir + 'results.json.stamp', 'utf8')), [
  digest(readFileSync(dir + 'freeze.json')),
  digest(source),
]);
const rows: ReturnType<typeof row>[] = JSON.parse(source.toString()).rows;
assert.deepEqual(rows.map((r) => [r.seed, r.offset]), panel());
type Selection = { site: number; at: number; id: number; kind: string; wanted?: number[]; direct?: number[] };
const picks = new Map<number, Selection[]>();
function add(i: number, p: Selection) {
  if (!picks.has(i)) picks.set(i, []);
  picks.get(i)!.push(p);
}
for (const [i, r] of rows.entries()) {
  const c = r.arms[0].chains.lines[0];
  if (!c) continue;
  add(i, { site: c.site, at: c.start, id: c.ids[0], kind: 'first', wanted: c.ids });
  break;
}
for (const win of [true, false]) {
  for (const i of rows.keys()) {
    const d = forks(i).cases.find((d) => win ? d.original > 0 && d.away === 0 : d.original === 0 && d.away > 0);
    if (!d) continue;
    add(i, { site: d.site, at: d.step, id: d.child, kind: win ? 'local' : 'away', direct: [d.original, d.away] });
    break;
  }
}
for (const [i, r] of rows.entries()) {
  const c = r.arms[0].chains.lines.find((l) => l.both);
  if (!c) continue;
  add(i, { site: c.site, at: c.start, id: c.ids[0], kind: 'both', wanted: c.ids });
  break;
}
function shoot(t: Tank, requests: Selection[]) {
  const w = steeringWorld(t.seed, 48, .3, true, false, 2000, 'short', 1, rule(60));
  assert.equal(w.digest(), t.initial);
  const check = new Map<number, number>(), shots = [];
  for (const request of requests.sort((a, b) => a.at - b.at)) {
    const { at, kind, site, wanted, direct } = request;
    while (w.step < at) {
      w.stepOnce();
      if (w.step % 128 === 0) w.checkInvariants();
      if (check.has(w.step)) assert.equal(w.digest(), check.get(w.step));
    }
    const s = t.sites[site], { x, y, step } = s;
    let id = request.id, moved = 0;
    // If the first parent isn't born at funding, follow the same living predecessor on both sides.
    while (t.births[id].step > at) id = t.births[id].parent;
    find(w, id);
    const from = disk(x, y), to = disk(x + 32, y);
    const shot = matched(w, { ...s, follow: !!direct }, id, 320, (v) => {
      for (const p of v.events.portions) {
        if (p.born !== step - 1 || !p.part) continue;
        assert.equal(p.units, 200);
        assert.equal(p.radius, 1);
        assert.equal(p.x, x);
        assert.equal(p.y, y);
        for (const [j, k] of from.entries()) {
          assert(v.food[k] >= 40);
          v.food[k] -= 40;
          v.food[to[j]] += 40;
        }
        moved++;
      }
    });
    assert.equal(moved, 4 - Math.max(0, Math.ceil((at - step) / 60) - 1));
    check.set(at + 320, shot.left.digest);
    for (const b of shot.left.births) {
      assert.equal(t.births[b.child].step, b.step);
      assert.equal(t.births[b.child].parent, b.parent);
    }
    if (direct) {
      assert.deepEqual([shot.left, shot.right].map((q) => q.births.filter((b) => b.parent === id).length), direct);
    }
    if (wanted) {
      for (let j = 1; j < 4; j++) {
        assert(shot.left.births.some((b) => b.parent === wanted[j - 1] && b.child === wanted[j]));
      }
    }
    const heading = kind === 'first'
      ? 'Four generations in a fresh world'
      : kind === 'both'
      ? 'Two ways to steer, four generations'
      : kind === 'local'
      ? 'A daughter gains a chance to divide'
      : 'When moving the food helps';
    const sub = wanted
      ? 'One opening, five portions. On the right, only the last four portions land elsewhere.'
      : 'Each camera follows the same newborn. On the right, later food lands 32 tiles away.';
    const note = wanted
      ? 'The four swimmers in order are ' + wanted.join(' → ') + '. ' +
        (id !== wanted[0] ? 'Both views begin with their living ancestor ' + id + '. ' : '') +
        (kind === 'both'
          ? 'All four passed the two-route swim test. The test alone cannot show how they found food here.'
          : 'This is the first qualifying chain in draw order. The comparison begins at the opening, before any food can be moved.')
      : 'The newborn divides ' + direct![0] + ' times on the left and ' + direct![1] +
        ' times on the right. This is the first example in draw order where only the ' +
        (kind === 'local' ? 'local' : 'relocated') +
        ' side reproduces. The counters include later generations and births outside the frame.';
    shots.push({
      ...shot,
      kind,
      heading,
      sub,
      note,
      site,
      opening: step,
      labels: ['Food returns here', 'Later food moved'],
    });
  }
  while (w.step < Math.max(...check.keys())) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    if (check.has(w.step)) assert.equal(w.digest(), check.get(w.step));
  }
  w.checkInvariants();
  return shots;
}
const order = ['first', 'local', 'away', 'both'];
const scenes = Array.from(picks).flatMap(([i, p]) => shoot(tank(i, 60), p)).sort((a, b) =>
  order.indexOf(a.kind) - order.indexOf(b.kind)
);
for (const s of scenes) console.log(s.kind, s.seed, s.site, s.id, s.start, s.left.births.length, s.right.births.length);
writeFileSync(dir + 'scenes.json', JSON.stringify(scenes) + '\n');
