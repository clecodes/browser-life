/**
 * Do bodies keep changing in response to each other, or settle? Bodies from two moments of one world are put down in
 * turn in a new world, with no copying errors, and left to it.
 *   deno run -A --no-lock experiments/grapple/times.ts <earlier file> <later file> <seed> [settings as JSON] [late | both]
 * Prints what share of the living descend from the later ones. A half is no difference.
 *
 * The last word lays the later side, or both, down torn to the mouth square, much as most of world 4 came to live. They
 * keep their whole plan, so their daughters and the price of one stay the same. The flesh left off is taken out of the
 * world, so the sky starts with what it would have had. The mouth is a fresh square: bitten ones weigh less.
 *
 * From a file with an even number of bodies only every other one is ever drawn.
 */
import { Body, type Config, DEFAULTS, GrappleWorld, ready } from '../../apps/lab/src/grapple/world.ts';
import { clonePlan, type Plan } from '../../apps/lab/src/grapple/plan.ts';
await ready();
const [early, late, seed, more, laid] = Deno.args;
if (laid && laid !== 'late' && laid !== 'both') throw new Error('the last word is late or both');
const read = (f: string) => (JSON.parse(Deno.readTextFileSync(f)) as { plan: Plan }[]).map((b) => b.plan);
const E = read(early), L = read(late), flip = Number(seed) & 1;
const pick = (a: Plan[], i: number) => a[(i * 7 + Number(seed) * 3) % a.length];
const plans = Array.from({ length: 40 }, (_, i) => ((i + flip) & 1 ? pick(L, i) : pick(E, i)));
const c: Config = { ...DEFAULTS, mutate: 0, ...JSON.parse(more || '{}'), seed: 1000 + Number(seed) };

function layTorn(): GrappleWorld {
  const torn = (i: number) => laid === 'both' || ((i + flip) & 1) === 1;
  const bodies = plans.map((p) => new Body(clonePlan(p)) as { -readonly [K in keyof Body]: Body[K] });
  const off = bodies.reduce((n, b, i) => n + (torn(i) ? 2 * c.tissue * (b.squares.length - 1) : 0), 0);
  const w = new GrappleWorld({ ...c, matter: c.matter - off }, []);
  bodies.forEach((b, i) => {
    const all = b.squares;
    if (torn(i)) b.squares = all.slice(0, 1);
    if (!w.lay(b as Body, ((i + 0.5) / plans.length) * c.width, c.dowry, false) || !torn(i)) return;
    // Now what a body is once its other squares are gone: every square of its plan, and only the mouth's two triangles left.
    const [mouth] = b.corners, left = b.tris;
    b.squares = all; b.corners = all.map((_, k) => (k ? [-1, -1, -1, -1] : mouth)); b.tris = all.flatMap((_, k) => (k ? [null, null] : left));
  });
  return w;
}
const w = laid ? layTorn() : new GrappleWorld(c, plans);
if (w.bodies.length !== plans.length) throw new Error('the sky could not pay for all the founders');
const isLate = new Set(w.bodies.filter((_, i) => (i + flip) & 1).map((b) => b.family));
for (let i = 0; i < 9000; i++) w.stepOnce();
if (w.residual()) throw new Error(`matter off by ${w.residual()}`);
const n = w.bodies.filter((b) => isLate.has(b.family)).length;
console.log(JSON.stringify({ early: early.split('/').pop(), late: late.split('/').pop(), seed: Number(seed), more, laid_torn: laid, late_share: w.bodies.length ? +(n / w.bodies.length).toFixed(2) : null, bodies: w.bodies.length, torn: w.torn }));
