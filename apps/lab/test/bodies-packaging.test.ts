import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { expectPublicPage } from './support/public-page.ts';
const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

// The bodies page is public since 27 Nov 2026: built, shipped, indexable, in the sitemap, and reached from its result.
it('ships the bodies page with the site', () => {
  expectPublicPage('bodies', 'bodies: r("./bodies/index.html")', ['bodies-model']);
  expect(read('apps/lab/vite.config.ts')).toContain('return "bodies-model"');
  const html = read('apps/lab/bodies/index.html');
  expect(html).toMatch(/<title>[^<]+<\/title>/);
  expect(html).toContain('src="/src/bodies/page.ts"');
});
it('is reached from its result, the story and its reach on the home page, and stays out of the lab\'s jar catalogue', () => {
  for (const f of ['apps/lab/src/experiments/ledger.ts', 'apps/lab/story/index.html']) expect(read(f), f).toContain('/bodies/');
  // Since 29 Nov 2026 the home page draws the story's reach chart (from ladder.ts), and the Worlds page lists the story's
  // world pages (site-chrome.ts). It is still a prototype, not one of the lab's jars: the jar catalogue does not offer it.
  expect(read('apps/lab/index.html')).toContain('href="/bodies/"');
  expect(read('apps/lab/src/worlds.ts')).not.toContain('/bodies/');
});

// The other prototype pages opened the same day; /dropgenes/ is held by dropgenes-viewer.test.ts.
it('ships the vesicle and oligomer pages with the site', () => {
  expectPublicPage('vesicle', 'vesicle: r("./vesicle/index.html")', ['vesicle-model']);
  expectPublicPage('oligomer', 'oligomer: r("./oligomer/index.html")', ['oligomer-model']);
});
