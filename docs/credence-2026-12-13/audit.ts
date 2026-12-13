// deno run --no-lock docs/credence-2026-12-13/audit.ts
// Selected development examples, independent of the population survey.
import {
  deepStrictEqual as same,
  ok,
  strictEqual as eq,
} from "node:assert/strict";
import type { Motif } from "../../apps/lab/src/confluence/tank.ts";
import { start } from "../../apps/lab/src/credence/population.ts";
import {
  alternative,
  evidence,
  traces,
} from "../../apps/lab/src/credence/traces.ts";
import {
  cap,
  type Lesson,
  type TrustStudy,
  trustStudy,
  update,
} from "../../apps/lab/src/credence/trust.ts";
import { PERIOD } from "../../apps/lab/src/imprint/memory.ts";
import { row } from "../../apps/lab/src/undertow/tide.ts";
import { RANGE } from "../../apps/lab/src/wake/physics.ts";
import { edges, key, patches } from "../../apps/lab/src/wake/water.ts";

const examples = [
  {
    trait: "contradiction",
    seed: 118,
    edge: 2430,
    born: 881,
    tick: 937,
    port: 1635,
    gene: 14,
  },
  {
    trait: "fading",
    seed: 28,
    edge: 1746,
    born: 937,
    tick: 1066,
    port: 951,
    gene: 3,
  },
  {
    trait: "cap",
    seed: 28,
    edge: 1884,
    born: 939,
    tick: 1088,
    port: 1023,
    gene: 3,
  },
];

function rim(run: TrustStudy, m: Motif) {
  eq(run.now, m.event.tick - 1);
  ok(m.sampled && m.strict && m.event.complete);
  const bonds = m.links.map((e) => run.tank.w.bonds.get(e)!);
  const grains = [...new Set(bonds.flatMap((b) => [b.u, b.v]))];
  eq(grains.length, 6);
  ok(grains.every((g) => m.event.grains.includes(g)));
  if (m.parent) ok(bonds.every((b) => b.parent === m.parent!.event.id));
  return {
    event: m.event.id,
    tick: m.event.tick,
    stage: m.stage,
    edges: m.links,
    grains,
  };
}

