// Exploratory breakdown of the fixed open-water results by boundary.
import { links, link } from "../../apps/lab/src/nacre/lattice.ts";
const count = [
  [0, 0, 0],
  [0, 0, 0],
];
type Pair = [number, number];
const edge = ([i, j]: Pair) => link(i, j);
for (const line of Deno.readTextFileSync(
  new URL("./runs.jsonl", import.meta.url),
)
  .trim()
  .split("\n")) {
  const row = JSON.parse(line);
  if (row.arm !== "water" || row.mode !== "stay") continue;
  const hits = row.overlap.map(
    (r: [number, number, number, number, Pair[]]) => new Set(r[4].map(edge)),
  );
  for (const e of row.start.map(edge)) {
    const b = links[e],
      c = count[+(b.faces.length < (b.vertical ? 6 : 4))];
    c[0]++;
    if (hits[0].has(e)) c[1]++;
    if (hits[1].has(e)) c[2]++;
  }
}
console.log({ interior: count[0], boundary: count[1] });
