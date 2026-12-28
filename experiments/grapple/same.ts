import { GrappleWorld, ready } from '../../apps/lab/src/grapple/world.ts';
/** A fingerprint after some steps, to compare processes and browsers. deno run -A --no-lock experiments/grapple/same.ts <seed> <steps> */
await ready(); const w = new GrappleWorld({ seed: Number(Deno.args[0]) }); for (let i = 0; i < Number(Deno.args[1]); i++) w.stepOnce(); console.log(w.digest(), 'births', w.births, 'deaths', w.deaths, 'torn', w.torn);
