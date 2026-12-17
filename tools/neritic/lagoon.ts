import { pool, type Node, type Arm } from "../../apps/lab/src/estuary/pool.ts";
import { DAY, H } from "../../apps/lab/src/tidepool/water.ts";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const [r, seed, days] = process.argv.slice(2, 5).map(Number);
const end = days * DAY,
  late = end * 0.75;
// Round 60 has parent-bud edges only. Canonical unrooted topology without labels.
function shapes(nodes: Node[]) {
  const seen = new Set<Node>(),
    keys: string[] = [];
  const encode = (a: Node, from?: Node): string =>
    "(" +
    a.links
      .filter((p) => p !== from)
      .map((p) => encode(p, a))
      .sort()
      .join("") +
    ")";
  for (const a of nodes)
    if (!seen.has(a)) {
      const group = new Set([a]);
      for (const p of group) {
        seen.add(p);
        for (const b of p.links) group.add(b);
      }
      keys.push([...group].map((p) => encode(p)).sort()[0]);
    }
  return keys.sort();
}
function run(arm: Arm, paid = false, wash = false) {
  let fork = "",
    pause = "";
  const designs: string[][] = [];
  const motors: number[][] = [];
  const depth = new Map<number, number>();
  const start: number[][] = [];
  const regatta: number[][] = [];
  const events: number[][] = [],
    census: number[][] = [],
    meet: number[][] = [],
    marks: number[][] = [];
  const log: Record<string, number> = {},
    all: Record<string, number> = {};
  let mass = 0,
    seen = 0,
    born = 0,
    died = 0,
    high = 0,
    top = 0,
    graph = 0,
    big = 0,
    mixed = 0,
    cut = "",
    edge = 0;
  const pending = new Map<number, Array<[Node, Node, number[]]>>();
  const g = pool(
    r,
    seed,
    arm,
    (action, a, t, b, v = 1) => {
      all[action] = (all[action] ?? 0) + v;
      if (t > late) log[action] = (log[action] ?? 0) + v;
      if (action === "start")
        start.push([
          a.id,
          a.drive,
          a.fuel,
          a.stock,
          a.root,
          a.kind,
          a.gate,
          a.x,
          a.y,
          a.links.length,
        ]);
      if (action === "birth" && b) {
        if (t > 3840) depth.set(b.id, (depth.get(a.id) ?? 0) + 1);
        high = Math.max(high, b.gen);
        events.push([
          t,
          a.id,
          b.id,
          a.kind,
          b.kind,
          b.x,
          b.y,
          b.root,
          b.gen,
          a.gate,
          b.gate,
          ...(r >= 56 ? [a.drive, b.drive] : []),
        ]);
        if (t > late) born++;
      }
      if (action === "strip" && b)
        marks.push([
          t,
          a.id,
          b.id,
          v,
          a.drive,
          b.drive,
          a.root,
          b.root,
          a.x,
          a.y,
        ]);
      if (action === "work" && b && r === 58 && marks.length < 4000)
        marks.push([
          t,
          a.id,
          b.id,
          a.pulse,
          a.drive,
          g.field.light[(a.x >> 9) + 13 * (3 + 6 * (a.y >> 9))],
          a.trace,
        ]);
      if (
        action === "work" &&
        b &&
        r < 58 &&
        a.pulse === 16 &&
        marks.length < 600
      )
        marks.push([
          t,
          a.id,
          b.id,
          b.links.length,
          a.x,
          a.y,
          ...(r >= 56 ? [a.drive] : []),
        ]);
      if (action === "stitch" && b)
        marks.push([t, a.id, b.id, v, a.root, b.root]);
      if (action === "spill" && b) {
        const side = new Set([b]);
        for (const p of side) for (const q of p.links) side.add(q);
        marks.push([
          t,
          a.id,
          b.id,
          side.has(a) ? 0 : side.size,
          ...(side.has(a) ? [] : [...side].map((p) => p.id)),
        ]);
      }
      if (action === "death" && t > late) died++;
      if (action === "meet" && b) {
        const row = [
          t,
          a.id,
          b.id,
          a.root,
          b.root,
          a.kind,
          b.kind,
          a.gate,
          b.gate,
          a.x,
          a.y,
        ];
        meet.push(row);
        let p = pending.get(t + 480);
        if (!p) pending.set(t + 480, (p = []));
        p.push([a, b, row]);
      }
      if (action === "offer" && b) {
        // Expectation under permuting partner chemistry at fixed degree, fixing the current receiver's headroom.
        const partners = g.nodes.filter(
          (p) => p.links.length === b.links.length && p.fuel > 0,
        );
        const score = (kind: number) =>
          b.fuel > 0
            ? Math.min(
                600 - b.fuel,
                Math.floor(
                  ((30 - 15 * a.kind * v) * (60 + 15 * kind * v)) / 90,
                ),
              )
            : 0;
        all.null =
          (all.null ?? 0) +
          partners.reduce((s, p) => s + score(p.kind), 0) /
            Math.max(1, partners.length);
        all.offers = (all.offers ?? 0) + 1;
      }
      if (
        (action === "second" || action === "offer") &&
        b &&
        a.root !== b.root
      ) {
        const k = action === "second" ? "shared" : "attempts";
        all[k] = (all[k] ?? 0) + 1;
        if (action === "second") {
          all.yield = (all.yield ?? 0) + v;
          if (t % 960 < 305 && marks.length < 100)
            marks.push([t, a.id, b.id, v, a.kind, b.kind]);
        }
      }
      if (action === "flux" && b && a.root !== b.root)
        all.across = (all.across ?? 0) + v;
    },
    false,
    false,
    false,
    paid,
    wash ? 23040 : Infinity,
  );
  const snap = () =>
    g.nodes.map((a) => [
      a.id,
      a.kind,
      a.root,
      a.gen,
      a.fuel,
      a.stock,
      a.x,
      a.y,
      a.vx,
      a.vy,
      a.links.map((b) => b.id),
      a.wx,
      a.wy,
      a.gate,
      ...(r >= 56 ? [a.drive] : []),
      ...(r >= 58 ? [a.trace] : []),
      ...(r >= 59 ? [a.prevX, a.prevY, a.pulse] : []),
    ]);
  const digest = () =>
    createHash("sha256")
      .update(
        JSON.stringify([
          snap(),
          g.dust,
          g.field,
          g.spent,
          [...g.seams],
          ...(r === 54 ? [[...g.flow]] : []),
        ]),
      )
      .digest("hex");
  const tracks: { set: Set<Node>; x: number; y: number; valid: boolean }[] = [];
  for (let t = 1; t <= end; t++) {
    if (r >= 55 && t > late) {
      if (r >= 56)
        for (const a of g.nodes) {
          const name = ["inward", "idle", "outward"][a.drive + 1];
          log[name] = (log[name] ?? 0) + 1;
        }
      log.exposure = (log.exposure ?? 0) + g.nodes.length;
      if (t % 64 === 1) {
        const done = new Set<Node>();
        for (const a of g.nodes)
          if (!done.has(a) && a.links.length) {
            const set = new Set([a]);
            let x = 0,
              y = 0;
            for (const p of set) {
              done.add(p);
              x -= p.x;
              y -= p.y;
              for (const b of p.links) set.add(b);
            }
            tracks.push({ set, x, y, valid: true });
            log.starts = (log.starts ?? 0) + 1;
          }
      }
    }
    g.step();
    g.check();
    for (const h of tracks) {
      for (const p of h.set) {
        h.x -= p.wx;
        h.y -= p.wy;
        if (p.fuel === 0 || p.links.some((q) => !h.set.has(q))) h.valid = false;
      }
      if (t % 64 === 32 && h.valid) {
        const linked = new Set([[...h.set][0]]);
        for (const p of linked) {
          h.x += p.x;
          h.y += p.y;
          for (const b of p.links) linked.add(b);
        }
        if (linked.size === h.set.size) {
          log.intact = (log.intact ?? 0) + 1;
          log.distance =
            (log.distance ?? 0) +
            Math.round(Math.hypot(h.x, h.y) / linked.size);
        }
      }
    }
    if (t % 64 === 32) tracks.length = 0;
    if (t === 3840) cut = digest();
    if (r === 60) {
      if (t === 15360) fork = digest();
      if (t === 23040) pause = digest();
      if (t % DAY === 0) {
        designs.push(shapes(g.nodes));
        motors.push(
          [-1, 0, 1].map((s) => g.nodes.filter((p) => p.drive === s).length),
        );
      }
    }
    if (t % 16 === 0 && pending.has(t)) {
      for (const [a, b, row] of pending.get(t)!) {
        row.push(+(a.fuel > 0) + +(b.fuel > 0), +(g.seam(a, b) === t - 480));
      }
      pending.delete(t);
    }
    if (t % 40 === 0 && t > late) {
      const visited = new Set<Node>();
      for (const a of g.nodes) {
        seen++;
        mass += 3 + a.stock;
        top += +(a.y >= H / 2);
        edge += +(a.x < 512 || a.x >= 6144 || a.y < 512 || a.y >= 3072);
        if (visited.has(a)) continue;
        const todo = [a];
        let size = 0,
          mix = false;
        while (todo.length) {
          const b = todo.pop()!;
          if (visited.has(b)) continue;
          visited.add(b);
          size++;
          if (b.root !== a.root) mix = true;
          todo.push(...b.links);
        }
        graph += size * size;
        big = Math.max(big, size);
        if (mix) mixed += size;
      }
    }
    if (r === 57 && t % 40 === 0 && t > 3840) {
      const row = [t, 0, 0, 0, 0, 0, 0];
      for (const a of g.nodes) {
        row[2 + a.drive] += a.stock + 3;
        if ((depth.get(a.id) ?? 0) >= 2) row[5 + a.drive] += a.stock + 3;
      }
      regatta.push(row);
    }
    if (t % DAY === 0)
      census.push([
        t / DAY,
        g.nodes.length,
        new Set(g.nodes.map((a) => a.root)).size,
        g.births,
        g.deaths,
        high,
        ...[-2, -1, 0, 1, 2].map(
          (k) => g.nodes.filter((a) => a.kind === k).length,
        ),
        g.dust.length,
        g.reefs.length,
        g.spent,
        g.light,
      ]);
  }
  const q = (v: number) => Math.round(v * 10000) / 10000;
  const mean = (n: number) => (seen ? q(n / seen) : null);
  const cross = meet.filter((e) => e[3] !== e[4] && e.length === 13);
  return {
    round: r,
    arm,
    seed,
    days,
    ...(r === 60 ? { fork, pause, designs, motors, wash } : {}),
    ...(r === 59 ? { coin: paid } : {}),
    ...(r === 57 ? { regatta, start, paid } : {}),
    census,
    cut,
    all,
    late: {
      born,
      died,
      mass: q(mass / (end / 160)),
      upper: mean(top),
      wall: mean(edge),
      group: mean(graph),
      big,
      mixed: mean(mixed),
      log,
    },
    contacts: [
      meet.length,
      cross.length,
      cross.filter((e) => e[7] * e[8]).length,
      cross.filter((e) => e[12]).length,
      cross.reduce((s, e) => s + e[11], 0),
    ],
    meet,
    marks,
    events,
    last: snap(),
    balance: [g.initial, g.matter(), g.charge, g.light, g.spent, g.energy()],
    digest: digest(),
  };
}
const row = (
  process.argv[5] ? [process.argv[5]] : ["live", "off", "clone", "redraw"]
).map((a) => run(a as Arm));
assert.equal(new Set(row.map((x) => x.cut)).size, 1);
const expanded =
  r === 57
    ? row.map((x) =>
        x.arm === "off" || x.arm === "clone"
          ? { ...x, twin: run(x.arm, true) }
          : x,
      )
    : r === 59
      ? row.map((x) =>
          x.arm === "live" ? { ...x, twin: run(x.arm, true) } : x,
        )
      : row;
if (r === 60 && row.length === 4) {
  assert.equal(new Set(row.map((x) => x.fork)).size, 1);
  for (const x of row)
    if (x.arm !== "clone") {
      const twin = run(x.arm, false, true);
      assert.equal(twin.pause, x.pause);
      Object.assign(x, { twin });
    }
}
console.log(JSON.stringify(expanded));
