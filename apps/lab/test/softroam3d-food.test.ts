// "Where food falls" on /softroam3d/: the select in the page, the config it builds, and the page code that carries the
// choice to both simulations and to "Check against CPU". page.ts runs at import, so its source is read as text.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { roam3dConfigForWorld, roam3dParamsKey, Roam3dWorld } from '@bl/softroam3d-ref';
import {
  foundRoam3dPageWorld,
  parseRoam3dFood,
  ROAM3D_FOODS,
  ROAM3D_DRIFT_OVERRIDES,
  ROAM3D_GROUNDS_OVERRIDES,
  ROAM3D_PAGE_DEFAULT_FOOD,
  roam3dPageConfig,
  KernelWorkerController,
  type WorkerToMain,
} from '../src/softroam3d/worker-protocol.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('softroam3d/index.html');
const page = read('src/softroam3d/page.ts');

it('offers exactly the three food choices, the default selected, each said in plain words', () => {
  const select = html.match(/<select id="food"[^>]*>([\s\S]*?)<\/select>/);
  expect(select).not.toBeNull();
  const options = [...select![1]!.matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)];
  expect(options.map((o) => o[1])).toEqual([...ROAM3D_FOODS]);
  expect(options.filter((o) => /\bselected\b/.test(o[2]!)).map((o) => o[1])).toEqual([ROAM3D_PAGE_DEFAULT_FOOD]);
  for (const o of options) expect(o[3]!.trim().split(/\s+/).length).toBeGreaterThan(1);
  expect(html).toContain('<label for="food">Where food falls</label>');
  expect(html).toContain('aria-describedby="food-note"');
  expect(html).toContain('id="food-note"');
});

it('says in the note what the numbers in the config are', () => {
  expect(ROAM3D_GROUNDS_OVERRIDES).toEqual({ grounds: 8, groundsHold: 8000 });
  const note = page.slice(page.indexOf('const FOOD_NOTES'), page.indexOf('/** World select'));
  expect(note).toContain('8 feeding grounds');
  expect(note).toContain('8,000 steps');
  expect(note).toContain('only where they land changes');
  expect(html).toContain('On 8 feeding grounds that move');
  // The HTML's first note is the default choice's note.
  expect(ROAM3D_PAGE_DEFAULT_FOOD).toBe('grounds');
  const first = note.match(/grounds: '([^']+)'/)![1]!;
  expect(first).toContain('This is the default.');
  expect(html).toContain(`<p id="food-note" class="help">${first}</p>`);
});

it('parses the URL value and refuses anything else', () => {
  expect(parseRoam3dFood('grounds')).toBe('grounds');
  expect(parseRoam3dFood('EVERYWHERE')).toBe('everywhere');
  for (const v of [null, undefined, '', '1', 'ground']) expect(parseRoam3dFood(v)).toBeNull();
});

it('drift adds the three drifting-grounds keys and says its numbers in the note', () => {
  expect(ROAM3D_DRIFT_OVERRIDES).toEqual({ grounds: 8, groundsHold: 1_000_000, groundsDrift: 256, flow: 1 / 8 });
  expect(parseRoam3dFood('Drift')).toBe('drift');
  for (const world of ['tank', 'cube512'] as const) {
    expect(roam3dPageConfig(world, 7, false, 'both', 'drift')).toEqual({ ...roam3dPageConfig(world, 7, false, 'both'), ...ROAM3D_DRIFT_OVERRIDES });
  }
  const note = page.slice(page.indexOf('const FOOD_NOTES'), page.indexOf('/** World select'));
  const drift = note.match(/drift: '([^']+)'/)![1]!;
  expect(drift).toContain('8 feeding grounds');
  expect(drift).toContain('every 256 steps');
  expect(drift).toContain('8 times faster');
  expect(drift).toContain('experiment');
  const w = foundRoam3dPageWorld('tank', 3, false, 'both', 'drift'), g = foundRoam3dPageWorld('tank', 3, false, 'both', 'grounds');
  expect(w.paramsKey).toMatch(/grounds=8,groundsHold=1000000,groundsDrift=256$/);
  expect(w.paramsKey).toContain('flowQ10=128,');
  w.advance(250); g.advance(250);
  expect(w.digest()).not.toBe(g.digest());
  expect(w.digest()).not.toBe(g.digest());
  expect(w.census().residual).toBe(0);
});

