import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  byteMeans, byteVerdict, completeness, confirmDivisions, countVerdict, distinctVectors, duplicateSeeds, evaluateS4, evaluateS5,
  founderSurvivorship, gate, kOfN, lineageDepth, median, mixingMeasures, pairedFounders, permutationNull, pickRows, ranks, rootOf, sameSign, spearman, targetCensus, type BodyRow,
  type ByteSeed, type Pair, type Reader,
} from "../fold/lib/evo-stats.ts";

describe("statistics", () => {
  it("median handles odd, even and empty", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
  it("ranks average ties", () => {
    expect(ranks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
    expect(ranks([5, 5, 5])).toEqual([2, 2, 2]);
  });
  it("spearman: perfect monotone gives 1, reversed -1, ties use average ranks, no variance gives null", () => {
    expect(spearman([1, 2, 3, 4, 5], [1, 8, 27, 64, 125])).toBeCloseTo(1, 12);
    expect(spearman([1, 2, 3, 4], [9, 7, 3, 1])).toBeCloseTo(-1, 12);
    expect(spearman([1, 2, 2, 3], [1, 2, 3, 4])).toBeCloseTo(4.5 / Math.sqrt(22.5), 12);
    expect(spearman([1, 2, 3], [7, 7, 7])).toBeNull();
    expect(spearman([1, 2], [1, 2])).toBeNull();
  });
  it("permutation null is deterministic and sits below a real resemblance", () => {
    const pairs: Pair[] = [];
    for (let s = 1; s <= 2; s++) for (let i = 0; i < 20; i++) pairs.push({ seed: s, parent: [i, 5], daughter: [i + 0.5, 5] });
    const a = permutationNull(pairs, 2), b = permutationNull(pairs, 2);
    expect(a).toEqual(b);
    expect(a[0]!).toBeLessThan(0.6);
    expect(a[1]).toBeNull(); // byte 1 has no variance
  });
});

describe("verdicts", () => {
  it("kOfN is 3 of 4 fixed, with unknowns", () => {
    expect(kOfN([true, true, true, false])).toBe("PASS");
    expect(kOfN([true, true, false, false])).toBe("FAIL");
    expect(kOfN([true, true, undefined, false])).toBe("not evaluable");
    expect(kOfN([true])).toBe("not evaluable"); // three seeds not given
    expect(countVerdict(["PASS", "FAIL", "not evaluable"], 2)).toBe("not evaluable");
  });
  it("sameSign: zero has no sign, null never counts", () => {
    expect(sameSign([1, 2, 3, -1]).verdict).toBe("PASS");
    expect(sameSign([1, 2, 0, -1]).verdict).toBe("FAIL");
    expect(sameSign([1, 2, null, null]).verdict).toBe("FAIL");
    expect(sameSign([-1, -2, -3, null])).toMatchObject({ verdict: "PASS", sign: -1 });
  });

  const seed = (live: number, neutral: number, m6: number, m7: number): ByteSeed => ({ live, neutral, markers: [m6, m7] });
  it("byte table where exactly 2 bytes count", () => {
    const table: Record<number, ByteSeed[]> = {
      1: [seed(10, 1, 0.5, 2), seed(9, -1, 0.2, 1), seed(11, 2, 0.3, 2), seed(-4, 1, 0.1, 1)], // + on 3 seeds: counts
      2: [seed(-8, -1, 0.5, 2), seed(-7, 0, 0.2, 1), seed(-6, 2, 0.3, 2), seed(-9, 1, 0.1, 1)], // - on 4 seeds: counts
      3: [seed(5, 1, 0.5, 2), seed(5, 1, 0.2, 1), seed(-5, 1, 0.3, 2), seed(-5, 1, 0.1, 1)], // signs split: no
      4: [seed(3, 1, 0.5, 4), seed(3, 1, 0.2, 4), seed(3, 1, 0.3, 4), seed(3, 1, 0.1, 4)], // marker bigger: no
      5: [seed(2, 3, 0.5, 1), seed(2, -3, 0.2, 1), seed(2, 3, 0.3, 1), seed(2, 3, 0.1, 1)], // neutral bigger: no
    };
    const v = Object.entries(table).map(([b, t]) => [Number(b), byteVerdict(t)] as const);
    expect(v.filter(([, r]) => r.verdict === "PASS").map(([b]) => b)).toEqual([1, 2]);
    expect(v.find(([b]) => b === 1)![1].sign).toBe(1);
    expect(v.find(([b]) => b === 2)![1].sign).toBe(-1);
    expect(countVerdict(v.map(([, r]) => r.verdict), 2)).toBe("PASS");
  });
  it("byte verdict needs sign and size on the same seeds", () => {
    // Signs + + + -: the - seed and two + seeds exceed; the third + seed does not. Never 3 qualifying of one sign.
    expect(byteVerdict([seed(5, 1, 0, 0), seed(5, 1, 0, 0), seed(1, 2, 0, 0), seed(-5, 1, 0, 0)]).verdict).toBe("FAIL");
    // The marker bigger on one of three same-sign seeds.
    expect(byteVerdict([seed(5, 1, 0, 6), seed(5, 1, 0, 0), seed(5, 1, 0, 0), seed(0, 0, 0, 0)]).verdict).toBe("FAIL");
    // identical genotypes summed over different body counts differ by ~1e-13: rounding must not read as a shift (final review)
    expect(byteVerdict([seed(-2.27e-13, 0, 0, 0), seed(-2.27e-13, 0, 0, 0), seed(-2.27e-13, 0, 0, 0), seed(-2.27e-13, 0, 0, 0)]).verdict).not.toBe("PASS");
    // Missing seeds leave it open.
    expect(byteVerdict([seed(5, 1, 0, 0), seed(5, 1, 0, 0), { live: undefined, neutral: 1, markers: [0, 0] }]).verdict).toBe("not evaluable");
  });
});

describe("divisions and bodies", () => {
  it("targetCensus finds the first census at or after a step", () => {
    const steps = [0, 500, 1000, 1500];
    expect(targetCensus(steps, 600)).toBe(1000);
    expect(targetCensus(steps, 1000)).toBe(1000);
    expect(targetCensus(steps, 1501)).toBeNull();
  });
  it("confirms divisions by presence at the target census only; descendants never stand in", () => {
    const steps = Array.from({ length: 17 }, (_, i) => i * 500); // 0 .. 8000
    // Lineage presence intervals [from, to] at census steps.
    const alive: Record<number, [number, number]> = { 1: [0, 500], 2: [1000, 3500], 3: [1000, 4500], 4: [4000, 8000], 5: [4000, 5000], 6: [5000, 8000], 7: [5000, 6000], 8: [6500, 8000], 9: [6500, 8000], 10: [1000, 1000], 11: [1500, 8000], 12: [1500, 8000] };
    const present = (id: number, t: number) => !!alive[id] && alive[id][0] <= t && t <= alive[id][1];
    const divs = [
      { step: 1000, parent: 1, daughters: [2, 3] }, // both present at 3000: confirmed
      { step: 4000, parent: 2, daughters: [4, 5] }, // 5 gone by 6000: unconfirmed
      { step: 5000, parent: 3, daughters: [6, 7] }, // 7 divided at 6500 (absent at 7000): unconfirmed, though its daughters live
      { step: 6500, parent: 7, daughters: [8, 9] }, // target 8500 past the last census: pending
      { step: 1000, parent: 1, daughters: [10, 3] }, // 10 divided at 1500, its daughters 11 and 12 live: still unconfirmed
    ];
    const c = confirmDivisions(divs, steps, present);
    expect(c.flags).toEqual(["confirmed", "unconfirmed", "unconfirmed", "pending", "unconfirmed"]);
    expect([c.confirmed, c.unconfirmed, c.pending]).toEqual([1, 3, 1]);
  });
  it("lineage depth counts divisions and links separately", () => {
    const d = lineageDepth([
      { parent: 1, child: 2, division: true }, { parent: 1, child: 3, division: true },
      { parent: 2, child: 4, division: false }, { parent: 4, child: 5, division: true }, { parent: 4, child: 6, division: true },
    ]);
    expect(d).toEqual({ divisionDepth: 2, linkDepth: 3 });
  });
  const b = (beads: number, genes: number[], empty = false, id = 1): BodyRow => ({ id, beads, A: 20, B: 5, D: 10, Eraw: 1, hairs: 0, empty, genes });
  it("byte means split between-body and bead-weighted", () => {
    const m = byteMeans([b(10, [0, 0, 0, 0, 0, 0, 0, 0]), b(30, [8, 8, 8, 8, 8, 8, 8, 8])])!;
    expect(m.between[0]).toBe(4);
    expect(m.weighted[0]).toBe(6);
    expect(byteMeans([])).toBeNull();
  });
  it("founder survivorship follows division and fragment links, not merges; orphans are unattributed", () => {
    const g = [0, 0, 0, 0, 0, 0, 0, 0];
    const first = [b(40, g, false, 1), b(50, g, false, 2), b(60, g, false, 3)];
    // 1 divided into 4 and 5; 5 shed fragment 6; 2 died; 3 carries on; 9 is an orphan (no parent link).
    const parentOf = new Map([[4, 1], [5, 1], [6, 5]]);
    const last = [b(30, g, false, 4), b(20, g, false, 5), b(10, g, true, 6), b(60, g, false, 3), b(30, g, false, 9)];
    const f = founderSurvivorship(first, last, parentOf);
    expect(founderSurvivorship(first, [b(30, g, false, 9)], parentOf)).toMatchObject({ withLiving: 0, topByBodies: null, topByBeads: null });
    expect([f.founders, f.withLiving, f.withNonEmpty]).toEqual([3, 2, 2]);
    expect([f.bodies, f.beads, f.unattributedBodies, f.unattributedBeads]).toEqual([5, 150, 1, 30]);
    expect(f.topByBodies).toEqual({ founder: 1, share: 3 / 5 });
    expect(f.topByBeads).toEqual({ founder: 1, share: 60 / 150 }); // ties with founder 3 go to the first founder
    expect(f.perFounder.find((x) => x.founder === 2)).toEqual({ founder: 2, startBeads: 50, bodies: 0, nonEmpty: 0, beads: 0 });
    expect(f.perFounder.find((x) => x.founder === 1)!.nonEmpty).toBe(2);
  });
  it("distinct vectors use centred 16-level bins", () => {
    const g = [176, 96, 64, 32, 32, 128, 128, 128];
    expect(distinctVectors([b(10, g), b(10, g.map((x) => x - 0.4)), b(10, g.map((x) => x + 7))])).toBe(1);
    expect(distinctVectors([b(10, g), b(10, [...g.slice(0, 7), 150])])).toBe(2);
  });
});

describe("completeness", () => {
  it("accepts a full, evenly spaced census and names each defect", () => {
    expect(completeness([0, 500, 1000], 1000).reasons).toEqual([]);
    expect(completeness([0, 500, 1000], 1000).every).toBe(500);
    expect(completeness([500, 1000], 1000).reasons).toEqual(["first census at step 500, not 0"]);
    expect(completeness([0, 500, 1000], 1500).reasons).toEqual(["last census at step 1000, expected 1500"]);
    expect(completeness([0, 500, 1000], null).reasons).toEqual(["expected final step unknown (no --steps and no summary.json steps)"]);
    expect(completeness([0, 500, 1500, 2000], 2000).reasons[0]).toMatch(/^census cadence not constant at 500 \(1 gap: 500->1500\)/);
    expect(completeness([0, 500, 500, 1000], 1000).reasons[0]).toMatch(/cadence not constant/); // duplicated row
    expect(completeness([0], 1000).reasons).toEqual(["last census at step 0, expected 1000", "only 1 census row"]);
    expect(completeness([0, 500], 500, 2).reasons).toEqual(["2 lines did not parse"]);
    expect(completeness([], 500).reasons).toEqual(["no census rows"]);
  });
  it("duplicate seeds and gating", () => {
    expect(duplicateSeeds([1, 2, 3, 4])).toEqual([]);
    expect(duplicateSeeds([1, 2, 1, 1, 3, 3])).toEqual([1, 3]);
    expect(gate("PASS", [{ complete: true }, null, { complete: false }])).toBe("INCOMPLETE");
    expect(gate("FAIL", [{ complete: false }])).toBe("INCOMPLETE");
    expect(gate("PASS", [{ complete: true }, null])).toBe("PASS");
  });
});

// ---------------------------------------------------------------- synthetic run directories, end to end

const root = mkdtempSync(join(tmpdir(), "fold-evo-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const reader = (dir: string): Reader => (arm, seed, file) => {
  const p = join(dir, `${arm}-s${seed}`, file);
  return existsSync(p) ? readFileSync(p, "utf8").split("\n") : null;
};
type FakeBody = { id: number; beads: number; Eraw: number; D?: number; hairs?: number; empty?: boolean; genes: number[]; cx?: number; cy?: number };
function writeRun(dir: string, arm: string, seed: number, rows: { step: number; bodies: FakeBody[] }[], events: unknown[], summary?: Record<string, unknown>) {
  const d = join(dir, `${arm}-s${seed}`);
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, "census.jsonl"), rows.map((r) => JSON.stringify({
    step: r.step, totals: {}, residual: 0, events: { birthsRefused: 0 },
    bodies: r.bodies.map((x) => ({ id: x.id, beads: x.beads, A: x.empty ? 2 : 40, B: x.empty ? 0 : 10, D: x.D ?? 20, Eraw: x.Eraw, hairs: x.hairs ?? 0, empty: !!x.empty, genes: x.genes, cx: x.cx, cy: x.cy })),
  })).join("\n") + "\n");
  writeFileSync(join(d, "events.jsonl"), events.map((e) => JSON.stringify(e)).join("\n") + (events.length ? "\n" : ""));
  if (summary) writeFileSync(join(d, "summary.json"), JSON.stringify(summary));
}

describe("S4 end to end", () => {
  const dir = join(root, "s4");
  // Folder: lineage 1 divides every 4,000 steps from step 4,000 (the newest daughter divides next). Daughters copy the
  // parent's bytes, offset by +-1, and bytes differ between parents, so resemblance is high. Seed 4 has only 5
  // divisions; on seed 1 one daughter of the 7th division vanishes 1,000 steps after it (unconfirmed).
  const nDiv = (s: number) => s === 4 ? 5 : 7;
  for (let s = 1; s <= 4; s++) {
    const genes = new Map<number, number[]>([[1, [100, 100, 100, 100, 100, 100, 128, 128]]]);
    const alive = new Set([1]), events: unknown[] = [], rows: { step: number; bodies: FakeBody[] }[] = [];
    let next = 2, dividing = 1;
    const prevBodies = () => [...alive].map((id) => ({ key: id, lineage: id, step: 0, beads: 50, grains: { A: 40, B: 10 }, E: 1, genes: genes.get(id)! }));
    for (let step = 0; step <= 42000; step += 1000) {
      const k = step / 4000;
      if (step > 0 && step % 4000 === 0 && k <= nDiv(s)) {
        const parent = prevBodies().find((p) => p.lineage === dividing)!, a = next++, b = next++;
        genes.set(a, parent.genes.map((g, i) => i < 6 ? g + 7 * a + 1 : g)); genes.set(b, parent.genes.map((g, i) => i < 6 ? g + 7 * a - 1 : g));
        alive.delete(dividing); alive.add(a); alive.add(b);
        events.push({ step, divisions: [{ step, parent: dividing, daughters: [a, b], parentCensus: parent, daughterCensus: [], shares: [0.5, 0.5] }], fragments: [], merges: [], deaths: [], founders: [] });
        dividing = b;
      }
      if (s === 1 && step === 29000) { alive.delete(15); events.push({ step, divisions: [], fragments: [], merges: [], deaths: [{ step, lineage: 15 }], founders: [] }); }
      rows.push({ step, bodies: [...alive].map((id) => ({ id, beads: 50, Eraw: s === 4 ? 0.2 : 2, genes: genes.get(id)! })) });
    }
    writeRun(dir, "folder", s, rows, events);
    writeRun(dir, "rounder", s, Array.from({ length: 43 }, (_, i) => ({ step: i * 1000, bodies: [{ id: 1, beads: 50, Eraw: 0.5, genes: [48, 224, 64, 32, 32, 128, 128, 128] }] })), []);
  }

  it("evaluates division, resemblance and form", () => {
    const o = evaluateS4(reader(dir), [1, 2, 3, 4], 42000);
    expect(o.missing).toEqual([]);
    expect(o.incomplete).toEqual([]);
    expect(o.bars.division.confirmed).toEqual([6, 7, 7, 5]);
    expect(o.bars.division.verdict).toBe("PASS");
    expect(o.resemblanceDetail.nPairs).toBe(7 * 2 * 3 + 5 * 2 - 1); // the vanished daughter has no pair
    expect(o.resemblanceDetail.rho.every((r) => r != null && r > 0.9)).toBe(true);
    expect(o.bars.resemblance.verdict).toBe("PASS");
    expect(o.bars.formFollowsBytes.perSeed).toEqual([true, true, true, false]);
    expect(o.bars.formFollowsBytes.verdict).toBe("PASS");
    const p1 = o.perSeed[1] as { folder: { form: { step: number }; formExact: boolean; deaths: number } };
    expect(p1.folder.form.step).toBe(40000);
    expect(p1.folder.formExact).toBe(true);
    expect(p1.folder.deaths).toBe(1);
  });
  it("falls back to the live arm and marks missing arms not evaluable", () => {
    const d2 = join(root, "s4-live");
    writeRun(d2, "live", 1, [{ step: 0, bodies: [{ id: 1, beads: 50, Eraw: 1, genes: [1, 2, 3, 4, 5, 6, 7, 8] }] }], []);
    const o = evaluateS4(reader(d2), [1, 2], 0);
    expect(o.incomplete).toEqual([]); // one row at step 0 is a complete zero-step run
    expect((o.perSeed[1] as { folderArm: string }).folderArm).toBe("live");
    expect(o.missing).toContain("rounder s1");
    expect(o.missing).toContain("folder (or live) s2");
    expect(o.bars.division.verdict).toBe("not evaluable"); // 0 true, s2 missing + 2 seeds not given: 3 unknown
    expect(o.bars.division.perSeed).toEqual([false, null]);
    expect(o.bars.resemblance.verdict).toBe("not evaluable");
    expect(o.bars.formFollowsBytes.verdict).toBe("INCOMPLETE"); // no census at step 40,000
    expect(o.formIncomplete).toEqual(["live s1: no census at step 40000"]);
  });
  it("an incomplete or duplicated run makes a bar that would pass INCOMPLETE", () => {
    // Expected 50,000 steps: every run ends at 42,000.
    const short = evaluateS4(reader(dir), [1, 2, 3, 4], 50000);
    expect(short.bars.division.verdict).toBe("INCOMPLETE");
    expect(short.bars.resemblance.verdict).toBe("INCOMPLETE");
    expect(short.bars.formFollowsBytes.verdict).toBe("INCOMPLETE");
    expect(short.incomplete).toContain("folder s1: last census at step 42000, expected 50000");
    // No --steps and no summary.json: the final step is unknown.
    expect(evaluateS4(reader(dir), [1, 2, 3, 4]).bars.division.verdict).toBe("INCOMPLETE");
    // A seed given twice.
    const dup = evaluateS4(reader(dir), [1, 2, 3, 3], 42000);
    expect(dup.duplicates).toEqual([3]);
    expect(dup.bars.division.verdict).toBe("INCOMPLETE");
    expect(dup.incomplete).toContain("folder s3: seed 3 given more than once");
    expect(dup.incomplete).not.toContain("folder s1: seed 1 given more than once");
  });
  it("reads the final step from summary.json and reports the runner's own count", () => {
    const d3 = join(root, "s4-summary");
    const rows = [0, 1000, 2000, 3000].map((step) => ({ step, bodies: [{ id: 1, beads: 50, Eraw: 1, genes: [1, 2, 3, 4, 5, 6, 7, 8] }] }));
    writeRun(d3, "folder", 1, rows, [], { steps: 3000, confirmedDivisions: 2 });
    writeRun(d3, "rounder", 1, rows.slice(0, 3), [], { steps: 3000 }); // the last row is missing
    const o = evaluateS4(reader(d3), [1]);
    const p = o.perSeed[1] as { folder: { complete: boolean; expectedFrom: string; runnerConfirmed: number; confirmed: number }; rounder: { complete: boolean } };
    expect([p.folder.complete, p.folder.expectedFrom, p.folder.runnerConfirmed, p.folder.confirmed]).toEqual([true, "summary.json", 2, 0]);
    expect(p.rounder.complete).toBe(false);
    expect(o.incomplete).toEqual(["rounder s1: last census at step 2000, expected 3000"]);
    expect(evaluateS4(reader(d3), [1], 4000).incomplete).toContain("folder s1: last census at step 3000, expected 4000; summary.json steps 3000 differs from --steps 4000");
  });
});

describe("S5 end to end", () => {
  const dir = join(root, "s5");
  const founder = [176, 96, 64, 32, 32, 128, 128, 128];
  // Live shifts per byte (seeds 1..4): 1 up 10, 2 down 8, 3 split signs, 4 up 3 (marker 7 moves 4), 5 up 2 (neutral up 3).
  const liveShift = (s: number) => [1, 10, -8, s <= 2 ? 5 : -5, 3, 2, 0.5, 4];
  const neutralShift = () => [0, 1, -1, 1, 1, 3, 0.2, 0.3];
  const end = (shift: number[], k: number) => founder.map((g, i) => g + shift[i] + (k % 2 ? 0.5 : -0.5) * (i === 0 ? 1 : 0));
  for (let s = 1; s <= 4; s++) {
    for (const arm of ["live", "neutral"] as const) {
      const sh = arm === "live" ? liveShift(s) : neutralShift(), allEmpty = arm === "live" && s === 4;
      const first = Array.from({ length: 8 }, (_, k) => ({ id: k + 1, beads: 40, Eraw: 0.3, genes: founder }));
      const last = Array.from({ length: 6 }, (_, k) => ({ id: 20 + k, beads: 40 + 10 * k, Eraw: arm === "live" ? 1.5 : 0.8, D: arm === "live" ? 20 + s : 22, empty: allEmpty, genes: end(sh, k) }));
      const mid = first.slice(0, 5);
      // Last bodies 20..25: 20 and 21 are founder 1's daughters, 22 a fragment of 20; 23..25 have no parent link.
      writeRun(dir, arm, s, [{ step: 0, bodies: first }, { step: 10000, bodies: mid }, { step: 20000, bodies: last }], [
        { step: 12000, divisions: [{ step: 12000, parent: 1, daughters: [20, 21], parentCensus: { genes: founder } }], fragments: [{ step: 12000, parent: 20, lineage: 22, share: 0.1 }], merges: [], deaths: [{ step: 15000, lineage: 2 }], founders: [] },
      ]);
    }
  }

  it("evaluates persistence, bytes and form", () => {
    const o = evaluateS5(reader(dir), [1, 2, 3, 4], 20000);
    expect(o.missing).toEqual([]);
    expect(o.incomplete).toEqual([]);
    expect(o.bars.persistence.live.perSeed).toEqual([true, true, true, false]);
    expect(o.bars.persistence.neutral.perSeed).toEqual([true, true, true, true]);
    expect(o.bars.persistence.verdict).toBe("PASS");
    expect(o.byteRows.filter((r) => r.counts && r.verdict === "PASS").map((r) => r.byte)).toEqual([1, 2]);
    expect(o.byteRows[0].counts).toBe(false);
    expect(o.bars.selectionOnBytes).toMatchObject({ verdict: "PASS", bytes: [1, 2] });
    expect(o.byteRows[1].table[0].live).toBeCloseTo(10, 9);
    const form = Object.fromEntries(o.formRows.map((r) => [r.measure, r.verdict]));
    expect(form).toEqual({ Eraw: "PASS", hairs: "FAIL", D: "FAIL" }); // seed 4 live is all empty rings: null
    expect(o.bars.selectionOnForm).toMatchObject({ verdict: "PASS", measures: ["Eraw"] });
    expect(o.emptyRings.strippedPerSeed).toEqual([false, false, false, true]);
    expect(o.emptyRings.livePooled).toBeCloseTo(0.25, 9);
    expect(o.emptyRings.stripped).toBe(false);
    const p = o.perSeed[1] as { live: { turnover: { divisions: number; deaths: number }[]; divisionDepth: number; linkDepth: number; bytes: { within: number[] } } };
    expect(p.live.turnover).toEqual([{ window: "0-10000", divisions: 0, deaths: 0 }, { window: "10000-20000", divisions: 1, deaths: 1 }]);
    expect([p.live.divisionDepth, p.live.linkDepth]).toEqual([1, 2]);
    expect(p.live.bytes.within[0]).toBeGreaterThan(0); // bigger bodies carry the +0.5 on byte 0
    const q = o.perSeed[1] as { live: { bytes: { founder: number[]; firstWeighted: number[]; endBetween: number[]; endWeighted: number[] }; founders: ReturnType<typeof founderSurvivorship> } };
    expect(q.live.bytes.firstWeighted).toEqual(founder); // equal founders: both means are the founder bytes
    expect(q.live.bytes.endBetween[1]).toBeCloseTo(106, 9);
    expect(q.live.founders).toMatchObject({ founders: 8, withLiving: 1, bodies: 6, unattributedBodies: 3, topByBodies: { founder: 1, share: 0.5 } });
    expect(q.live.founders.topByBeads).toEqual({ founder: 1, share: (40 + 50 + 60) / (40 + 50 + 60 + 70 + 80 + 90) });
  });
  it("a short run makes every S5 bar INCOMPLETE, even ones that would pass", () => {
    const o = evaluateS5(reader(dir), [1, 2, 3, 4], 30000);
    expect(Object.values(o.bars).map((b) => b.verdict)).toEqual(["INCOMPLETE", "INCOMPLETE", "INCOMPLETE", "INCOMPLETE"]);
    expect([o.bars.persistence.live.verdict, o.bars.persistence.neutral.verdict]).toEqual(["INCOMPLETE", "INCOMPLETE"]);
    expect(o.byteRows[1]).toMatchObject({ verdict: "INCOMPLETE", ungated: "PASS" });
    expect(o.incomplete).toHaveLength(8);
    expect(o.incomplete[0]).toBe("live s1: last census at step 20000, expected 30000");
  });
  it("a duplicated seed alone makes its runs incomplete, in the per-seed report too", () => {
    const o = evaluateS5(reader(dir), [1, 2, 3, 3], 20000);
    expect(o.duplicates).toEqual([3]);
    expect(o.incomplete).toEqual(["live s3: seed 3 given more than once", "neutral s3: seed 3 given more than once"]);
    expect((o.perSeed[3] as { live: { complete: boolean } }).live.complete).toBe(false);
    expect((o.perSeed[1] as { live: { complete: boolean } }).live.complete).toBe(true);
    expect(o.bars.selectionOnBytes.verdict).toBe("INCOMPLETE");
  });
  it("persistence is read per arm: extinction on a different seed in each arm still passes", () => {
    const d2 = join(root, "s5-persist");
    const one = (empty: boolean) => [{ step: 0, bodies: [{ id: 1, beads: 40, Eraw: 0.3, genes: founder }] }, { step: 1000, bodies: [{ id: 1, beads: 40, Eraw: 0.3, empty, genes: founder }] }];
    for (let s = 1; s <= 4; s++) { writeRun(d2, "live", s, one(s === 1), []); writeRun(d2, "neutral", s, one(s === 2), []); }
    const o = evaluateS5(reader(d2), [1, 2, 3, 4], 1000);
    expect(o.bars.persistence.live.perSeed).toEqual([false, true, true, true]);
    expect(o.bars.persistence.neutral.perSeed).toEqual([true, false, true, true]);
    expect(o.bars.persistence.verdict).toBe("PASS");
  });
  it("does not crash with an arm missing", () => {
    const d2 = join(root, "s5-live-only");
    writeRun(d2, "live", 1, [{ step: 0, bodies: [{ id: 1, beads: 40, Eraw: 0.3, genes: founder }] }], []);
    const o = evaluateS5(reader(d2), [1, 2, 3, 4], 0);
    expect(o.missing).toContain("neutral s1");
    expect(o.missing).toContain("live s4");
    expect(o.bars.selectionOnBytes.verdict).toBe("not evaluable"); // no seed has both arms
    expect(o.bars.persistence.verdict).toBe("not evaluable");
    expect(o.bars.selectionOnForm.verdict).toBe("not evaluable");
  });
});

describe("paired founders", () => {
  const g = (b0: number, b2 = 0) => [b0, 7, b2, 0, 0, 0, 0, 0];
  it("per seed and pooled by within-seed ranks; a byte with no variance reads null with no p", () => {
    // Seed 1: byte 0 orders a - b exactly; seed 2: exactly reversed. Byte 1 is the same in every founder.
    const seeds = [
      { seed: 1, genes: [g(10), g(20), g(30), g(40)], a: [5, 6, 7, 9], b: [1, 1, 1, 1] },
      { seed: 2, genes: [g(100), g(200), g(300), g(400)], a: [4, 3, 2, 1], b: [0, 0, 0, 0] },
    ];
    const r = pairedFounders(seeds, 8, 200);
    expect(r.perSeed[0].diff[0]).toBeCloseTo(1, 12);
    expect(r.perSeed[1].diff[0]).toBeCloseTo(-1, 12);
    expect(r.perSeed[0].b[0]).toBeNull(); // the b counts have no variance
    expect(r.perSeed[0].diff[1]).toBeNull();
    // Pooled: within-seed ranks concatenated, then Spearman (which ranks again): +1 and -1 cancel.
    expect(r.pooled.diff[0]).toBeCloseTo(spearman([1, 2, 3, 4, 1, 2, 3, 4], [1, 2, 3, 4, 4, 3, 2, 1])!, 12);
    expect(r.pooled.diff[0]).toBeCloseTo(0, 12);
    expect(r.pooled.diff[1]).toBeNull();
    expect(r.p!.diff[1]).toBeNull();
    expect(r.p!.diff[0]).toBe(1); // every shuffle reaches |0|
    expect(pairedFounders(seeds, 8, 0).p).toBeNull();
  });
  it("pooling re-ranks within-seed ranks, not the raw bytes (the posthoc script's rule)", () => {
    // Raw bytes differ in scale between seeds; pooled on raw values seed 2 would dominate.
    const seeds = [
      { seed: 1, genes: [g(1), g(2), g(3)], a: [3, 2, 1], b: [0, 0, 0] },
      { seed: 2, genes: [g(100), g(200), g(300)], a: [10, 20, 30], b: [0, 0, 0] },
    ];
    const r = pairedFounders(seeds, 8, 0);
    expect(r.pooled.a[0]).toBeCloseTo(0, 12);
    expect(spearman([1, 2, 3, 100, 200, 300], [3, 2, 1, 10, 20, 30])).toBeGreaterThan(0.5);
  });
  it("the permutation p is deterministic and small for a strong pooled correlation", () => {
    const seeds = [1, 2, 3].map((s) => ({ seed: s, genes: Array.from({ length: 12 }, (_, i) => g(i * s, (i * 7) % 12)), a: Array.from({ length: 12 }, (_, i) => i), b: new Array(12).fill(0) }));
    const r1 = pairedFounders(seeds, 8, 500), r2 = pairedFounders(seeds, 8, 500);
    expect(r1.p).toEqual(r2.p);
    expect(r1.pooled.diff[0]).toBeCloseTo(1, 12);
    expect(r1.p!.diff[0]).toBeCloseTo(1 / 501, 12); // no shuffle reaches 1
    expect(r1.p!.diff[2]!).toBeGreaterThan(0.01); // byte 2 is a scramble of the order
  });
});

describe("mixing measures", () => {
  const b = (id: number, cx: number | null, cy: number | null, empty = false): BodyRow => ({ id, beads: 10, A: 0, B: 0, D: null, Eraw: null, hairs: 0, empty, genes: [], cx, cy });
  const start = new Map([[1, { cx: 0, cy: 0 }], [2, { cx: 100, cy: 0 }]]);
  it("mixing, spread and reach on a tiny dish", () => {
    // Founder 1: bodies 11 at (0,0) and 12 at (3,4); founder 2: 21 at (100,0) and 22 at (100,80) (an empty ring).
    // Body 9 is an orphan, body 13 has no centroid: both left out.
    const founderOf = (id: number) => id === 9 ? null : id < 20 ? 1 : 2;
    const m = mixingMeasures(500, [b(11, 0, 0), b(12, 3, 4), b(21, 100, 0), b(22, 100, 80, true), b(9, 1, 1), b(13, null, null)], founderOf, start);
    // Non-empty: 11, 12, 21; each has min(4, 2) = 2 neighbours. 11: {12 same, 21 other} = 1/2; 12: 1/2; 21: both other = 1.
    expect(m.mixing).toBeCloseTo((0.5 + 0.5 + 1) / 3, 12);
    // Spread: founder 1 rms sqrt((0 + 25) / 2); founder 2 rms sqrt((0 + 6400) / 2); median of the two.
    expect(m.spread).toBeCloseTo((Math.sqrt(12.5) + Math.sqrt(3200)) / 2, 12);
    expect([m.reach, m.lines, m.bodies, m.unattributed]).toEqual([1, 2, 4, 2]); // 22 is 80 from its start
  });
  it("k nearest with ties by id, and null under two non-empty bodies", () => {
    const founderOf = (id: number) => id < 20 ? 1 : 2;
    // Body 11 at the origin; 12 and 21 both at distance 5; k = 1: the tie goes to the lower id (12, same line).
    const m = mixingMeasures(0, [b(11, 0, 0), b(21, 0, 5), b(12, 5, 0)], founderOf, start, 1);
    // 11 -> 12 (same), 21 -> 11 (dist 5) vs 12 (dist sqrt 50): 11 (other), 12 -> 11 (same).
    expect(m.mixing).toBeCloseTo(1 / 3, 12);
    const lone = mixingMeasures(0, [b(11, 0, 0), b(12, 1, 1, true)], founderOf, start);
    expect(lone.mixing).toBeNull();
    expect(lone.spread).toBeCloseTo(Math.sqrt(1), 12);
    expect(mixingMeasures(0, [], founderOf, start)).toMatchObject({ mixing: null, spread: null, reach: 0, lines: 0 });
  });
  it("rootOf follows parent links and stops on a cycle; pickRows takes first, middle, last", () => {
    const r = rootOf(new Map([[5, 3], [3, 1], [7, 8], [8, 7]]));
    expect([r(5), r(3), r(1), r(9)]).toEqual([1, 1, 1, 9]);
    expect([7, 8]).toContain(r(7));
    expect(pickRows([0, 1, 2, 3, 4])).toEqual({ first: 0, middle: 2, end: 4 });
    expect(pickRows([0, 1, 2, 3])).toEqual({ first: 0, middle: 1, end: 3 });
    expect(pickRows([])).toBeNull();
  });
});

describe("S6/S7: control arm, paired founders and mixing end to end", () => {
  const dir = join(root, "s6");
  const genes = (k: number) => [176, 96, 10 * k, 32, 32, 128, 128, 128];
  // Four founders on a square; in "live" founder 1's daughter 10 travels to founder 4's corner, in "still" nobody moves.
  const first = [1, 2, 3, 4].map((id) => ({ id, beads: 40, Eraw: 0.3, genes: genes(id), cx: id % 2 ? 0 : 100, cy: id <= 2 ? 0 : 100 }));
  const end = (moved: boolean) => [
    { id: 10, beads: 40, Eraw: 0.3, genes: genes(1), cx: moved ? 100 : 0, cy: moved ? 100 : 0 }, { id: 11, beads: 40, Eraw: 0.3, genes: genes(1), cx: 2, cy: 0 },
    ...first.slice(1).map((b) => ({ ...b, cx: b.cx + 1 })),
  ];
  const events = [{ step: 500, divisions: [{ step: 500, parent: 1, daughters: [10, 11], parentCensus: { genes: genes(1) } }], fragments: [], merges: [], deaths: [] }];
  for (let s = 1; s <= 4; s++) {
    writeRun(dir, "live", s, [{ step: 0, bodies: first }, { step: 1000, bodies: end(false) }, { step: 2000, bodies: end(true) }], events);
    writeRun(dir, "neutral", s, [{ step: 0, bodies: first }, { step: 1000, bodies: first }, { step: 2000, bodies: first }], []);
    writeRun(dir, "still", s, [{ step: 0, bodies: first }, { step: 1000, bodies: end(false) }, { step: 2000, bodies: end(false) }], events);
  }
  it("bars read live and neutral; the control arm is scanned, reported and compared", () => {
    const o = evaluateS5(reader(dir), [1, 2, 3, 4], 2000, { stage: "s6", control: "still", nPerm: 50 });
    expect([o.stage, o.control, o.incomplete, o.missing]).toEqual(["s6", "still", [], []]);
    expect((o.perSeed[1] as Record<string, unknown>).still).toBeTruthy();
    expect(o.pairedFounders.map((p) => `${p.a}-${p.b}`)).toEqual(["live-neutral", "live-still"]);
    // Live: founder 1 leaves 2 bodies, the others 1; neutral 1 each. Byte 2 rises with the founder: rho of byte 2 vs
    // the difference [1, 0, 0, 0] is negative, and bytes 0 and 1 (equal growth) read null.
    const pf = o.pairedFounders[0];
    expect(pf.complete).toBe(true);
    expect(pf.bodies.perSeed[0].diff[2]).toBeCloseTo(spearman([10, 20, 30, 40], [1, 0, 0, 0])!, 12);
    expect(pf.bodies.pooled.diff[0]).toBeNull();
    const m = o.mixing;
    expect(m.complete).toBe(true);
    const live = m.perSeed[1].live!, still = m.perSeed[1].still!;
    expect([live.first.step, live.middle.step, live.end.step]).toEqual([0, 1000, 2000]);
    expect(live.first.mixing).toBe(1); // every founder its own line
    expect(live.end.reach).toBe(1); // body 10 is ~141 from founder 1's start
    expect(still.end.reach).toBe(0);
    expect(m.compare![0].end).toMatchObject({ reach: 1 });
    expect(m.compare![0].end!.spread).toBeCloseTo(0, 12); // median over 4 lines; three sit 1 from their start in both arms
    expect(live.end.spread).toBeCloseTo(1, 12);
  });
  it("a missing control run is named and makes the reported blocks incomplete, not the bars", () => {
    const d2 = join(root, "s7-nocontrol");
    for (let s = 1; s <= 4; s++) {
      writeRun(d2, "live", s, [{ step: 0, bodies: first }, { step: 1000, bodies: first }], []);
      writeRun(d2, "neutral", s, [{ step: 0, bodies: first }, { step: 1000, bodies: first }], []);
    }
    const o = evaluateS5(reader(d2), [1, 2, 3, 4], 1000, { stage: "s7", control: "noshade", nPerm: 10 });
    expect(o.missing).toContain("noshade s1");
    expect(o.bars.persistence.verdict).toBe("PASS");
    expect(o.mixing.complete).toBe(false);
    expect(o.pairedFounders[1]).toMatchObject({ complete: false, skipped: ["s1: noshade missing", "s2: noshade missing", "s3: noshade missing", "s4: noshade missing"] });
    expect(o.pairedFounders[0].complete).toBe(true);
  });
});
