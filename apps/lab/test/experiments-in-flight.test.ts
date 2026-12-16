// Regenerate the portable copy with BL_WRITE_LEDGER=1 pnpm vitest run apps/lab/test/experiments-in-flight.test.ts
import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const page = read("../experiments/in-flight/index.html");
const cards = [...page.matchAll(/<article id="pr-(\d+)">([\s\S]*?)<\/article>/g)];

it("links the ledger, branch map, verdict counts and pinned sources to the same entries", () => {
  expect(read("../experiments/index.html")).toContain('href="/experiments/in-flight/"');
  const numbers = cards.map(([, n]) => n);
  expect(new Set(numbers).size).toBe(22);
  const map = page.split('<section id="branches">')[1];
  expect([...map.matchAll(/href="#pr-(\d+)"/g)].map(([, n]) => n)).toEqual(numbers);
  for (const [, n, card] of cards) {
    expect(card).toContain(`href="https://github.com/clecodes/browser-life/pull/${n}"`);
    expect(card).toMatch(/href="https:\/\/github\.com\/clecodes\/browser-life\/blob\/[a-f0-9]{40}\/[^"]+"/);
  }
  const counts = [...page.matchAll(/<dt class="\w+">(\d+) (\w+)<\/dt>/g)];
  const labels = [...page.matchAll(/<p class="verdict \w+">(\w+)<\/p>/g)].map(([, label]) => label);
  expect(labels.sort()).toEqual(counts.flatMap(([, n, label]) => Array(Number(n)).fill(label)).sort());
  expect(labels).toHaveLength(22);
});

it("keeps the offline edition in sync without requiring site scripts or assets", () => {
  const file = new URL("../../../docs/experiments-in-flight.html", import.meta.url);
  const main = page.match(/<main[\s\S]*?<\/main>/)![0].replace('href="/experiments/"', 'href="https://cadence.garden/experiments/"');
  const html = `<!doctype html>
<!-- Generated from apps/lab/experiments/in-flight/index.html by experiments-in-flight.test.ts -->
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Experiments in flight · Cadence Garden</title>
<style>
:root { --surface: #fffefa; --muted: #51534d; --line: #d6d4cb; --radius: 12px; --life: #268456; --sun: #ffca21; --sun-ink: #804d00; }
body { margin: 0 auto; padding: 24px 5%; max-width: 1180px; background: #f5f3ed; color: #24231f; font: 17px/1.55 system-ui, sans-serif; }
a { color: inherit; }
header { border-bottom: 1px solid var(--line); padding-bottom: 32px; }
h1 { font-size: clamp(2rem, 6vw, 4rem); line-height: 1.1; margin: 0; }
${read("../src/experiments/in-flight.css")}</style>
</head>
<body>
    ${main}
</body>
</html>
`;
  expect(html).not.toMatch(/<script|(?:href|src)="\//);
  if (process.env.BL_WRITE_LEDGER === "1") writeFileSync(file, html);
  expect(readFileSync(file, "utf8")).toBe(html);
});
