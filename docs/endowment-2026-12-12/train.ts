import { Race, END } from "../../apps/lab/src/endowment/tank.ts";
for (let seed = Number(Deno.args[0]); seed <= Number(Deno.args[1]); seed++) {
  const rows = [];
  for (const q of [45, 72])
    for (let stack = 0; stack <= 4; stack++)
      for (let loop = 0; loop <= 4; loop++) {
        const r = new Race({ seed, q, swap: seed % 2 === 0, stack, loop }).run(
          END,
          true,
        );
        r.check();
        const scores = [0, 1].map((i) =>
          r.lines
            .filter((l) => l.side === i)
            .reduce(([b, c], l) => [b + l.b.length, c + l.c.length], [0, 0]),
        );
        rows.push({ q, stack, loop, scores });
      }
  console.log(JSON.stringify({ seed, rows }));
}
