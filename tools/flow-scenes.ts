// Lays out the diagrams on /how-it-works/ and writes apps/lab/src/flow/scenes.json.
//   deno run -A --no-lock --no-config --node-modules-dir=none tools/flow-scenes.ts   (without the flags Deno edits package.json)
// Run it after changing a model in apps/lab/src/flow/models/. The drawing code is Sluice's own (scene, vendored); it needs
// dagre, which is fetched here and not shipped: package.json and the lockfile are pinned (tools/test/frozen-dependency-identity.test.ts),
// and the page only needs where things go. apps/lab/test/flow.test.ts fails when a layout is stale.
import dagre from "npm:@dagrejs/dagre@3.1.5";
import { load } from "../apps/lab/src/vendor/sluice/sluice.mjs";
import { scene } from "../apps/lab/src/vendor/sluice/diagram.mjs";
import type { Program } from "../apps/lab/src/vendor/sluice/sluice.mjs";
import type { Scene } from "../apps/lab/src/vendor/sluice/diagram.mjs";
import { along, drawn, layoutKey } from "../apps/lab/src/flow/drawn.ts";

/** The parts of a drawing with no arrow or box between them, each as a program of its own. */
function pieces(program: Program): Program[] {
  type Bare = { nodes: { i: number; id: string }[]; flows: { from: number; to: number }[]; model: { groups?: { members: string[] }[] } };
  const P = program as unknown as Bare;
  const home = new Map(P.nodes.map((n) => [n.i, n.i]));
  const join = (a: number, b: number) => { const from = home.get(a)!, to = home.get(b)!; for (const [k, v] of home) if (v === from) home.set(k, to); };
  for (const f of P.flows) join(f.from, f.to);
  for (const g of P.model.groups ?? []) {
    const own = P.nodes.filter((n) => g.members.includes(n.id));
    for (const n of own) join(n.i, own[0]!.i);
  }
  return [...new Set(P.nodes.map((n) => home.get(n.i)!))].map((h) => {
    const nodes = P.nodes.filter((n) => home.get(n.i) === h);
    return { ...P, nodes, flows: P.flows.filter((f) => home.get(f.from) === h), nodeIx: new Map(nodes.map((n) => [n.id, n.i])) } as unknown as Program;
  });
}

/** For a phone: Sluice sets separate parts side by side, which is too wide, so each is laid out alone and they are stacked. */
function stacked(program: Program): Scene {
  const parts = pieces(program).map((P) => scene(dagre, P, "TB"));
  const out: Scene = { width: Math.max(...parts.map((p) => p.width)), height: 0, groups: [], nodes: [], lines: [], flows: [] };
  for (const p of parts) {
    const dx = (out.width - p.width) / 2, dy = out.height;
    const shift = <T extends { x: number; y: number }>(o: T): T => ({ ...o, x: o.x + dx, y: o.y + dy });
    // A box around one column can be narrower than its own title.
    out.groups.push(...p.groups.map(shift).map((g) => { const width = Math.max(g.width, g.label.length * 6 + 18); return { ...g, x: g.x - (width - g.width) / 2, width }; }));
    out.nodes.push(...p.nodes.map(shift));
    out.flows.push(...p.flows.map(shift));
    out.lines.push(...p.lines.map((l) => ({ ...l, d: l.d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_m, x, y) => `${(Number(x) + dx).toFixed(1)} ${(Number(y) + dy).toFixed(1)}`) })));
    out.height += p.height;
  }
  return out;
}

/**
 * Sluice puts a label where dagre left room for it, which a rounded arrow can miss. This slides each label to the nearest
 * point on its own arrow that is clear of the shapes and of the labels already placed.
 */
function settle(s: Scene): Scene {
  const placed: { x: number; y: number; labelWidth: number }[] = [];
  for (const f of s.flows) {
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - f.x, p.y - f.y);
    const points = along(s.lines.find((l) => l.id === f.id)!.d).sort((a, b) => far(a) - far(b));
    const clear = (p: { x: number; y: number }) => !placed.some((q) => Math.abs(p.x - q.x) < (f.labelWidth + q.labelWidth) / 2 - 6 && Math.abs(p.y - q.y) < 19)
      && !s.nodes.some((n) => Math.abs(p.x - n.x) < f.labelWidth / 2 + 22 && p.y > n.y - 36 && p.y < n.y + 54);
    const at = points.find(clear) ?? points[0]!;
    Object.assign(f, { x: at.x, y: at.y });
    placed.push(f);
  }
  return s;
}

const root = new URL("../apps/lab/src/flow/", import.meta.url);
const out: Record<string, unknown> = {};
for (const name of [...Deno.readDirSync(new URL("models/", root))].map((e) => e.name).filter((n) => n.endsWith(".sluice")).sort()) {
  const { program, errors } = load(Deno.readTextFileSync(new URL(`models/${name}`, root)));
  if (!program) throw new Error(`${name}: ${JSON.stringify(errors)}`);
  const P = drawn(program);
  out[name.replace(/\.sluice$/, "")] = { key: layoutKey(program), wide: settle(scene(dagre, P, "LR")), narrow: settle(stacked(P)) };
}
const round = (_k: string, v: unknown) => typeof v === "number" ? Math.round(v * 10) / 10 : v;
Deno.writeTextFileSync(new URL("scenes.json", root), JSON.stringify(out, round, 1) + "\n");
