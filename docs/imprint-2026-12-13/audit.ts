// deno run --no-lock --allow-read=. audit.ts
// Check raw counts independently of report.ts. Emit JSON only after all checks.
import {
  deepStrictEqual as same,
  ok,
  strictEqual as eq,
} from "node:assert/strict";
import type { Motif } from "../../apps/lab/src/confluence/tank.ts";
import { FORK, PERIOD, predict } from "../../apps/lab/src/imprint/memory.ts";
import {
  type Example,
  examples,
  preset,
  Tape,
} from "../../apps/lab/src/imprint/replay.ts";
import {
  type Series,
  series,
  settings,
} from "../../apps/lab/src/imprint/series.ts";
import { measure, Study } from "../../apps/lab/src/imprint/study.ts";
import { row } from "../../apps/lab/src/undertow/tide.ts";
import { RANGE } from "../../apps/lab/src/wake/physics.ts";
import { edges, key, patches } from "../../apps/lab/src/wake/water.ts";

type Score = ReturnType<typeof measure>;
type Row = { series: Series; seed: number; arms: Record<string, Score> };
const read = (file: string) =>
  Deno.readTextFileSync(new URL(file, import.meta.url));
const ranges = {
  main: [10001, 10256],
  fork: [10301, 10428],
  relearn: [10501, 10628],
  sensitivity: [10651, 10714],
};

function archive(group: Series) {
  const [first, last] = ranges[group];
  const rows: Row[] = read(group + ".jsonl").trim().split("\n").map((line) =>
    JSON.parse(line)
  );
  const report = JSON.parse(read(group + ".json"));
  const names = [...series[group]].sort();
  same([report.series, report.start, report.last, report.n, rows.length], [
    group,
    first,
    last,
    last - first + 1,
    last - first + 1,
  ]);
  same(Object.keys(report.totals).sort(), names);
  for (const [i, r] of rows.entries()) {
    eq(r.series, group);
    eq(r.seed, first + i);
    same(Object.keys(r.arms).sort(), names);
  }
  // Replay every treatment at the first held-out seed, with a stop at the fork.
  for (const name of names) {
    const run = new Study(settings(group, name, first)).run(FORK);
    const mutations = run.tide.mutations;
    same(measure(run.run()), rows[0].arms[name], group + "/" + name);
    if (run.cfg.fork) eq(run.tide.mutations, mutations);
    const scores = rows.map((r) => r.arms[name]);
    const totals = report.totals[name];
    const counts = (values: number[]) => {
      ok(values.every((v) => Number.isSafeInteger(v) && v >= 0));
      return values.reduce((a, b) => a + b, 0);
    };
    for (const field of Object.keys(scores[0]) as (keyof Score)[]) {
      if (field !== "depth") {
        eq(
          totals[field],
          counts(scores.map((s) => s[field])),
        );
      }
    }
    const depth = Array.from(
      { length: 10 },
      (_, d) => [0, 1].map((j) => counts(scores.map((s) => s.depth[d][j]))),
    );
    same(totals.depth, depth);
    eq(totals.zeroWorlds, scores.filter((s) => s.rims === 0).length);
    eq(totals.per100, totals.rims * 100 / (48 * scores.length));
  }
  return { first, last, rows: rows.length, replaySeed: first, replayed: names };
}

// Reconstruct each six-grain rim directly before discharge. A larger event
// can contain additional partners, so event.grains alone is insufficient.
function rim(run: Study, m: Motif) {
  eq(run.now, m.event.tick - 1);
  ok(m.sampled && m.strict && m.event.complete);
  const bonds = m.links.map((k) => run.tank.w.bonds.get(k)!);
  const grains = [...new Set(bonds.flatMap((b) => [b.u, b.v]))];
  eq(grains.length, 6);
  ok(grains.every((g) => m.event.grains.includes(g)));
  if (m.parent) ok(bonds.every((b) => b.parent === m.parent!.event.id));
  return {
    stage: m.stage,
    event: m.event.id,
    tick: m.event.tick,
    edges: m.links,
    grains,
  };
}

