import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { expectPublicPage } from './support/public-page.ts';
const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

// The fold page is public-ready since 15 Dec 2026: built, shipped, indexable, in the sitemap, and reached from its
// result and from chapter 8 of the story, which cites it. It is not one of the ladder's seven worlds.
it('ships the fold page with the site', () => {
  expectPublicPage('fold', 'fold: r("./fold/index.html")', ['fold-model']);
  expect(read('apps/lab/vite.config.ts')).toContain('return "fold-model"');
  const html = read('apps/lab/fold/index.html');
  expect(html).toMatch(/<title>[^<]+<\/title>/);
  expect(html).toContain('src="/src/fold/page.ts"');
  expect(html).not.toMatch(/noindex|not linked from the site|dev prototype/);
});

it('says what its result found, in the ledger\'s words, and what it did not show', () => {
  const html = read('apps/lab/fold/index.html');
  const ledger = read('apps/lab/src/experiments/ledger.ts');
  const row = /card: "(Fold: [^"]+)", label: "([^"]+)", date: "([^"]+)",\s*answer: "([^"]+)"/.exec(ledger);
  expect(row).not.toBeNull();
  const [, card, label, date, answer] = row!;
  expect(html).toContain(`<strong>${card}</strong> <span class="found-label">${label} · ${date}</span> ${answer}</p>`);
  expect(html.match(/class="found-label"/g)).toHaveLength(1);
  expect(html).toContain('href="/research/"');
  expect(html).toContain('What it did not show');
  // Not confirmed on fresh seeds (DECISIONS D29), so not said.
  expect(html).not.toMatch(/stiffer walls? (gives?|makes?) fewer/i);
});
