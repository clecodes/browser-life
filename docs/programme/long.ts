// Exploratory single development world. No retuning, stops, or restarts.
// deno run --no-lock docs/programme/long.ts > docs/programme/long.jsonl
import { type Copy, mobile } from "../../apps/lab/src/programme/rounds/06.ts";
import { schedule } from "../../apps/lab/src/programme/rounds/07.ts";
const end = 1013760, window = end / 10, seed = 1;
const r = schedule(seed, "periodic", end);
let exact = 0,
  serial = 0,
  maxDepth = 0,
  words = new Set<string>(),
  top: Copy | undefined;
const sim = mobile(seed, {
  end,
  rung: (_, t) => r[t],
  onCopy(e) {
    exact++;
    if (e.depth > 1) {
      serial++;
      words.add(e.sequences.at(-1)!);
    }
    maxDepth = Math.max(maxDepth, e.depth);
    if (!top || e.depth > top.depth) top = e;
  },
});
for (let t = 1; t <= end; t++) {
  sim.step();
  if (t % window === 0) {
    sim.check();
    console.log(
      JSON.stringify({
        through: t,
        exact,
        serial,
        maxDepth,
        words: [...words].sort(),
        top,
      }),
    );
    exact = serial = maxDepth = 0;
    words.clear();
    top = undefined;
  }
}
