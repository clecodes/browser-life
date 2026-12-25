/**
 * A scratch look for the builder: a few hundred sweeps, timing and the readouts. Not one of the assays.
 *
 *   deno run -A --no-lock experiments/jigsaw/_probe.ts <seed> <sweeps> [settings as JSON] [founder table as 18 signs]
 */
import { JigsawWorld } from '../../apps/lab/src/jigsaw/kernel.ts';
import { changed, edges, generation, strength } from '../../apps/lab/src/jigsaw/readout.ts';

const seed = Number(Deno.args[0] ?? 1), sweeps = Number(Deno.args[1] ?? 300);
const signs = (Deno.args[3] ?? '').replace(/\s/g, '');
const founder = signs ? Array.from({ length: 18 }, (_, e) => '-.+'.indexOf(signs[(e & 1) * 9 + (e >> 1)] ?? '.') - 1) : undefined;
const w = new JigsawWorld({ ...JSON.parse(Deno.args[2] ?? '{}'), seed }, founder);
const t0 = performance.now();
const every = Math.max(1, Math.round(sweeps / 6));
for (let t = 1; t <= sweeps; t++) {
  w.stepOnce();
  if (t % every === 0) {
    const c = w.census(), s = strength(w), e = edges(w);
    if (c.residual) throw new Error('residual');
    const sizes = w.ids().map((id) => w.size[id]).sort((p, q) => p - q);
    console.log(`${t}: cells ${c.cells} gap ${c.gap} sizes ${sizes[0]}..${sizes[sizes.length >> 1]}..${sizes[sizes.length - 1]} strength ${s.mean.toFixed(0)} least ${s.least.toFixed(0)} wavy ${e.middle.toFixed(3)} tears ${w.opened}/${w.tears} deaths ${w.deaths} births ${w.births} gen ${generation(w)} changed ${changed(w).toFixed(3)} whole ${w.whole()}`);
  }
}
console.log(`${((performance.now() - t0) / sweeps).toFixed(2)} ms a sweep; digest ${w.digest()}`);
const out = Deno.args[4];
if (out) {
  // A plain picture, three screen pixels a world pixel: pale cells, dark borders, darker gap.
  const S = w.S, Z = 3, px = new Uint8Array(S * Z * S * Z * 3);
  for (let y = 0; y < S * Z; y++) for (let x = 0; x < S * Z; x++) {
    const a = w.own[(y / Z | 0) * S + (x / Z | 0)], l = w.own[(y / Z | 0) * S + ((((x - 1) / Z | 0) + S) % S)], u = w.own[((((y - 1) / Z | 0) + S) % S) * S + (x / Z | 0)];
    const v = a === 0 ? 40 : a !== l || a !== u ? 30 : 225;
    px.fill(v, (y * S * Z + x) * 3, (y * S * Z + x) * 3 + 3);
  }
  const head = new TextEncoder().encode(`P6 ${S * Z} ${S * Z} 255\n`);
  const file = new Uint8Array(head.length + px.length); file.set(head); file.set(px, head.length);
  Deno.writeFileSync(out, file);
}
