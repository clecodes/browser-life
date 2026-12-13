import { Race, END } from "../../apps/lab/src/endowment/tank.ts";
import type { Trial } from "../../apps/lab/src/endowment/tank.ts";
import type { Event } from "../../apps/lab/src/wake/watch.ts";
for (let seed = +Deno.args[0]; seed <= +Deno.args[1]; seed++) {
  const arms: object[] = [];
  for (const q of [45, 72]) {
    function test(name: string, opts: Partial<Trial>) {
      const r = new Race({
        seed,
        q,
        layout: "fleet",
        stack: 0,
        loop: 0,
        ...opts,
      }).run(END, true);
      r.check();
      const trait = (e: Event) => {
        const { sum, mutant, repeated, rates, inherited, variants } =
          r.signals.get(e.id)!;
        return [
          sum,
          mutant,
          repeated,
          e.id,
          e.parent,
          rates.join(""),
          inherited.join(""),
          variants.filter((v) => v > 0),
        ];
      };
      const lines = r.lines.map((l) => ({
        a: l.root?.e.tick ?? 0,
        id: l.root?.e.id ?? 0,
        b: l.b.map((p) => trait(p.e)),
        c: l.c.map(trait),
      }));
      arms.push({ q, name, lines });
    }
    test("faithful", {});
    test("variation", { mutate: true });
    test("reset", { reset: true });
    if (q === 45) test("calm", { hazard: 0, mutate: true });
  }
  console.log(JSON.stringify({ seed, arms }));
}
