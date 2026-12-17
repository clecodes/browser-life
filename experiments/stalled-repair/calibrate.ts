import { requestDevice } from "@bl/sim-gpu";
import { encodeCheckpoint, stateHash } from "@bl/schema";
import { advance, intact, repair, root, sources, wound } from "./core.ts";
import { type Row, select } from "./search.ts";
const all: Row[] = [];
const [dir] = Deno.args;
const d = await requestDevice(navigator.gpu);
let error = "";
d.addEventListener(
  "uncapturederror",
  (e) => error = (e as GPUUncapturedErrorEvent).error.message,
);
try {
  for (let seed = 74501; seed <= 74516; seed++) {
    if (seed === 74509 && select(all).length >= 4) break;
    const start = sources.map((s) => root(s, seed)),
      grown = await advance(d, start, 3000),
      inj = grown.map(wound);
    const { results } = await repair(
      d,
      inj.map((x) => x.hurt),
      inj.map((x) => x.meta),
    );
    const controls = await intact(d, grown);
    const rows = sources.map((s, i) => ({
      id: s.seed,
      seed,
      ...inj[i].meta,
      ...controls[i],
      score: results[i],
      grown: stateHash(grown[i]),
    }));
    all.push(...rows);
    if (error) throw Error(error);
    for (const [i, r] of rows.entries()) {
      if (r.valid && r.viable) {
        const name = dir + "/" + r.id + "-" + seed;
        await Deno.writeFile(name + ".blck", encodeCheckpoint(inj[i].hurt), {
          createNew: true,
        });
        await Deno.writeFile(name + "-grown.blck", encodeCheckpoint(grown[i]), {
          createNew: true,
        });
      }
    }
    await Deno.writeTextFile(dir + "/" + seed + ".json", JSON.stringify(rows), {
      createNew: true,
    });
    console.log(
      seed,
      rows.filter((r) => r.valid && r.viable).length,
      rows.filter((r) => r.score.clean).length,
    );
  }
} finally {
  d.destroy();
}
