/** Feed and film copies of the actual family with identical anatomy, initial reserves and heading.
 * The original tank keeps all its randomness. The isolated swims suppress random turns and wear. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { roamHash, SOFT_U, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { ROAM_PLANS } from '../../apps/lab/src/softroam/view.ts';
import { bend, carried } from './steering-memory.ts';
import { family, relatives } from './steering-patches-contest.ts';
import { rhythmMovie, rhythmTank } from './steering-patches-rhythm.ts';
import type { Fork } from './steering-patches-fork.ts';
import type { Tank } from './steering-patches.ts';

const cfg = steeringWorld(2, 48, 0, true).cfg;
export function meal(net: number[], radius: number, side = 1) {
  const w = new SoftRoamWorld({
    ...cfg,
    maxCells: 32,
    startPatches: 1,
    patchRadius: radius,
    patchEvery: 5000,
    turnMax: 0,
    life: undefined,
  });
  // The one initial patch uses the kernel's CH_FOUND. Center coordinates refer to tile centers.
  const h = roamHash(cfg.seed, 0, 0, 40);
  const x = h % 64, y = (h >>> 16) % 64;
  const dx = radius + 3, dy = side * (radius + 1);
  const wrap = (n: number) => (n + 64) % 64;
  const sx = wrap(x - dx) + .5, sy = wrap(y - dy) + .5;
  const c = w.found(sx * SOFT_U, sy * SOFT_U, [384, 64, -256, 0, 0], 0, 60, w.addPlan(ROAM_PLANS.speck));
  w.heading[c] = 0;
  w.setPulse(c, net);
  const delta = (n: number) => ((n + 96) % 64) - 32;
  const food = [], frames = [];
  for (let i = 0; i < w.food.length; i++) {
    if (w.food[i]) {
      const a = delta(i % 64 - x), b = delta((i >> 6) - y);
      if (a * a + b * b > radius * radius) throw Error('wrong patch');
      food.push([a, b, w.food[i]]);
    }
  }
  const remaining = w.food.slice();
  for (let tick = 0; tick <= 120; tick++) {
    if (tick) w.stepOnce();
    w.checkInvariants();
    const cells = [], updates = [];
    for (let i = 0; i < w.cap; i++) {
      if (w.alive[i]) {
        cells.push([w.cid[i], delta(w.x[i] / SOFT_U - x - .5), delta(w.y[i] / SOFT_U - y - .5)]);
      }
    }
    for (const [a, b] of food) {
      const i = wrap(y + b) * 64 + wrap(x + a);
      if (w.food[i] !== remaining[i]) updates.push([a, b, remaining[i] = w.food[i]]);
    }
    if (w.food.some((n, i) => n !== remaining[i])) throw Error('food outside patch');
    frames.push({ cells, updates });
  }
  return { radius, food, frames, eaten: 1000 - w.census().food };
}

export function cue(net: number[], clear = false) {
  const swims = [-1, 1].map((side) => {
    const raw: number[][] = [];
    const turn = bend(net, side, clear, raw);
    const delta = (n: number) => (((n + 8192) & 16383) - 8192) / SOFT_U;
    const path = raw.map(([x, y]) => [delta(x - raw[0][0]), delta(y - raw[0][1])]);
    return { turn, path };
  });
  return { swims, passes: !clear && carried(net) };
}

export function scenes(run: Tank) {
  const { at, first, both, late, branch } = relatives(run);
  const direct = at(9723);
  function restored(net: number[], j: number) {
    const copy = net.with(j, 0).with(j, net[j]);
    if (JSON.stringify(cue(net)) !== JSON.stringify(cue(copy))) throw Error('failed to restore');
    return copy;
  }
  const oldCut = (n: number[]) => n.with(4, 0);
  const lost = oldCut(late).with(14, 0);
  const repaired = lost.with(14, late[14]);
  if (JSON.stringify(cue(repaired)) !== JSON.stringify(cue(oldCut(late)))) throw Error('late repair');
  const ids = [12, 978, 1043, 5470, 5596, 9723, 9937, 19533];
  const screens = [
    {
      title: 'The first two-sided turn',
      note: 'Four steps of food, then 36 steps in empty water.',
      nets: [at(12), at(978), first],
      labels: ['Founder', 'Parent 978', 'Daughter 1043'],
    },
    {
      title: 'Does it need the past?',
      note: 'The middle swimmer loses its two signal values when food disappears.',
      nets: [first, first, restored(first, 11)],
      labels: ['Intact', 'Signals cleared', 'Intact replay'],
      clear: 1,
    },
    {
      title: 'An extra way to turn left',
      note: 'Remove the older left input in the last two swims.',
      nets: [at(5470), at(5470).with(13, 0), at(5596).with(13, 0)],
      labels: ['Parent 5470', 'Parent with cut', '5596 with cut'],
    },
    {
      title: 'Now try the other side',
      note: 'The parent and daughter differ by one weight. Both can turn.',
      nets: [direct, both, late],
      labels: ['Parent 9723', 'Daughter 9937', '32 births later'],
    },
    {
      title: 'Cut the older right input',
      note: 'All three swimmers lose the same connection. Watch who keeps turning.',
      nets: [oldCut(direct), oldCut(both), oldCut(late)],
      labels: ['Parent 9723', 'Daughter 9937', '32 births later'],
    },
    {
      title: 'Take both routes away',
      note: 'Replay the same late descendant. Restore only the newer connection.',
      nets: [oldCut(late), lost, repaired],
      labels: ['Older input cut', 'Both cut', 'New one restored'],
    },
    {
      title: 'Undo the first change',
      note: 'Restore the parent’s weight in 1043. Then put the daughter’s weight back.',
      nets: [first, first.with(11, 0), restored(first, 11)],
      labels: ['Daughter 1043', 'Change undone', 'Restored'],
    },
  ];
  const broken = at(11653);
  screens.push({
    title: 'A real copy error breaks the older input',
    note: 'Replay the newborn, remove the remaining route, then restore it.',
    nets: [broken, broken.with(14, 0), restored(broken, 14)],
    labels: ['Newborn 11653', 'Backup removed', 'Restored'],
  });
  return {
    cards: screens.map(({ title, note, nets, labels, clear }) => ({
      title,
      note,
      labels,
      paths: nets.map((n, i) => cue(n, clear === i)),
    })),
    meals: ids.map((id) => ({ id, tanks: [1, 8].map((r) => meal(at(id), r)) })),
    line: branch.map((id) => ({ id, step: run.births[id].step, ...cue(at(id)) })),
  };
}
if (import.meta.main) {
  const [dir, mode] = argv.slice(2);
  const read = (name: string) => JSON.parse(readFileSync(dir + '/' + name + '.json', 'utf8'));
  const data = scenes(read(family));
  if (mode === 'check') {
    console.log(data.meals.map((m) => [m.id, ...m.tanks.map((t) => t.eaten)]));
    for (const card of data.cards) {
      console.log(
        card.title,
        ...card.paths.map((t) => t.swims.map((s) => s.turn).join('/')),
      );
    }
  } else {
    const { film }: Fork = read('fork');
    const results = read('results');
    const html = readFileSync(new URL('./steering-patches-watch.html', import.meta.url), 'utf8');
    const rhythm = rhythmMovie(read(rhythmTank));
    writeFileSync(
      dir + '/watch.html',
      html.replace('__DATA__', () => JSON.stringify({ ...data, film, results, rhythm })),
    );
  }
}
