import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { expectPublicPage } from './support/public-page.ts';
const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

// Kin is public since 17 Dec 2026: a full-screen tank, reached from its result, chapter 11 and the home page.
it('ships the Kin tank with the site', () => {
  expectPublicPage('kin', 'kin: r("./kin/index.html")');
  expect(read('apps/lab/kin/index.html')).toContain('src="/src/emergence/r10/main.ts"');
});

it('quotes both runs, never the better one alone', () => {
  const html = read('apps/lab/kin/index.html').replace(/\s+/g, ' ');
  expect(html).toContain('Started this way on sixteen tanks, twelve still had at least ten hunters and ten sippers');
  expect(html).toContain('seven of the first eight, then five of eight on new seeds');
});

it('is linked from the home page, the story and the journal', () => {
  for (const page of ['index.html', 'story/index.html', 'research/index.html']) expect(read(`apps/lab/${page}`), page).toContain('href="/kin/"');
});
