// The pair arm frees the mouth and the dividing size and holds the rest.
import { describe, expect, it, vi } from "vitest";
import { FOUNDER, type Body, type Genome } from "../src/emergence/r10/model";
import { tankOf as kinTank } from "../src/emergence/r10/arms";
import { ARMS, tankOf } from "../src/emergence/n02/arms";
import { DAY } from "../src/tidepool/water";

vi.setConfig({ testTimeout: 300_000 });
const KEYS = Object.keys(FOUNDER) as (keyof Genome)[];

describe("The pair arm", () => {
  it("starts from the founders of Kin’s narrow tank, in the same places", () => {
    const at = (t: { bodies: unknown }) => (t.bodies as Body[]).map((m) => [m.id, m.x, m.y, m.z, m.oil, ...KEYS.map((k) => m[k])].join(":"));
    expect(at(tankOf(11, "pair"))).toEqual(at(kinTank(11, "narrow")));
    expect(ARMS.pair.fixed).toHaveLength(KEYS.length - 2);
  });

  it("moves the mouth and the dividing size, and nothing else, in every child of forty days", () => {
    const start: Genome = { ...FOUNDER, mouth: 9 };
    const moved = new Set<string>();
    let born = 0;
    const tank = tankOf(1, "pair", {
      birth(_p, child) {
        born++;
        for (const k of KEYS) if (child[k] !== start[k]) moved.add(k);
      },
    });
    for (let i = 0; i < 40 * DAY; i++) tank.step();
    tank.check();
    expect(born).toBeGreaterThan(100);
    expect([...moved].sort()).toEqual(["adult", "mouth"]);
  });
});
