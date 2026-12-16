import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { expectPublicPage } from './support/public-page.ts';
it('ships the spatial page with the site: built, kept by the image, served, indexable and in the sitemap', () => {
  expectPublicPage('spatial', 'spatial: r("./spatial/index.html")', ['spatial-']);
});

it('wears the site chrome: shared header, trail, onward links and footer, Day/Night from theme-core, not the page counter', () => {
  const file = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
  const html = file('apps/lab/spatial/index.html');
  for (const marker of ['<!--site:header-->', '<!--site:trail-->', '<!--site:onward-->', '<!--site:footer-->']) expect(html).toContain(marker);
  expect(html).toContain('<main id="main">');
  expect(html).toContain('href="#main"');
  expect(html).not.toContain('/ experiments');
  const entry = file('apps/lab/src/spatial/page.ts');
  expect(entry).toMatch(/import\s+['"]\.\.\/chrome\.css['"]/);
  expect(entry).toMatch(/import\s+['"]\.\.\/theme-core\.ts['"]/);
  expect(entry).not.toMatch(/['"]\.\.\/theme\.ts['"]/);
  const css = file('apps/lab/src/spatial/style.css');
  expect(css).toContain('@import "../tokens.css"');
  expect(css).not.toMatch(/color-scheme:\s*dark|Inter,|#101b21|#14232a/);
});
