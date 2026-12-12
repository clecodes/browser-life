import { edges, N } from "./water.ts";
import { type Water, STOCK } from "./physics.ts";
export function audit(s: Water) {
  const seen = new Uint8Array(STOCK + 1),
    degree = new Uint8Array(N);
  let n = 0,
    loose = 0;
  const count = (g: number) => {
    if (!g || g > STOCK || seen[g]) throw Error("Invalid or duplicate grain");
    seen[g] = 1;
    n++;
  };
  for (const e of s.bonded) {
    if (!s.voltage[e]) throw Error("Dormant bond");
    degree[edges[e].a]++;
    degree[edges[e].b]++;
  }
  for (let i = 0; i < N; i++) {
    if (s.grain[i]) count(s.grain[i]);
    if (
      !!s.grain[i] !== !!degree[i] ||
      degree[i] !== s.degree[i] ||
      degree[i] > 3
    )
      throw Error("Contact mismatch");
    for (let g = s.free[i]; g; g = s.next[g]) {
      count(g);
      loose++;
    }
  }
  for (const c of s.cooling) count(c.grain);
  if (n !== STOCK) throw Error("Lost matter");
  return {
    loose,
    bound: STOCK - loose - s.cooling.length,
    cooling: s.cooling.length,
  };
}
