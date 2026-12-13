import { Race, END } from "../../apps/lab/src/endowment/tank.ts";
import policies from "./policies.json" with { type: "json" };
for (let seed = +Deno.args[0]; seed <= +Deno.args[1]; seed++) {
  const arms: object[] = [];
  for (const q of [45, 72] as const)
    for (const swap of [false, true]) {
      const cfg = { q, seed, swap, ...policies[q] };
      const trial = (name: string) => {
        const r = new Race(cfg),
          line = r.lines[0];
        while (
          !line.root &&
          r.now < END &&
          line.initial.every((k) => r.w.bonds.get(k)?.born === 0)
        )
          r.step();
        const result = {
          tick: line.root?.e.tick ?? 0,
          held: r.film.audit().held,
          b: 0,
          c: 0,
        };
        if (!line.root) return result;
        if (name === "rinse") r.film.rinse();
        if (name === "drain") r.film.drainNew = true;
        r.check();
        r.run(END, true);
        r.check();
        result.b = line.b.length;
        result.c = line.c.length;
        return result;
      };
      const original = trial("paid"),
        rinse = trial("rinse"),
        drain = trial("drain");
      for (const x of [rinse, drain])
        if (x.tick !== original.tick || x.held !== original.held)
          throw Error("Unmatched fork");
      arms.push({ q, swap, original, rinse, drain });
    }
  console.log(JSON.stringify({ seed, arms }));
}