it('leaves the config alone for everywhere and adds only the two keys for grounds', () => {
  for (const world of ['tank', 'cube512'] as const) {
    expect(roam3dPageConfig(world, 7, false, 'none', 'everywhere')).toEqual(roam3dConfigForWorld(world, 7));
    expect(roam3dPageConfig(world, 7, false, 'both')).toEqual(roam3dPageConfig(world, 7, false, 'both', 'everywhere'));
    expect(roam3dPageConfig(world, 7, false, 'both', 'grounds'))
      .toEqual({ ...roam3dPageConfig(world, 7, false, 'both'), grounds: 8, groundsHold: 8000 });
  }
});

it('founds a different world for grounds, the plain preset for everywhere, and both conserve matter', () => {
  const plain = foundRoam3dPageWorld('tank', 3, false, 'none', 'everywhere');
  const grounds = foundRoam3dPageWorld('tank', 3, false, 'none', 'grounds');
  expect(plain.paramsKey).toBe(roam3dParamsKey(new Roam3dWorld(roam3dConfigForWorld('tank', 3)).params));
  expect(grounds.paramsKey).toContain('grounds=8,groundsHold=8000');
  expect(plain.paramsKey).not.toContain('grounds');
  // Founding is the same; the worlds part where the snow lands.
  expect(grounds.digest()).toBe(plain.digest());
  plain.advance(120);
  grounds.advance(120);
  expect(grounds.digest()).not.toBe(plain.digest());
  expect(grounds.census().residual).toBe(0);
});

it('the worker founds the same world the page config names, for start and for the CPU check', () => {
  const posts: WorkerToMain[] = [];
  const c = new KernelWorkerController({ post: (m: WorkerToMain) => { posts.push(m); }, setTimer: () => 0, clearTimer: () => {} });
  c.handleMessage({ type: 'verifyDigest', gen: 1, seed: 3, steps: 60, world: 'tank', size: 'both', food: 'grounds' });
  c.handleMessage({ type: 'verifyDigest', gen: 2, seed: 3, steps: 60, world: 'tank', size: 'both' });
  const [a, b] = posts as Array<Extract<WorkerToMain, { type: 'verifyDigestResult' }>>;
  const want = foundRoam3dPageWorld('tank', 3, false, 'both', 'grounds');
  want.advance(60);
  expect(a!.digest).toBe(want.digest());
  expect(b!.digest).not.toBe(a!.digest);
  // A start founds the world that keeps running: it must carry the choice too.
  const keyAfterStart = (food?: 'grounds'): string => {
    c.handleMessage({ type: 'start', gen: 3, seed: 3, playing: false, pace: 30, world: 'tank', size: 'both', ...(food ? { food } : {}) });
    return (c as unknown as { world: { paramsKey: string } }).world.paramsKey;
  };
  expect(keyAfterStart('grounds')).toBe(want.paramsKey);
  expect(keyAfterStart()).not.toContain('grounds');
});

it('carries the choice to both simulations and to the CPU check', () => {
  expect(page).toMatch(/createGpuProvider\(\{[^}]*size: sizeRule,\s*food: foodRule/);
  expect(page).toMatch(/createWorkerProvider\(\{[^}]*size: sizeRule, food: foodRule/);
  const req = page.slice(page.indexOf('const req: MainToWorker'));
  expect(req.slice(0, 500)).toContain("...(foodRule !== 'everywhere' ? { food: foodRule } : {})");
  expect(read('src/softroam3d/worker-provider.ts')).toContain("...(this.food !== 'everywhere' ? { food: this.food } : {})");
  expect(read('src/softroam3d/gpu-provider.ts')).toContain('roam3dPageConfig(world, seed >>> 0, kinds, size, food, getSteer())');
});

it('reads and writes ?food=, re-founds on a change, and puts the old choice back if the start fails', () => {
  expect(page).toContain("parseRoam3dFood(query.get('food')) ?? ROAM3D_PAGE_DEFAULT_FOOD");
  expect(page).toContain("url.searchParams.set('food', foodRule)");
  const change = page.slice(page.indexOf("foodSelect.addEventListener('change'"));
  expect(change.slice(0, 1200)).toMatch(/session\.switchBackend\(target\)\.then\(\(ok\) => \{\s*if \(!ok && seq === foodSwitchSeq\) applyFood\(prev\);/);
  expect(page).toContain('foodSelect.disabled = useDemo || !usable;');
});
