import { Tank } from "../../apps/lab/src/confluence/tank.ts";
import { END, MIX } from "../../apps/lab/src/confluence/start.ts";
import { arms, measure } from "./survey.ts";
import { challenge } from "./storm.ts";
import { Replay, scores } from "../../apps/lab/src/confluence/replay.ts";

function check(a: unknown, b: unknown, id: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error("Mismatch " + id);
}
const read = (name: string) =>
  Deno.readTextFileSync(new URL(name + ".jsonl", import.meta.url))
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
const rows = read("confirmation");
let trials = 0;
for (const seed of [2001, 2075, 2226, 2237, 2311, 2384]) {
  const row = rows[seed - 2001];
  for (const [arm, opts] of Object.entries(arms)) {
    const cfg = { seed, ...opts },
      id = seed + " " + arm;
    const a = new Tank(cfg).run(END, true),
      b = new Tank(cfg).run(END);
    a.check();
    b.check();
    check(a.motifs, b.motifs, id + " events");
    check(measure(b), row.runs[arm], id + " archived totals");
    if (["on", "off", "early", "mix", "once", "calm"].includes(arm)) {
      const movie = new Replay(cfg);
      movie.seek(END);
      movie.seek(60);
      movie.seek(END);
      check(scores(movie.current), scores(b), id + " replay");
    }
    trials++;
  }
}
let tethers = 0;
for (const { seed, runs } of rows) {
  if (!runs.once.pair.length || runs.once.time > MIX) continue;
  const real = new Tank({ seed, mode: "once" });
  const pin = new Tank({ seed, mode: "pin" });
  for (let t = 1; t <= MIX; t++) {
    real.step();
    pin.step();
    if (t < runs.once.time) continue;
    const paid = real.connections[0];
    check({ ...paid, live: false }, pin.connections[0], "tether offer " + seed);
    if (real.active.size !== 1)
      throw Error("Working link lost during mixing " + seed);
    for (const g of [paid.u, paid.v]) {
      const pos = real.w.sea.grain.indexOf(g);
      if (pos < 0 || pin.w.sea.grain[pos] !== g)
        throw Error("Divergent tether position " + seed + " tick " + t);
    }
  }
  tethers++;
}
console.log(tethers + " working links and tethers matched through mixing");
const storm = read("storm");
for (const seed of [4001, 4050, 4225]) {
  const row = storm[seed - 4001];
  check(challenge(seed, {}, false), row.on, "storm " + seed);
}
console.log(
  trials +
    " paired full vs shortened runs, 36 rewinds and 3 full storm trials passed",
);
