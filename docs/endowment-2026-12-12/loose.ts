import { Race } from "../../apps/lab/src/endowment/tank.ts";
import { matches } from "../../apps/lab/src/haven/tank.ts";

for (let seed = +Deno.args[0]; seed <= +Deno.args[1]; seed++) {
  const runs = [];
  for (const q of [0, 45, 72]) {
    const r = new Race({
      seed,
      q: q || 45,
      stack: 0,
      loop: 0,
      layout: "loose",
      mutate: true,
      hazard: q ? 200 : 0,
      mode: q ? "paid" : "off",
    });
    const windows = [];
    for (let t = 2000; t <= 6000; t += 2000) {
      r.run(t);
      r.check();
      windows.push({
        t,
        bonds: r.w.sea.bonded.size,
        paid: r.film.paid,
        copied: r.film.copied,
        changes: r.film.changes,
        full: 0,
        max: 0,
        pairs: 0,
        chains: [] as number[],
        mutants: 0,
        repeated: 0,
      });
    }
    const records = new Map(r.w.records.map((e) => [e.id, e]));
    for (const c of r.w.records) {
      if (!c.complete || c.edges.length < 3) continue;
      const w = windows[Math.floor((c.tick - 1) / 2000)];
      w.full++;
      w.max = Math.max(w.max, c.edges.length);
      const b = records.get(c.parent);
      if (!b || !matches(b, c)) continue;
      w.pairs++;
      const a = records.get(b.parent);
      if (!a || !matches(a, b) || a.grains.some((g) => c.grains.includes(g)))
        continue;
      w.chains.push(c.edges.length);
      w.mutants += r.signals.get(b.id)!.mutant;
      w.repeated += r.signals.get(c.id)!.repeated;
    }
    runs.push({ q, windows });
  }
  console.log(JSON.stringify({ seed, runs }));
}
