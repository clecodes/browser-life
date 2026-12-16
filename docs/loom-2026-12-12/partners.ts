/// <reference lib="dom" />
// One-tick paired test on exactly the same state. No intervention persists.
// deno run --no-lock docs/loom-2026-12-12/partners.ts
import { BLANK, COST, EMPTY, SIZE, create, step, turn, type World } from "../../apps/lab/src/loom/kernel.ts";
import { clockKey, compose, mix, pair } from "../../apps/lab/src/recursive/cascade/kernel.ts";

function counter() {
  return { eligible: 0, matched: 0, both: 0, liveOnly: 0, rotatedOnly: 0, neither: 0 };
}
type Count = ReturnType<typeof counter>;

function observe(w: World, c: Count) {
  const { table, age } = w.current;
  const g = w.wires, clock = clockKey(w.seed, w.tick+1);
  for (let i = 0; i < SIZE; i++) {
    if (age[i] < COST) continue;
    const k = mix(clock ^ i);
    if ((mix(k ^ 0x94d049bb) & 0xff00) === 0) continue;
    const local = pair(i,k,false,true);
    const choice = mix(k ^ 0xa93cd315);
    const p = g.to[2*i], q = g.to[2*i+1];
    const a = p !== EMPTY && (choice & 255) < 248 && table[p] !== BLANK;
    const b = q !== EMPTY && ((choice >>> 8) & 255) < 248 && table[q] !== BLANK;
    if (!a && !b) continue;
    const x = a ? p : local >>> 16, y = b ? q : local & 65535;
    if (x === y || table[x] === BLANK || table[y] === BLANK || (age[x]>=3 && age[y]>=3 && (k & 0x1ff0))) continue;
    c.eligible++;
    const u = a ? turn(i,x) : x, v = b ? turn(i,y) : y;
    // Condition on availability and the exact two light-gate booleans before
    // looking at any colour. Keep local (including fallen-back) reads fixed.
    if (u === v || table[u] === BLANK || table[v] === BLANK ||
        (age[u]<3) !== (age[x]<3) || (age[v]<3) !== (age[y]<3)) continue;
    c.matched++;
    const fresh = (j: number, l: number) => {
      const result = compose(table[j],table[l]);
      return result !== BLANK && result !== table[i] && result !== table[j] && result !== table[l];
    };
    const actual = fresh(x,y), rotated = fresh(u,v);
    if (actual && rotated) c.both++;
    else if (actual) c.liveOnly++;
    else if (rotated) c.rotatedOnly++;
    else c.neither++;
  }
}
for (const seed of [11,23,37,41,53,67]) {
  const w = create(seed), c = counter();
  while (w.tick < 16384) {
    if (w.tick >= 15360) observe(w,c);
    step(w);
  }
  console.log(JSON.stringify({seed,...c}));
}
