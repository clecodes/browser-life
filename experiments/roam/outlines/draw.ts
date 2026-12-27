/**
 * Six bodies drawn by lot from the wall, to be let into a living world (docs/roam-outlines-2026-12-24/RELEASE.md).
 *
 *   deno run -A --no-lock experiments/roam/outlines/draw.ts --in runs/roam-outlines --out runs/roam-outlines/drawn.json
 *
 * The pot: outlines within two copy errors of the founder that breed, stop growing by themselves, come out the same in
 * three orders of cell division, are another kind than the founder and are not among the climb's inventions. Taken in
 * the order of a hash of their outline; one that is the same kind as a body already drawn is passed over.
 */
import { draw, pot } from './lot.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const d = JSON.parse(await Deno.readTextFile(`${args.in}/founder.json`));
const list = pot(d.ring2, d.art, d.evolved.map((e: { art: string }) => e.art));
const drawn = draw(list, 6, 20261224);
await Deno.writeTextFile(args.out, JSON.stringify({ pot: list.length, founder: { art: d.art, plan: d.plan }, drawn }, null, 1));
console.log(`${list.length} in the pot`);
for (const o of drawn) console.log(`${o.size} cells\n${o.art.replaceAll('/', '\n')}\n`);
