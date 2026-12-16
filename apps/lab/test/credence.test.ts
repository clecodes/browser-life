import { describe, it, expect } from "vitest";
import { start, passage } from "../src/credence/population.ts";
import { paired, stories } from "../src/credence/replay.ts";
import { alternative } from "../src/credence/traces.ts";
import { accuracy, response } from "../src/credence/assay.ts";
import banks from "../../../docs/credence-2026-12-13/banks.json";

describe("Credence transfers and evidence", () => {
  it("balances each trait independently and reproduces the next bank from actual migrants", () => {
    const { id, steady } = banks[0],
      initial = start(id);
    for (const codes of [initial.genes, initial.shadows]) {
      expect(codes.map((g) => g & 3).sort()).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
      for (const mask of [4, 8])
        expect(codes.filter((g) => g & mask)).toHaveLength(4);
    }
    const { row, next } = passage(id, 1, "steady", initial);
    const packed = (g: typeof initial) =>
      [...g.genes, ...g.shadows].map((x) => x.toString(16)).join("");
    expect(packed(initial)).toBe(steady[0].rules);
    expect(packed(next)).toBe(steady[1].rules);
    expect(row.rescued).toBe(false);
    for (let i = 0; i < 8; i++) {
      expect(row.pool.active[next.genes[i]]).toBeGreaterThan(0);
      expect(row.pool.silent[next.shadows[i]]).toBeGreaterThan(0);
    }
    const restricted = passage(id, 1, "steady", initial, false, true);
    expect(restricted.row.sourced).toBe(row.sourced);
    expect(restricted.row.pool.active.reduce((a, b) => a + b)).toBe(
      row.sourced,
    );
    expect(restricted.row.rims).toBe(row.rims);
  });
  it("scores the prediction before incorporating that observation, counting all errors", () => {
    expect(accuracy(3, [1])).toBe(7 / 8);
    expect(accuracy(3, [-1])).toBe(1 / 8);
    expect(accuracy(0, [-1])).toBe(0.5);
    // The second local-only prediction succeeds when both errors agree.
    expect(accuracy(0, [1, 1])).toBe((0.5 + 50 / 64) / 2);
    expect(response(3, [1, 1, -1])).toEqual([3, 3, 3, 2]);
    expect(response(3, [-1, -1, -1])).toEqual([3, 2, 1, 0]);
    expect(response(13, [-1, -1, -1])).toEqual([1, -2, -2, -3]);
  });
  it.each([
    ["conflict", 6, 14, 1, -1, 1074, 1112],
    ["forget", 7, 3, 0, -1, 1225, 1230],
    ["inherit", 1, 3, 2, 0, 1225, 1230],
  ] as const)(
    "reconstructs %s with the donor rule at just one contact",
    (story, mutant, parent, w, u, end, otherEnd) => {
      const [observed, undone] = paired(story);
      const { tick, port } = stories[story];
      const a = observed.path!,
        b = undone.path!;
      expect([a.b.gene, a.b.parentGene, b.b.gene]).toEqual([
        mutant,
        parent,
        parent,
      ]);
      expect([a.bid!.weight, b.bid!.weight]).toEqual([w, u]);
      expect([a.child.event.tick, b.child.event.tick]).toEqual([end, otherEnd]);
      expect(alternative(a, parent, tick)).toEqual({
        weight: u,
        choice: b.bid!.choice,
      });
      const sign = (p: typeof a) =>
        p.lessons
          .filter((v) => v.tick < tick)
          .map((v) => [v.tick, v.colour, v.rough]);
      expect(sign(a)).toEqual(sign(b));
      for (const d of [observed, undone]) {
        const { bid } = d.path!;
        const connection = d.run.tank.connections.some(
          (c) => c.edge === port && c.tick === tick,
        );
        expect(connection).toBe(!!bid!.choice);
        expect(
          d.tape.scores[tick].paid - d.tape.scores[tick - 1].paid,
        ).toBeGreaterThanOrEqual(+connection);
      }
      if (story === "conflict")
        expect(undone.tape.atPort(1014).some((v) => v.kind === "join")).toBe(
          true,
        );
      else
        expect(
          undone.tape.atPort(tick + 2).some((v) => v.kind === "shear"),
        ).toBe(true);
    },
  );
});
