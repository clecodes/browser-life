import { alone, type GrowthFrame } from './alone.ts';

export interface Recording {
  size: number;
  interval: number;
  /** Each snapshot is a list of bonded bodies, each [plan, ...occupied tiles]. */
  frames: number[][][];
  /** Plan id -> [parent, first step visible, ...16 instructions]. */
  plans: Record<number, number[]>;
}

// Hand-picked bodies, indexed within each snapshot. The four plans lie on one line of descent.
export const chapters = [
  { name: 'Bricks', step: 15000, body: 117, art: '##/##/##/##', colour: '#9dc4ff' },
  { name: 'Thin hooks', step: 70000, body: 224, art: '#.../####/.###', colour: '#f4a586' },
  { name: 'Bent bodies', step: 135000, body: 164, art: '#../###/.##/##.', colour: '#b5a5f7' },
  { name: 'Arrowheads', step: 245000, body: 124, art: '#..../#####/.###./.###.', variant: '#..../#####/.###./####.', colour: '#97e5bc' },
];

export function points(art: string): number[][] {
  return art.split('/').flatMap((row, y) => [...row].flatMap((c, x) => c === '#' ? [[x, y]] : []));
}

// Match exact silhouettes, allowing rotation and reflection. A body can straddle either seam.
function key(cells: number[][]): string {
  const x0 = Math.min(...cells.map(p => p[0]));
  const y0 = Math.min(...cells.map(p => p[1]));
  return cells.map(([x, y]) => (x - x0) * 128 + y - y0).sort((a, b) => a - b).join();
}
const outlines = new Map<string, number>();
const lengths = new Set<number>();
function register(art: string, i: number) {
  let cells = points(art);
  lengths.add(cells.length);
  for (let r = 0; r < 4; r++) {
    outlines.set(key(cells), i);
    outlines.set(key(cells.map(([x, y]) => [-x, y])), i);
    cells = cells.map(([x, y]) => [y, -x]);
  }
}
chapters.forEach(({ art, variant }, i) => {
  register(art, i);
  if (variant) register(variant, i);
});

export function chapterOf(body: number[], size: number): number {
  if (!lengths.has(body.length - 1)) return -1;
  const near = (d: number) => (d + 1.5 * size) % size - size / 2;
  return outlines.get(key(body.slice(1).map(tile => [
    near(tile % size - body[1] % size), near(Math.floor(tile / size) - Math.floor(body[1] / size)),
  ]))) ?? -1;
}

export function ancestry(record: Recording, id: number): number[] {
  const ids = [];
  while (id) {
    ids.push(id);
    id = record.plans[id][0];
  }
  return ids.reverse();
}

export function grow(plan: number[]) {
  const frames: GrowthFrame[] = [];
  const form = alone({ start: 'grown-blocks' }, plan, frames);
  return { frames, form };
}

const acts = ['keep ahead', 'keep right', 'keep behind', 'keep left',
  'release ahead', 'release right', 'release behind', 'release left', 'rest'];

// c3t02 changes exactly one field per copy error. Keep silent edits visible too.
export function mutation(parent: number[], child: number[]) {
  const mode = child.findIndex((entry, i) => entry !== parent[i]);
  const a = parent[mode], b = child[mode];
  const shift = ((a ^ b) & 15) ? 0 : ((a ^ b) & 240) ? 4 : 8;
  const describe = (entry: number) => shift ? 'mode ' + ((entry >>> shift) & 15) : acts[entry & 15];
  const field = shift === 0 ? 'action' : shift === 4 ? 'kept daughter’s first mode' : 'cell’s next mode';
  const reverted = child.slice();
  reverted[mode] = a;
  return { mode, field, before: describe(a), after: describe(b), reverted };
}

export function position(record: Recording, hash: string) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const index = (name: string, length: number, fallback: number) => {
    const v = Number(params.get(name));
    return params.get(name) && Number.isInteger(v) && v >= 0 && v < length ? v : fallback;
  };
  const frame = index('frame', record.frames.length, chapters[3].step / record.interval);
  const bodies = record.frames[frame];
  const chapter = chapters.find(c => c.step === frame * record.interval);
  const pick = chapter?.body ?? bodies.reduce((best, b, i) => b.length > bodies[best].length ? i : best, 0);
  const body = index('body', bodies.length, pick);
  const line = ancestry(record, bodies[body][0]);
  const edge = index('edge', line.length, line.length - 1);
  return { frame, body, line, edge, undo: edge > 0 && params.get('undo') === '1' };
}
