// "What size is worth" on /softroam3d/: the select in the page, and the page code that carries the choice to both
// simulations and to "Check against CPU". page.ts runs at import, so these read its source as text.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ROAM3D_SIZE_RULES } from '../src/softroam3d/worker-protocol.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('softroam3d/index.html');
const page = read('src/softroam3d/page.ts');

it('offers exactly the four size rules, both selected, each option said in plain words', () => {
  const select = html.match(/<select id="size"[^>]*>([\s\S]*?)<\/select>/);
  expect(select).not.toBeNull();
  const options = [...select![1]!.matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)];
  expect(options.map((o) => o[1])).toEqual([...ROAM3D_SIZE_RULES]);
  expect(options.filter((o) => /\bselected\b/.test(o[2]!)).map((o) => o[1])).toEqual(['both']);
  for (const o of options) expect(o[3]!.trim().split(/\s+/).length).toBeGreaterThan(1);
  expect(html.match(/What size is worth/g)).toHaveLength(2); // the label, and the intro sentence's quote
  expect(html).toContain('<label for="size">What size is worth</label>');
  expect(html).toContain('aria-describedby="size-note"');
  expect(html).toContain('id="size-note"');
});

it('carries the choice to both simulations and to the CPU check under the same option', () => {
  expect(page).toMatch(/createGpuProvider\(\{[^}]*kinds: effectiveKinds\(\),\s*size: sizeRule/);
  expect(page).toMatch(/createWorkerProvider\(\{[^}]*kinds: effectiveKinds\(\), size: sizeRule/);
  const req = page.slice(page.indexOf('const req: MainToWorker'));
  expect(req.slice(0, 400)).toContain("...(effectiveKinds() ? { kinds: true } : {})");
  expect(req.slice(0, 400)).toContain("...(sizeRule !== 'none' ? { size: sizeRule } : {})");
  expect(page).not.toMatch(/kinds: kindsEnabled/);
});

it('reads and writes ?size=, defaults to both, and re-founds on a change', () => {
  expect(page).toContain("parseRoam3dSizeRule(query.get('size')) ?? ROAM3D_PAGE_DEFAULT_SIZE");
  expect(page).toContain("url.searchParams.set('size', sizeRule)");
  expect(page).toMatch(/sizeSelect\.addEventListener\('change'[\s\S]*session\.switchBackend\(target\)/);
  expect(page).toContain('sizeRule === ROAM3D_PAGE_DEFAULT_SIZE');
});

it('turns the kind-of-cell choice off while engulfing and says why', () => {
  expect(page).toContain('return useDemo || !controlsUsable || roam3dSizeEngulfs(sizeRule)');
  expect(page).toContain('kindsSelect.disabled = kindsDisabled();');
  expect(page).toContain('Off while big bodies engulf small ones');
});

it('refreshes the Kinds select from the current size rule on every world sync, so a failed size switch re-enables it', () => {
  const sync = page.slice(page.indexOf('function syncWorldUi'));
  expect(sync.slice(0, 600)).toContain('kindsSelect.disabled = kindsDisabled();');
  expect(page).not.toContain('if (roam3dSizeEngulfs(sizeRule)) kindsSelect.disabled = true;');
});

it('says engulfing needs both bodies past the seal, not only the smaller one', () => {
  expect(page).toContain('once both bodies are 150 steps old');
  expect(html).toContain('once both bodies are 150 steps old');
  expect(page).not.toContain('once the smaller one is 150 steps old');
});

it('puts the old size rule back (select, URL, config) when the new provider fails to start', () => {
  const change = page.slice(page.indexOf("sizeSelect.addEventListener('change'"));
  expect(change.slice(0, 1600)).toMatch(/session\.switchBackend\(target\)\.then\(\(ok\) => \{\s*if \(!ok && seq === sizeSwitchSeq\) applySize\(prev\);/);
  expect(html).toContain('It starts with both');
});
