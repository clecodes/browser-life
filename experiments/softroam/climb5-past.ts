/**
 * The chains of one run of rung4-reading.ts as the lab page takes them (`ChainPast` in forms-view.ts): all cells, and those in each chain, at the end of every spell, and the digest the
 * run ended with, by which the page knows the dish is that run's. It goes beside the kept dish of that run in apps/lab/src/softroam/dishes, so the strip under the dish shows what came before it was kept. It scores nothing.
 *   deno run -A --no-lock experiments/softroam/climb5-past.ts runs.jsonl WORLD seed > dish.json
 */
import { readFileSync } from 'node:fs';
const [file, world, seed] = Deno.args;
const runs = readFileSync(file, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)).filter((r) => r.world === world && r.ov === '{}' && r.arm === 'world' && r.seed === Number(seed));
if (runs.length !== 1) throw new Error(`${runs.length} runs of ${world} seed ${seed}`);
const spells: { cells: number; chains: Record<string, [number, number]> }[] = runs[0].spells;
const chains: Record<string, number[]> = {};
for (const k of [...new Set(spells.flatMap((s) => Object.keys(s.chains)))].sort()) chains[k] = spells.map((s) => s.chains[k]?.[0] ?? 0);
console.log(JSON.stringify({ digest: runs[0].digest, cells: spells.map((s) => s.cells), chains }));
