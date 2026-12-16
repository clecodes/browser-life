// Additional checks requested in review. Rerun the two transmission arms
// using only complete sampled paths, and check the states of storm labels.
import { Tank } from "../../apps/lab/src/confluence/tank.ts";
import { END, MIX } from "../../apps/lab/src/confluence/start.ts";
import { arms } from "./survey.ts";

const name = Deno.args[0];
if (name === "storm") {
  let both = 0,
    active = 0;
  for (let seed = 4001; seed <= 4256; seed++) {
    const t = new Tank({
      seed,
      start: "none",
      mode: "early",
      stormNoise: true,
    }).run(MIX);
    // Every flip replaces its variant ID. No mutation or redraw after mixing.
    const enabled = new Set(
      [...t.w.sea.bonded]
        .filter((k) => t.film.bit[k])
        .map((k) => t.film.variantId[k]),
    );
    t.run(END, true);
    t.check();
    const rows = t.motifs.filter((m) => m.stage === 2 && m.joined && m.exact);
    for (const event of new Set(rows.map((m) => m.event))) {
      const all = new Set<number>(),
        on = new Set<number>();
      for (const m of rows)
        if (m.event === event) {
          for (const v of m.inherited)
            if (m.parent!.inherited.includes(v)) {
              all.add(m.id);
              if (enabled.has(v)) on.add(m.id);
            }
        }
      if (all.size >= 2) both++;
      if (on.size >= 2) active++;
    }
  }
  console.log({ both, active });
} else if (name === "mix" || name === "neutral") {
  const totals = [1, 2].map((stage) => ({
    stage,
    rims: 0,
    active: 0,
    retained: 0,
    copied: 0,
  }));
  for (let seed = 2001; seed <= 2384; seed++) {
    const t = new Tank({ seed, ...arms[name] }).run(END, true);
    t.check();
    for (const m of t.motifs) {
      if (!m.stage || !m.sampled) continue;
      const r = totals[m.stage - 1];
      r.rims++;
      r.active += m.bits;
      r.retained += +(m.inherited.length > 0);
      r.copied += m.inherited.length;
    }
  }
  console.log(name, totals);
} else throw Error("Choose mix, neutral or storm");
