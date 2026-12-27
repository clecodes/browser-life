/**
 * The liveness screen, on seeds 5 and 6 ONLY. Longshot has no rule of its own to set, so the one setting screened is
 * how long the run is. It does not judge whether the line changes.
 *
 *   deno run -A --no-lock experiments/longshot/screen.ts [lengths, default 30000,45000,60000,90000]
 *
 * At each length, on each seed and each arm, the world is "alive" when it is not empty, bodies were both born and
 * died in the last tenth of the run (still turning over), and the line from the largest living body has at least ten
 * links (not frozen).
 *
 * The rule for picking, written before the screen ran: take the LONGEST length that is alive on both seeds and both
 * arms and whose main-arm line has at most 112 links on both seeds. The film gives every body on the line the same
 * time and lasts at most 56 seconds, so 112 links is half a second each; more links than that and no single body can
 * be watched. If no length passes, take the shortest one that is alive.
 */
import { FirstPass, chainFaults, defaultLongshotConfig, framesPerLink, pickSurvivor, walkBack } from '../../apps/lab/src/longshot/kernel.ts';

const lengths = (Deno.args[0] ?? '30000,45000,60000,90000').split(',').map(Number).sort((a, b) => a - b);
const MAX_LINKS = 112;
interface Row { seed: number; control: boolean; length: number; bodies: number; bornLate: number; diedLate: number; links: number; per: number; alive: boolean }
const rows: Row[] = [];

for (const seed of [5, 6]) for (const control of [false, true]) {
  const cfg = { ...defaultLongshotConfig(seed), steps: lengths[lengths.length - 1]!, control };
  const one = new FirstPass(cfg);
  // Births and deaths so far, read at nine tenths of each length.
  const lateSteps = new Set(lengths.map((L) => Math.floor(L * 0.9)));
  const marks = new Map<number, { births: number; deaths: number }>();
  for (const L of lengths) {
    while (one.world.step < L) {
      if (lateSteps.has(one.world.step)) marks.set(one.world.step, { births: one.world.births, deaths: one.world.deaths });
      one.stepOnce();
    }
    const m = marks.get(Math.floor(L * 0.9))!;
    const survivor = pickSurvivor(one.world);
    let links = 0;
    if (survivor) {
      const chain = walkBack(one.ledger, survivor.id, L);
      const faults = chainFaults(chain, one.ledger, L);
      if (faults.length) throw new Error(`seed ${seed}: the chain is broken at ${L}: ${faults.join('; ')}`);
      links = chain.length;
    }
    const bornLate = one.world.births - m.births, diedLate = one.world.deaths - m.deaths;
    const row: Row = {
      seed, control, length: L, bodies: one.world.bodies.length, bornLate, diedLate, links, per: framesPerLink(links, cfg),
      alive: one.world.bodies.length > 0 && bornLate > 0 && diedLate > 0 && links >= 10,
    };
    rows.push(row);
    console.log(`seed ${seed} ${control ? 'control' : 'main   '} length ${String(L).padStart(6)}: ${String(row.bodies).padStart(3)} bodies, last tenth ${bornLate} born ${diedLate} died, line ${String(links).padStart(3)} links (${row.per} frames each) ${row.alive ? 'alive' : 'NOT ALIVE'}`);
  }
  one.close();
}

const alive = (L: number) => rows.filter((r) => r.length === L).every((r) => r.alive);
const short = (L: number) => rows.filter((r) => r.length === L && !r.control).every((r) => r.links <= MAX_LINKS);
const passing = lengths.filter((L) => alive(L) && short(L));
const pick = passing.length ? passing[passing.length - 1]! : lengths.find(alive);
console.log(`settings tried: ${lengths.length} (run lengths ${lengths.join(', ')}), on seeds 5 and 6, both arms`);
console.log(`alive on both seeds and both arms: ${lengths.filter(alive).join(', ') || 'none'}`);
console.log(`alive and at most ${MAX_LINKS} links on the main arm: ${passing.join(', ') || 'none'}`);
console.log(pick === undefined ? 'pick: none; the host is not alive at any length tried' : `pick: ${pick} steps`);
const dir = new URL('../../runs/ideas-2026-12-24/longshot/', import.meta.url).pathname;
Deno.mkdirSync(dir, { recursive: true });
Deno.writeTextFileSync(`${dir}screen.json`, JSON.stringify({ lengths, maxLinks: MAX_LINKS, rows, pick: pick ?? null }, null, 1));
