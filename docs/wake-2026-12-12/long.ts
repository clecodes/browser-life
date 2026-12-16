import { make, to, findLoose } from "../../apps/lab/src/wake/measure.ts";
import { audit } from "../../apps/lab/src/wake/audit.ts";
const first = Number(Deno.args[0] ?? 201),
  last = Number(Deno.args[1] ?? 208);
for (let seed = first; seed <= last; seed++) {
  const w = make({ seed, phase: 0, policy: "flow", source: "sea" });
  const windows = [];
  for (let t = 2400; t <= 12000; t += 2400) {
    to(w, t);
    audit(w.sea);
    windows.push({
      t,
      bonds: w.sea.bonded.size,
      groups: 0,
      largest: 0,
      chains: [] as number[],
    });
  }
  const { groups, verified } = findLoose(w.records, true);
  for (const g of groups) {
    const row = windows[Math.floor((g.tick - 1) / 2400)];
    row.groups++;
    row.largest = Math.max(row.largest, g.edges.length);
  }
  for (const [, , c] of verified)
    windows[Math.floor((c.tick - 1) / 2400)].chains.push(c.edges.length);
  console.log(JSON.stringify({ seed, windows }));
}
