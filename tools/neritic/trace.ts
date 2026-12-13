// node tools/neritic/trace.ts round seed [after tick]
import { tank, genes } from "../../apps/lab/src/neritic/model.ts";
const [round, seed, after = 11000] = process.argv.slice(2).map(Number);
let i = 0;
const g = tank(round, seed, "live", {
  birth(p, m) {
    if (
      i < 3 &&
      m.born > after &&
      g.sky().sun > 620 &&
      JSON.stringify(genes(p)) !== JSON.stringify(genes(m))
    ) {
      console.log(
        m.born,
        p.id,
        m.id,
        m.gen,
        JSON.stringify(genes(p)),
        JSON.stringify(genes(m)),
      );
      i++;
    }
  },
});
while (i < 3 && g.t < after + 12000) g.step();
