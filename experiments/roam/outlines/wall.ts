/** Draws map.ts's answers as one self-contained page: deno run -A --no-lock experiments/roam/outlines/wall.ts --in dir --out file.html */
const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
// deno-lint-ignore no-explicit-any
const read = async (n: string): Promise<any> => JSON.parse(await Deno.readTextFile(`${args.in}/${n}.json`));
interface O { art: string; size: number; chance: number; fertile: boolean; capped: boolean; steady: boolean }
const f = await read('founder');
const l = await read('ladder');
const evolved = new Map<string, number[]>();
for (const e of f.evolved) evolved.set(e.art, [...(evolved.get(e.art) ?? []), e.seed]);

function body(art: string, px: number): string {
  const rows = art.split('/');
  let d = '';
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') d += `M${x} ${y}h1v1h-1z`; }));
  return `<svg width="${rows[0].length * px}" height="${rows.length * px}" viewBox="0 0 ${rows[0].length} ${rows.length}"><path d="${d}"/></svg>`;
}
const pct = (c: number) => (c >= 0.0995 ? `${Math.round(100 * c)}%` : c >= 0.001 ? `${(100 * c).toFixed(1)}%` : '<0.1%');
function tile(o: O, px: number, label: boolean): string {
  const won = o.fertile ? evolved.get(o.art) : undefined;
  const why = `${o.size} cells, ${pct(o.chance)} of errors${o.fertile ? '' : ', cannot breed'}${o.capped ? ', stopped only by the 32-cell limit' : ''}${o.steady ? '' : ', changes with the order its cells divide'}${won ? `, took hold in evolving world ${[...new Set(won)].join(', ')}` : ''}`;
  return `<span class="t${won ? ' won' : ''}${o.fertile ? '' : ' dead'}${o.steady ? '' : ' loose'}" title="${why}">${body(o.art, px)}${label ? `<i>${pct(o.chance)}</i>` : ''}</span>`;
}
const wall = (list: O[], px: number, label = false) => `<div class="w">${list.map((o) => tile(o, px, label)).join('')}</div>`;
const bySize = (a: O, b: O) => a.size - b.size || b.chance - a.chance;
const breeds = (r: O[]) => r.filter((o) => o.fertile);
const free = breeds(f.ring2).filter((o) => !o.capped).sort(bySize);
const capped = breeds(f.ring2).filter((o) => o.capped).sort((a, b) => b.chance - a.chance);
const p = (x: number) => `${Math.round(100 * x)}%`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>What a Roam body can turn into</title><style>
:root{color-scheme:light dark}
body{margin:0 auto;max-width:1100px;font:15px/1.5 var(--font-sans,system-ui,sans-serif);color:var(--foreground,CanvasText)}
h2{font-size:17px;margin:32px 0 4px}p{margin:0 0 12px;max-width:68ch}
.w{display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px 12px}
.t{display:inline-flex;flex-direction:column;align-items:center;gap:4px}.t i{font:12px/1 var(--font-sans,system-ui,sans-serif);opacity:.75}
svg{display:block}path{fill:var(--foreground,CanvasText);stroke:var(--background,Canvas);stroke-width:.12;opacity:.62}
.won path{fill:var(--warning,#d97706);opacity:1}.dead path{opacity:.24}
.key{display:flex;flex-wrap:wrap;gap:6px 20px;font-size:13px;margin:8px 0}.key span{display:inline-flex;gap:6px;align-items:center}
details{margin-top:20px}summary{cursor:pointer;font-weight:600}
</style></head><body>
<h2 style="margin-top:4px">The founder</h2>
<div class="w">${tile({ art: f.art, size: 8, chance: f.one.unchanged, fertile: true, capped: false, steady: true }, 12, false)}</div>
<div class="key"><span class="won"><svg width="12" height="12" viewBox="0 0 1 1"><path d="M0 0h1v1H0z"/></svg> took hold in an evolving world</span><span><svg width="12" height="12" viewBox="0 0 1 1"><path d="M0 0h1v1H0z"/></svg> can breed</span><span class="dead"><svg width="12" height="12" viewBox="0 0 1 1"><path d="M0 0h1v1H0z"/></svg> cannot breed</span></div>
<h2>One copy error away: all ${f.ring1.length} results</h2>
<p>${p(f.one.unchanged)} of errors leave the founder's outline as it was, ${p(f.one.sterile)} leave a body that cannot breed, and ${p(f.one.newFertile)} give a new outline that can. The number under each body is the share of errors that grow it.</p>
${wall([...breeds(f.ring1).sort((a, b) => b.chance - a.chance), ...f.ring1.filter((o: O) => !o.fertile)], 7, true)}
<h2>Two copy errors away: ${free.length} outlines that breed and stop growing by themselves</h2>
<p>Smallest first.</p>
${wall(free, 5)}
<details><summary>${capped.length} more that stop only at the 32-cell limit we set</summary><p>Many of these change if the cells divide in a different order.</p>${wall(capped, 3)}</details>
<details><summary>Starting from the ladder instead: ${l.ring1.length} results one error away</summary><p>The ladder is itself one error from the founder. ${p(l.one.unchanged)} of errors leave it as it was.</p>${wall([...breeds(l.ring1).sort((a, b) => b.chance - a.chance), ...l.ring1.filter((o: O) => !o.fertile)], 5, true)}</details>
</body></html>`;
await Deno.writeTextFile(args.out, html);
console.log(html.length, 'bytes;', [...evolved].map(([a, s]) => `${a} (${s}) ring1=${breeds(f.ring1).some((o) => o.art === a)} free2=${free.some((o) => o.art === a)}`).join('\n'));
