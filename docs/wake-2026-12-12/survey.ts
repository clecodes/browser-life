import { shift } from "../../apps/lab/src/wake/water.ts";
import { audit } from "../../apps/lab/src/wake/audit.ts";
import {
  advance,
  type Event,
  type World,
} from "../../apps/lab/src/wake/watch.ts";
import { stack } from "../../apps/lab/src/wake/source.ts";
import {
  END,
  editable,
  route,
  to,
  make,
  intervene,
  findLoose,
  same,
  follows,
  type Setup,
} from "../../apps/lab/src/wake/measure.ts";
function run(w: World, end: number) {
  let low = Infinity,
    peak = 0;
  while (w.sea.t < end) {
    const events = advance(w);
    peak = Math.max(peak, w.sea.bonded.size);
    if (events.length || w.sea.t % 32 === 0)
      low = Math.min(low, audit(w.sea).loose);
  }
  audit(w.sea);
  const complete = w.records.filter((r) => r.complete);
  return {
    low,
    peak,
    events: w.records.length,
    complete: complete.length,
    contacts: complete.reduce((n, r) => n + r.edges.length, 0),
    graphs: complete.filter((r) => r.code),
  };
}
function contrast(setup: Setup, b: Event, records: Event[]) {
  const prior = to(make(setup), b.tick - 1);
  const expected = records.filter((r) => r.parent === b.id && r.code === "22");
  const out = [];
  for (const mode of ["untouched", "muted", "dispersed", "edited"] as const) {
    const w = structuredClone(prior);
    const release = intervene(w, b, mode);
    const target = stack(mode === "edited" ? "23" : "22", b.centre).sort(
      (x, y) => x - y,
    );
    const mid = release.find((r) => r.complete && same(r.edges, target));
    const packets = w.sea.packets.filter((p) => p.left === 4);
    const budget = [packets.length, packets.reduce((n, p) => n + p.power, 0)];
    const summary = run(w, END);
    if (
      mode === "untouched" &&
      JSON.stringify(w.records) !== JSON.stringify(records)
    )
      throw Error("Replay drift");
    const graphs = summary.graphs.filter((r) => r.tick > b.tick);
    const at = expected.filter((r) =>
      graphs.some((g) => g.tick === r.tick && same(g.edges, r.edges)),
    ).length;
    const local = mid ? graphs.filter((r) => follows(mid, r)) : [];
    // Search all three graph types in the same six places, even if
    // the middle assembly did not fire intact after the intervention.
    const nearby = graphs.filter(
      (g) =>
        g.tick - b.tick > 44 &&
        g.tick - b.tick <= 210 &&
        g.first > b.tick &&
        !g.grains.some((v) => b.grains.includes(v)) &&
        [0, 1, 2, 3, 4, 5].some((d) => shift(b.centre, d, 4) === g.centre),
    );
    out.push({
      mode,
      budget,
      heading: mid?.directions ?? [],
      spectrum: [...new Set(packets.map((p) => 100 * p.d + p.power))]
        .sort((a, b) => a - b)
        .map((k) => [
          k,
          packets.filter((p) => 100 * p.d + p.power === k).length,
        ]),
      child: graphs.filter((g) => g.parent === mid?.id).map((g) => g.id),
      at,
      nearby: nearby.map((g) => g.id),
      mid: mid?.code ?? null,
      local: local.map((r) => r.id),
      graphs,
      contacts: summary.contacts,
    });
  }
  return { b: b.id, expected: expected.map((r) => r.id), out };
}
function seeded(setup: Setup) {
  const w = make(setup),
    summary = run(w, END);
  const { a, bs, cs, fork } = route(w.records, setup.source);
  const b = bs.find(editable);
  const interventions =
    setup.source === "22" && setup.policy === "flow" && !setup.phase && b
      ? contrast(setup, b, w.records)
      : undefined;
  return {
    ...setup,
    ...summary,
    a: a?.id ?? 0,
    bs: bs.map((r) => r.id),
    cs: cs.map((r) => r.id),
    fork,
    interventions,
  };
}
function loose(setup: Setup) {
  const w = make(setup),
    summary = run(w, 2400);
  const { groups, pairs, triples, verified } = findLoose(w.records);
  const wide = findLoose(w.records, true);
  const ids = new Set(wide.triples.flat().map((r) => r.id));
  return {
    ...setup,
    ...summary,
    groups: groups.length,
    allPairs: wide.pairs.length,
    allTriples: wide.triples.map((seq) => seq.map((r) => r.id)),
    allVerified: wide.verified.map((seq) => seq.map((r) => r.id)),
    pairs: pairs.length,
    triples: triples.map((seq) => seq.map((r) => r.id)),
    verified: verified.map((seq) => seq.map((r) => r.id)),
    nonlinear: verified.filter(([r]) => r.junctions || r.cycles).length,
    samples: groups.filter((r) => ids.has(r.id)),
  };
}
const sea = Deno.args[0] === "sea";
const first = Number(Deno.args[1] ?? (sea ? 201 : 101)),
  last = Number(Deno.args[2] ?? (sea ? 232 : 148));
for (let seed = first; seed <= last; seed++) {
  if (sea) {
    for (const policy of ["flow", "scatter", "silent"] as const)
      console.log(
        JSON.stringify(loose({ seed, policy, source: "sea", phase: 0 })),
      );
  } else {
    for (const source of ["22", "33"] as const)
      for (const [policy, phase] of [
        ["flow", 0],
        ["scatter", 0],
        ["steady", 0],
        ["flow", 113],
        ["silent", 0],
      ] as const)
        console.log(JSON.stringify(seeded({ seed, policy, source, phase })));
  }
}
