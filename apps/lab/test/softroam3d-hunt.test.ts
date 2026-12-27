// The hunt stack on /softroam3d/ (super3d scratch line): a fifth "What size is worth" choice that runs on the CPU worker
// only. page.ts runs at import, so its source is read as text.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { roam3dParams } from '@bl/softroam3d-ref';
import { packParams } from '@bl/softroam3d-gpu';
import {
  foundRoam3dPageWorld, parseRoam3dJaws, parseRoam3dSizeRule, ROAM3D_HUNT_STACK_OVERRIDES, ROAM3D_SIZE_RULES, roam3dPageConfig, roam3dSizeHunts, type MainToWorker,
} from '../src/softroam3d/worker-protocol.ts';
import { createWorkerProvider, type WorkerLike } from '../src/softroam3d/worker-provider.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('softroam3d/index.html');
const page = read('src/softroam3d/page.ts');

it('is offered in the size select and parses from the URL', () => {
  const select = html.match(/<select id="size"[^>]*>([\s\S]*?)<\/select>/);
  const options = [...select![1]!.matchAll(/<option value="([^"]+)"/g)].map((o) => o[1]);
  expect(options).toEqual([...ROAM3D_SIZE_RULES]);
  expect(parseRoam3dSizeRule('HUNT')).toBe('hunt');
  expect(roam3dSizeHunts('hunt')).toBe(true);
  expect(roam3dSizeHunts('both')).toBe(false);
});

it('builds the stack whatever the kinds choice, with the food choice on top', () => {
  for (const kinds of [false, true]) {
    const cfg = roam3dPageConfig('tank', 3, kinds, 'hunt', 'grounds');
    expect(cfg).toMatchObject({ ...ROAM3D_HUNT_STACK_OVERRIDES, grounds: 8 });
    const p = roam3dParams(cfg);
    expect(p).toMatchObject({ hunters: 1, preyHi: 16, hunterThrust: 2, hunterLeak: 8, steerOn: 1, kinds: 1, sight: 6, wearShelter: 3 });
  }
});

it('the GPU twin refuses the stack, and the page sends it to the CPU worker', () => {
  expect(() => packParams(roam3dParams(roam3dPageConfig('tank', 3, true, 'hunt', 'grounds')))).toThrow(/reference-kernel-only/);
  expect(page).toMatch(/backendFor = \(requested: SimBackend\): SimBackend => \(!preset\.allowCpu \? 'gpu' : roam3dSizeHunts\(sizeRule\) \? 'cpu' : requested\)/);
  expect(page).toContain('if (!preset.allowCpu && roam3dSizeHunts(sizeRule)) { sizeRule = ROAM3D_PAGE_DEFAULT_SIZE;');
});

it('founds and runs with matter conserved, and hunters appear', () => {
  const w = foundRoam3dPageWorld('tank', 3, true, 'hunt', 'grounds');
  w.advance(300);
  expect(w.residual()).toBe(0);
  expect(w.census().mouths).toBeGreaterThan(0);
});

it('the drag on a mouth is a dev option that counts only in the hunt stack; without it the stack is unchanged', () => {
  const bare = roam3dPageConfig('tank', 3, true, 'hunt', 'grounds');
  expect(bare).not.toHaveProperty('mouthDrag');
  expect(roam3dPageConfig('tank', 3, true, 'hunt', 'grounds', false, 128)).toEqual({ ...bare, mouthDrag: 128 });
  expect(roam3dPageConfig('tank', 3, true, 'both', 'grounds', false, 128)).not.toHaveProperty('mouthDrag');
  expect(['128', '193', '-1', '1.5', '', null].map(parseRoam3dJaws)).toEqual([128, 0, 0, 0, 0, 0]);
  expect(page).toContain("import.meta.env.DEV ? parseRoam3dJaws(query.get('jaws')) : 0");
  expect(page).toContain("import.meta.env.DEV && query.get('paint') === 'off'");
});

it('sends the drag to the worker, which founds the world with it', () => {
  const posts: MainToWorker[] = [];
  const worker = { postMessage: (m: MainToWorker) => { posts.push(m); }, terminate: () => {}, onmessage: null, onerror: null, onmessageerror: null };
  const provider = createWorkerProvider({ kinds: true, size: 'hunt', food: 'grounds', getJaws: () => 128, createWorker: () => worker as unknown as WorkerLike });
  void provider.start(3);
  expect(posts.at(-1)).toMatchObject({ type: 'start', size: 'hunt', jaws: 128 });
  expect(foundRoam3dPageWorld('tank', 3, true, 'hunt', 'grounds', false, 128).params.mouthDrag).toBe(128);
});
