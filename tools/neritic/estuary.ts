import { pool, type Node, type Arm } from "../../apps/lab/src/estuary/pool.ts";
import { DAY, H } from "../../apps/lab/src/tidepool/water.ts";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const [r, seed, days] = process.argv.slice(2, 5).map(Number);
const end = days * DAY,
  late = end * 0.75;
function run(arm: Arm) {
  const events: number[][] = [],
    census: number[][] = [],
    roots = [new Set<number>(), new Set<number>(), new Set<number>()],
    food = roots.map(() => [0, 0, 0, 0, 0, 0]);
  const challengeDay: number[][] = [];
  const transfers: number[][] = [],
    donors = new Set<number>(),
    open: number[][] = [];
  let challenge: number[] | undefined;
  const forks: number[][] = [],
    profile: number[][] = [],
    marked = new Map<Node, { start: number; links: Node[] }>();
  let stable = 0,
    interior = 0,
    branchSamples = 0;
  let born = 0,
    died = 0,
    snaps = 0,
    mass = 0,
    bed = 0,
    seen = 0,
    top = 0,
    links = 0,
    high = 0,
    work = 0;
  const depth = new Map<number, number>(),
    grand = [0, 0, 0],
    start = [0, 0, 0];
  const log: Record<string, number> = {};
  const g = pool(
    r,
    seed,
    arm,
    (action, a, t, b, v = 1) => {
      if (action === "birth" && b) {
        if (t > 3840) depth.set(b.id, 1 + (depth.get(a.id) ?? 0));
        if (a.links.length === 3) forks.push([t, a.id, b.id, a.x, a.y, b.kind]);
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
          ...(r >= 50 ? [a.gate, b.gate] : []),
        ]);
        if (t > late) born++;
      }
      if (action === "flux" && b) {
        if (t > late) donors.add(a.root);
        if (
          t > 3840 &&
          t <= end - 960 &&
          b.links.length === 1 &&
          b.fuel < 60 &&
          !challenge
        )
          challenge = [t, a.id, b.id, b.fuel, a.fuel];
        if (t > 3200 && t % 960 < 290 && transfers.length < 25)
          transfers.push([t, a.id, b.id, b.fuel, a.fuel, v]);
      }
      if (action === "wave" && t > 960 && t % 960 < 300 && flashes.length < 10)
        flashes.push([t, a.id, a.x, a.y]);
      if (t <= late) return;
      if (action === "death") died++;
      if (action === "snap") snaps++;
      log[action] = (log[action] ?? 0) + v;
      if (action === "gold" || action === "blue") {
        if (a.x >= 512 && a.x < 6144 && a.y >= 512 && a.y < 3072) interior++;
        const s = Math.sign(a.kind) + 1,
          o = food[s];
        o[0]++;
        o[1] += a.y;
        o[2] += v;
        o[3] += +(action === "gold");
        roots[s].add(a.root);
      }
    },
    process.argv[6] === "detached",
    false,
    process.argv[6] === "clear",
  );
  const snapshot = () =>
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
      ...(r >= 47 ? [a.wx, a.wy] : []),
      ...(r >= 49 ? [a.gate] : []),
    ]);
  const dye = g.nodes.map((a) => ({
    x: a.x,
    y: a.y,
    vx: 0,
    vy: 0,
    wx: 0,
    wy: 0,
  }));
  let variance = 0,
    dyeVariance = 0;
  function spread(items: { x: number; y: number; stock?: number }[]) {
    let n = 0,
      x = 0,
      y = 0,
      s = 0;
    for (const p of items) {
      const w = p.stock === undefined ? 1 : 3 + p.stock;
      n += w;
      x += p.x * w;
      y += p.y * w;
      s += w * (p.x * p.x + p.y * p.y);
    }
    return n ? s / n - (x * x + y * y) / (n * n) : 0;
  }
  let tiles = 0,
    walls = 0,
    dyeTiles = 0,
    dyeWalls = 0;
  const flashes: number[][] = [];
  let arc = 0,
    pairs = 0;
  const drifting = new Map<
    Node,
    { x: number; y: number; mate: Node; cells: number[] }
  >();
  let fork = "";
  for (let t = 1; t <= end; t++) {
    if (r === 44 && t > late) {
      if ((t - late) % 32 === 1) {
        drifting.clear();
        for (const a of g.nodes)
          if (
            a.links.length === 1 &&
            a.links[0].links.length === 1 &&
            a.id < a.links[0].id
          ) {
            const b = a.links[0];
            drifting.set(a, { x: a.x + b.x, y: a.y + b.y, mate: b, cells: [] });
          }
      }
      for (const [a, z] of drifting) {
        const b = z.mate;
        if (
          !a.fuel ||
          !b.fuel ||
          a.links.length !== 1 ||
          b.links.length !== 1 ||
          a.links[0] !== b ||
          [a, b].some((m) => m.x < 200 || m.x > 6455 || m.y < 200 || m.y > 3383)
        ) {
          drifting.delete(a);
          continue;
        }
        z.cells.length = 0;
        for (const m of [a, b]) {
          const i = (m.x >> 9) + 13 * (3 + 6 * (m.y >> 9));
          z.cells.push(i);
        }
      }
    }
    g.step();
    g.check();
    if (r >= 48) {
      for (const [a, p] of marked)
        if (a.links.length !== 3 || p.links.some((b) => !a.links.includes(b)))
          marked.delete(a);
      for (const a of g.nodes)
        if (a.links.length === 3) {
          let p = marked.get(a);
          if (!p) marked.set(a, (p = { start: t, links: a.links.slice() }));
          if (t - p.start === DAY) stable++;
        }
      if (t % DAY === 0)
        profile.push(
          Array.from(
            { length: 7 },
            (_, y) => g.dust.filter((p) => p.energy && p.y >> 9 === y).length,
          ),
        );
    }
    if (r === 46 || r === 47) for (const a of dye) g.carry(a);
    if (r === 44)
      for (const z of drifting.values())
        for (const i of z.cells) {
          z.x += g.field.u[i];
          z.y += g.field.v[i];
        }
    if (r === 44 && t > late && (t - late) % 32 === 0)
      for (const [a, z] of drifting) {
        const b = z.mate;
        if (
          a.fuel &&
          b.fuel &&
          a.links.length === 1 &&
          b.links.length === 1 &&
          a.links[0] === b
        ) {
          arc += Math.hypot(a.x + b.x - z.x, a.y + b.y - z.y) / 2;
          pairs++;
        }
      }
    if (t === 4 * DAY)
      for (const a of g.nodes) start[Math.sign(a.kind) + 1] += 3 + a.stock;
    if (t === (r === 50 ? 12 : 4) * DAY)
      fork = createHash("sha256")
        .update(JSON.stringify([snapshot(), g.dust, g.field]))
        .digest("hex");
    if (t % 40 === 0 && t > late) {
      const cell = (a: { x: number; y: number }) =>
        (a.x >> 9) + 13 * (a.y >> 9);
      const wall = (a: { x: number; y: number }) =>
        a.x < 512 || a.x >= 6144 || a.y < 512 || a.y >= 3072;
      if (r === 47) {
        variance += spread(g.nodes);
        dyeVariance += spread(dye);
      }
      tiles += new Set(g.nodes.map(cell)).size;
      walls += g.nodes.filter(wall).length;
      if (r === 46 || r === 47) {
        dyeTiles += new Set(dye.map(cell)).size;
        dyeWalls += dye.filter(wall).length;
      }
      for (const a of g.nodes) {
        if ((depth.get(a.id) ?? 0) >= 2)
          grand[Math.sign(a.kind) + 1] += 3 + a.stock;
        branchSamples += +(a.links.length === 3);
        mass += 3 + a.stock;
        seen++;
        bed += +(a.y < H / 4);
        top += +(a.y >= H / 2);
        links += a.links.length;
        const o = food[Math.sign(a.kind) + 1];
        o[4]++;
        o[5] += a.y;
      }
    }
    if (r === 50 && t % DAY === 0)
      challengeDay.push([
        g.dust.filter((p) => p.energy).length,
        g.nodes.filter((a) => a.links.length === 0).length,
        g.nodes.filter((a) => a.links.some((b) => a.kind * b.kind < 0)).length,
      ]);
    if (r >= 49 && t % DAY === 0)
      open.push([
        g.nodes.filter((a) => a.gate > 0).length,
        g.nodes.reduce((s, a) => s + a.fuel, 0),
        g.nodes.filter((a) => a.gate === 2).length,
      ]);
    if (challenge && t === challenge[0] + DAY)
      challenge.push(g.nodes.find((a) => a.id === challenge![2])?.fuel ?? 0);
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
  if (challenge && r === 49 && arm === "live") {
    const [tick, src, dst] = challenge;
    const alt = pool(r, seed, arm);
    while (alt.t < tick - 1) {
      alt.step();
      alt.check();
    }
    alt.seal(src, dst);
    while (alt.t < tick + DAY) {
      alt.step();
      alt.check();
    }
    challenge.push(alt.nodes.find((a) => a.id === dst)?.fuel ?? 0);
  }
  assert.equal(72 + g.births - g.deaths, g.nodes.length);
  const q = (n: number) => Math.round(n * 1000) / 1000;
  const mean = (n: number, k: number) => (k ? q(n / k) : null);
  return {
    round: r,
    arm,
    seed,
    days,
    census,
    ...(r === 50
      ? { unbroken: process.argv[6] === "clear", challengeDay }
      : {}),
    ...(r >= 49 ? { open, transfers, donors: donors.size, challenge } : {}),
    ...(r >= 48
      ? {
          forks,
          profile,
          stable,
          interior,
          branchSamples,
          detached: process.argv[6] === "detached",
        }
      : {}),
    ...(r === 47
      ? {
          variance: mean(variance, end / 160),
          dyeVariance: mean(dyeVariance, end / 160),
        }
      : {}),
    ...(r >= 46
      ? {
          tiles: mean(tiles, end / 160),
          wall: mean(walls, seen),
          spread: mean(tiles, seen),
        }
      : {}),
    ...(r === 46 || r === 47
      ? {
          dyeTiles: mean(dyeTiles, end / 160),
          dyeWall: mean(dyeWalls, (72 * end) / 160),
        }
      : {}),
    ...(r === 44 ? { pairs, arc: mean(arc, pairs), flashes } : {}),
    ...(r === 43 ? { start, grand: grand.map((x) => q(x / (end / 160))) } : {}),
    late: {
      born,
      died,
      snaps,
      mass: q(mass / (end / 160)),
      bed: mean(bed, seen),
      upper: mean(top, seen),
      degree: mean(links, seen),
      log,
    },
    food: food.map(([n, y, v, pos, m, h], i) => [
      n,
      mean(y, n),
      v,
      pos,
      roots[i].size,
      mean(h, m),
    ]),
    balance: [g.initial, g.matter(), g.charge, g.light, g.spent, g.energy()],
    events,
    fork,
    last: snapshot(),
    digest: createHash("sha256")
      .update(JSON.stringify([snapshot(), g.dust, g.reefs, g.field, g.spent]))
      .digest("hex"),
  };
}
console.log(
  JSON.stringify(
    (process.argv[5]
      ? [process.argv[5]]
      : ["live", "off", "clone", "redraw"]
    ).map((arm) => run(arm as Arm)),
  ),
);
