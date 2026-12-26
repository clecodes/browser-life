// What of a Sluice model the page draws: the circles, triangles and arrows, not the arithmetic between them.
// Registers and the dashed "reads this" lines are left out; the words beside the drawing say what steers what.
import type { Program } from "../vendor/sluice/sluice.mjs";

interface Drawable { nodes: { type: string }[]; flows: { id: string; label?: string }[]; model: { groups?: unknown } }

export function drawn(program: Program): Program {
  const P = program as unknown as Drawable & Program;
  return { ...P, nodes: P.nodes.filter((n) => n.type !== "register"), deps: [] } as unknown as Program;
}

/** Everything a layout depends on, as text: change it and the layouts have to be made again. */
export function layoutKey(program: Program): string {
  const { nodes, flows, model } = drawn(program) as unknown as { nodes: { id: string; type: string; label: string }[]; flows: { id: string; label?: string }[]; model: { groups?: unknown } };
  return JSON.stringify([nodes.map((n) => [n.id, n.type, n.label]), flows.map((f) => [f.id, f.label ?? ""]), model.groups ?? []]);
}

/** Points along an arrow. */
export function along(d: string): { x: number; y: number }[] {
  const n = d.match(/-?[\d.]+/g)!.map(Number), out: { x: number; y: number }[] = [];
  let [x, y] = [n[0]!, n[1]!];
  for (let k = 2; k < n.length; k += d.includes("Q") ? 4 : 2) {
    const [cx, cy, ex, ey] = d.includes("Q") ? n.slice(k, k + 4) as [number, number, number, number] : [(x + n[k]!) / 2, (y + n[k + 1]!) / 2, n[k]!, n[k + 1]!];
    for (let t = 0; t <= 1.001; t += 0.02) out.push({ x: (1 - t) ** 2 * x + 2 * t * (1 - t) * cx + t * t * ex, y: (1 - t) ** 2 * y + 2 * t * (1 - t) * cy + t * t * ey });
    [x, y] = [ex, ey];
  }
  return out;
}