function replay(
  { seed, edge, born, tick, port, gene }: typeof examples[number],
  undo: boolean,
) {
  const cfg = {
    seed,
    regime: "shifting" as const,
    ...start(seed),
    detail: true,
    overrideRule: undo ? { tick: born, edge, gene } : undefined,
  };
  const path = traces(trustStudy(cfg).run()).find(({ b }) =>
    b.edge === edge && b.tick === born
  );
  ok(path);
  const { parent, child, b, obs, initial, lessons, bids } = path;
  const vote = bids.find((v) => v.tick === tick && v.port === port);
  ok(vote && vote.pivotal && !vote.upkeep);
  const draw = key(seed, born, 970000 + edge);
  eq(draw & 15, 0);
  const mutant = gene ^ (1 << ((draw >>> 4) & 3));
  eq(b.parentGene, gene);
  eq(b.gene, undo ? gene : mutant);
  eq(b.code, b.parentCode);
  eq(b.received, cap(b.gene, b.weight));

  // Cross-check the retrospective trace against the live physics.
  const run = trustStudy(cfg).run(b.launch - 1);
  const t = run.tide;
  function checkLessons(
    e: number,
    birth: number,
    rule: number,
    readings: Lesson[],
  ) {
    same(
      t.lessons.filter((p) => p.edge === e && p.born === birth && p.learned),
      readings,
    );
    for (const [i, p] of readings.entries()) {
      eq(p.gene, rule);
      ok(p.due && p.age === (i + 1) * PERIOD);
      if (i) eq(p.weight, readings[i - 1].after);
      eq(p.after, update(rule, p.weight, evidence(p), i + 1));
    }
  }
  const from = rim(run, parent);
  eq(run.tank.w.bonds.get(b.parent)!.born, b.parentBorn);
  eq(b.source, from.event);
  ok(from.edges.includes(b.parent) && child.links.includes(edge));
  run.step();
  checkLessons(b.parent, b.parentBorn, gene, obs);
  eq(obs.at(-1)!.after, b.weight);
  eq(t.launchedGene[b.parent], gene);
  eq(t.launchedShadow[b.parent], b.parentShadow);
  const emitted = t.lastChange!.emitted;
  const offset = t.s.packets.length - emitted.length;
  const packet = t.s.packets.find((p, i) =>
    emitted[i - offset] === b.parent && p.face === b.origin && p.d === b.d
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
  ok(born >= b.arrival && born < b.arrival + b.power);
  run.run(born);
  const faces = edges[edge].faces;
  eq(faces[key(seed, born, 150000 + edge) % faces.length], b.face);
  eq(t.landed[b.face], packet);
  eq(t.winner[edge], b.source);
  same(t.transfers.find((x) => x.edge === edge && x.tick === born), b);
  same(
    [t.gene[edge], t.bit[edge], t.weight[edge], t.local[edge], t.age[edge]],
    [b.gene, b.code, b.received, 0, 0],
  );
  run.run(initial.tick);
  same(t.lessons.find((p) => p.edge === edge && p.born === born), initial);
  ok(initial.age === 1 && !initial.learned && initial.weight === b.received);

  function forecast(rule: number) {
    const { weight, choice } = alternative(path!, rule, tick);
    const f = t.forecast(tick, edges[port].a, edge, weight);
    eq(row(b.code, f.predicted) & 1, choice);
    return { weight, choice, ...f };
  }
  const actual = forecast(b.gene);
  same({ ...vote, ...actual }, vote);
  const other = forecast(undo ? mutant : gene);
  eq(vote.gene, b.gene);
  run.run(tick - 1);
  eq(t.s.voltage[port], 0);
  eq(run.tank.w.bonds.get(edge)!.born, born);

  // A contact can be sheared and bought again, even in the same tick.
  const history = [];
  let partner, lastJoin;
  while (run.now < child.event.tick - 1) {
    const spent = t.adhesionCost, count = t.actions.length;
    run.step();
    const actions = t.actions.slice(count);
    const paid = actions.filter((a) =>
      a.kind === "join" || a.kind === "redirect"
    );
    eq(t.adhesionCost - spent, 32 * paid.length);
    const contact = paid.find((a) => a.edge === port);
    if (run.now === tick) {
      const pair = t.choices.filter((x) => x.port === port && !x.upkeep);
      eq(pair.length, 2);
      same(pair.find((x) => x.edge === edge), vote);
      partner = pair.find((x) => x.edge !== edge);
      ok(partner && partner.choice === 1);
      eq(partner.pivotal, !!vote.choice);
      eq(!!contact, !!vote.choice);
      if (contact) {
        eq(contact.kind, "join");
        same(contact.donors.map((d) => d.edge), pair.map((d) => d.edge));
      } else eq(t.s.voltage[port], 0);
    }
    if (contact) {
      same(
        contact.donors.map((d) => d.choice),
        contact.kind === "join" ? [1, 1] : [3, 1],
      );
      const link = run.tank.w.bonds.get(port)!;
      const offer = run.tank.connections.find((c) =>
        c.edge === port && c.tick === run.now
      );
      ok(offer);
      same([link.u, link.v, link.born, t.s.voltage[port]], [
        offer.u,
        offer.v,
        run.now,
        1,
      ]);
      lastJoin = run.now;
    }
    for (const a of actions) {
      if (a.edge !== port && a.from !== port) continue;
      if (a.kind === "shear") ok(t.sheared.has(port));
      history.push({
        tick: a.tick,
        kind: a.kind,
        edge: a.edge,
        from: a.from,
        donors: a.donors.map((d) => d.edge),
        paid: a === contact ? 32 : undefined,
      });
    }
  }
  ok(partner && lastJoin && child.event.edges.includes(port));
  eq(run.tank.w.bonds.get(port)!.born, lastJoin);
  eq(run.tank.w.bonds.get(edge)!.born, born);
  const to = rim(run, child);
  ok(
    child.event.grains.every((g) =>
      !parent.event.grains.includes(g) &&
      !parent.parent?.event.grains.includes(g)
    ),
  );
  run.step();
  ok(to.edges.every((e) => t.launchedWinner[e] === from.event));
  checkLessons(edge, born, b.gene, lessons);
  eq(lessons[0].weight, b.received);
  run.tank.check();
  return {
    from,
    obs,
    packet: b,
    route,
    initial,
    lessons,
    vote,
    actual,
    other,
    partner,
    history,
    lastJoin,
    to,
  };
}

const results = examples.map((example) => {
  const real = replay(example, false), undo = replay(example, true);
  same(real.from, undo.from);
  same(real.obs, undo.obs);
  same({
    ...real.packet,
    gene: undo.packet.gene,
    received: undo.packet.received,
  }, undo.packet);
  // The partner's vote can only be pivotal if this donor consents.
  same({ ...real.partner, pivotal: undo.partner.pivotal }, undo.partner);
  const cues = (arm: typeof real) =>
    arm.lessons.filter((p) => p.tick < example.tick).map(
      (p) => [p.tick, p.colour, p.rough],
    );
  same(cues(real), cues(undo));
  same(real.other, undo.actual);
  same(undo.other, real.actual);
  ok(
    real.vote.choice !== undo.vote.choice &&
      real.vote.predicted !== undo.vote.predicted,
  );
  return { ...example, real, undo };
});
console.log(JSON.stringify(results));
