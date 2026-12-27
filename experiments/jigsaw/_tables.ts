/**
 * A scratch look for the builder: whole sheets of one hand-set table, no pulls, to find a table that makes long edges.
 * This is how the planted variant in plant.ts was chosen. Not one of the assays.
 *
 *   deno run -A --no-lock experiments/jigsaw/_tables.ts <sweeps> <table> [<table> ...]      a table is 18 signs, see showTable
 */
import { JigsawWorld } from '../../apps/lab/src/jigsaw/kernel.ts';
import { edges, strength } from '../../apps/lab/src/jigsaw/readout.ts';

export const parse = (signs: string) => { const s = signs.replace(/[\s/]/g, ''); return Array.from({ length: 18 }, (_, e) => '-.+'.indexOf(s[(e & 1) * 9 + (e >> 1)] ?? '.') - 1); };
if (import.meta.main) {
  const sweeps = Number(Deno.args[0] ?? 200);
  for (const signs of Deno.args.slice(1)) {
    const w = new JigsawWorld({ seed: 5, pullLo: 0, pullHi: 0, divSize: 100000, ...(JSON.parse(Deno.env.get('SET') ?? '{}')) }, parse(signs));
    for (let t = 0; t < sweeps; t++) w.stepOnce();
    const sizes = w.ids().map((id) => w.size[id]).sort((p, q) => p - q);
    console.log(`${signs}: strength ${strength(w).mean.toFixed(0)} wavy ${edges(w).middle.toFixed(2)} sizes ${sizes[0]}..${sizes[sizes.length - 1]} whole ${w.whole()} residual ${w.census().residual}`);
  }
}
