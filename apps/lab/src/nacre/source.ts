import { plant, members } from "../tidepool/matter.ts";
import { tick } from "../tidepool/kernel.ts";
import { dirs, link, orient, site, type Pose } from "./lattice.ts";
import { read, type Pair } from "./graph.ts";

// This reduction keeps the graph but replaces its physical embedding.
// Only used for preparing and validating the initial reference specimen.
let source: string;
export function tidepool() {
  if (source) return source;
  const tank = plant(1);
  while (tank.tick < 204) tick(tank);
  const list = members(tank.grains.find((p) => p.id === 20)!);
  const edges: Pair[] = [];
  for (const p of list) {
    if (p.next) edges.push([p.id, p.next.id]);
    if (p.joint?.a === p) edges.push([p.id, p.joint.b.id]);
  }
  const graph = read(edges);
  if (graph.code !== "22") throw Error("Reference Tidepool assembly changed");
  return (source = graph.code);
}
export function corner(k: number, h: number, p: Pose) {
  const [x, y] = dirs[(k + 6) % 6];
  const [q, r] = orient(x, y, p);
  return site(q, r, h);
}
export function example(code: string, pose: Pose) {
  const edges: number[] = [];
  let index = 0;
  for (let h = 1; h <= code.length + 2; h++) {
    for (let j = 0; j < 6; j++)
      edges.push(link(corner(j, h, pose), corner(j + 1, h, pose)));
    if (h > code.length + 1) continue;
    if (h > 1) index += Number(code[h - 2]);
    edges.push(link(corner(index, h, pose), corner(index, h + 1, pose)));
  }
  if (edges.includes(-1)) throw Error("Outside chamber");
  return edges;
}