function handoff(example: Example) {
  const cfg = preset(example);
  const tape = new Tape(cfg, example);
  const { parent, child, b, obs, initial, bid } = tape.story!;
  const run = new Study(cfg).run(b.launch - 1);
  const t = run.tide;
  const from = rim(run, parent);
  eq(run.tank.w.bonds.get(b.parent)!.born, b.parentBorn);
  eq(b.source, from.event);
  ok(from.edges.includes(b.parent) && child.links.includes(b.edge));
  eq(b.code, b.parentCode);
  ok(b.received !== 0 && b.received === b.weight);
  run.step();
  function observations(edge: number, born: number) {
    const changes = t.probes.filter((p) =>
      p.edge === edge && p.born === born && p.learned
    );
    for (const [i, p] of changes.entries()) {
      ok(p.due && p.age === (i + 1) * PERIOD);
      if (i) eq(p.weight, changes[i - 1].after);
      eq(
        p.after,
        Math.max(-3, Math.min(3, p.weight + (p.colour === p.rough ? 1 : -1))),
      );
    }
    return changes;
  }
  const observed = observations(b.parent, b.parentBorn);
  same(observed, obs);
  eq(observed.at(-1)!.after, b.weight);

  // Follow the actual packet object from emission to the selected face.
  const emitted = t.lastChange!.emitted;
  const offset = t.s.packets.length - emitted.length;
  const packet = t.s.packets.find((p, i) =>
    emitted[i - offset] === b.parent &&
    p.face === b.origin && p.d === b.d
  );
  ok(packet);
  eq(packet.power, b.power);
  eq(b.arrival, b.launch + RANGE);
  const route = [b.origin];
  while (run.now < b.arrival) {
    route.push(patches[packet.face].next[b.d]);
    run.step();
    eq(packet.face, route.at(-1));
  }
  eq(packet.face, b.face);
  ok(b.tick >= b.arrival && b.tick < b.arrival + b.power);
  run.run(b.tick);
  const faces = edges[b.edge].faces;
  eq(faces[key(cfg.seed, b.tick, 150000 + b.edge) % faces.length], b.face);
  eq(t.landed[b.face], packet);
  eq(t.winner[b.edge], b.source);
  eq(t.weight[b.edge], b.received);
  eq(t.age[b.edge], 0);
  eq(t.bit[b.edge], b.code);
  run.run(initial.tick);
  same(t.probes.find((p) => p.edge === b.edge && p.born === b.tick), initial);
  ok(initial.age === 1 && !initial.learned && initial.weight === b.received);
  const empty = predict(cfg, initial.tick, edges[b.edge].a, b.edge, 0);
  eq(initial.zero, empty.predicted);
  ok(initial.predicted !== initial.zero);
  eq(initial.predicted === initial.rough, example !== "wrong");
  if (example === "wrong") ok(b.arrival <= FORK && b.tick > FORK);

  let bridge;
  if (example === "bridge" || example === "build" || example === "early") {
    ok(bid && bid.pivotal && !bid.upkeep && bid.age < PERIOD);
    run.run(bid.tick - 1);
    const spent = t.counts.spent;
    run.step();
    const action = t.actions.find((a) =>
      a.kind === "join" && a.tick === bid.tick && a.edge === bid.port
    );
    ok(
      action && action.donors.length === 2 &&
        action.donors.every((d) => d.choice === 1),
    );
    ok(action.donors.some((d) => d.edge === b.edge && d.code === b.code));
    eq(t.counts.spent - spent, 32);
    eq(t.s.voltage[bid.port], 1);
    same(
      t.bids.find((v) =>
        v.edge === b.edge && v.tick === bid.tick && v.port === bid.port
      ),
      bid,
    );
    eq(bid.weight, b.received);
    eq(row(b.code, bid.predicted) & 1, 1);
    eq(row(b.code, bid.zero) & 1, 0);
    const shear = tape.run.tide.actions.find((a) =>
      a.kind === "shear" && a.edge === bid.port &&
      a.tick > bid.tick && a.tick < child.event.tick
    );
    let other;
    if (example !== "bridge") {
      const reset = new Tape(
        { ...cfg, reset: { edge: b.edge, tick: b.tick } },
        undefined,
        tape.story,
      );
      eq(reset.story!.bid!.choice, 0);
      eq(reset.story!.initial.weight, 0);
      eq(reset.story!.child.event.tick, child.event.tick);
      const otherJoin = reset.portEvents.find((a) => a.kind === "join")?.tick;
      other = { reset: reset.story!.bid, otherJoin };
    }
    if (example === "early") {
      eq(obs[0].weight, 0);
      eq(bid.tick, 613);
      eq(other!.otherJoin, 688);
      eq(child.event.tick, 728);
      ok(child.event.edges.includes(bid.port));
      run.run(child.event.tick - 1);
      eq(run.tank.w.bonds.get(bid.port)!.born, bid.tick);
      bridge = { bid, spent: 32, other, actions: tape.portEvents };
    } else {
      ok(shear && !child.event.edges.includes(bid.port));
      if (example === "build") {
        eq(obs[0].weight, 0);
        same([initial.tick, bid.tick, bid.port, shear.tick], [
          620,
          652,
          1679,
          653,
        ]);
      }
      run.run(shear.tick - 1);
      eq(run.tank.w.bonds.get(bid.port)!.born, bid.tick);
      run.step();
      ok(t.sheared.has(bid.port));
      bridge = {
        bid,
        donors: action.donors.map((d) => d.edge),
        spent: 32,
        sheared: shear.tick,
        other,
      };
    }
  }
  run.run(child.event.tick - 1);
  const to = rim(run, child);
  eq(run.tank.w.bonds.get(b.edge)!.born, b.tick);
  ok(child.event.grains.every((g) =>
    !parent.event.grains.includes(g) &&
    !parent.parent?.event.grains.includes(g)
  ));
  run.step();
  ok(to.edges.every((e) => t.launchedWinner[e] === from.event));
  const childObservations = observations(b.edge, b.tick);
  eq(childObservations[0].weight, b.received);
  if (example === "wrong") {
    ok(
      childObservations.some((p) =>
        p.weight * b.received < 0 && p.predicted === p.rough
      ),
    );
  }
  run.tank.check();
  return {
    cfg,
    from,
    observations: obs,
    packet: b,
    route,
    first: initial,
    childObservations,
    bridge,
    to,
  };
}

const archives = Object.fromEntries(
  (Object.keys(ranges) as Series[]).map((g) => [g, archive(g)]),
);
const handoffs = Object.fromEntries(
  (Object.keys(examples) as Example[]).map((k) => [k, handoff(k)]),
);
console.log(JSON.stringify({ archives, handoffs }, null, 2));
