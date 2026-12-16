import { expect, it } from "vitest";
import { advance, lineage } from "../src/dividend/census.ts";
import { world } from "../src/dividend/world.ts";
import { id } from "../src/imprint/study.ts";

it("recovers the payment-time graph from the tick that destroyed it", () => {
  for (const [route, seed, tick] of [
    ["contact", 1, 564], // four unrelated births this tick
    ["contact", 12, 514], // simultaneous wear and incomplete discharge
    ["gap", 1, 551], // disconnected across the gap
    ["gap", 4, 564], // still connected by another route
  ] as const) {
    for (const mode of ["hold", "burn", "give"] as const) {
      const g = world({ seed, route, mode }).run(tick - 1);
      const before = new Map(g.tank.w.bonds);
      expect(g.tide.acts).toHaveLength(0);
      const moment = advance(g)!;
      const { donor, recipient } = g.tide.acts[0];
      const a = before.get(donor.edge)!,
        b = before.get(recipient.edge)!;
      expect([a.born, b.born]).toEqual([donor.born, recipient.born]);

      // Follow physical grain IDs independently of the edge-neighbour graph.
      const reachable = new Set([a.u]);
      for (const grain of reachable)
        for (const { u, v } of before.values()) {
          if (u === grain) reachable.add(v);
          if (v === grain) reachable.add(u);
        }
      expect(moment.together).toBe(+reachable.has(b.u));
      expect(moment.together).toBe(+(route === "contact" || seed === 4));
      if (mode !== "give") continue;
      expect(moment.recipientFlash).toBe(1);
      expect(moment.donorFlash).toBe(moment.together);
      if (seed !== 12) continue;

      // An incomplete event has no common source ID, but its individual
      // packets can still win. Distinguish their two actual emitting sides.
      expect(g.tide.lastChange!.broken).toHaveLength(1);
      g.run(559);
      const lines = lineage(g);
      for (const [role, party] of [
        ["donor", donor],
        ["recipient", recipient],
      ] as const) {
        const birth = g.tide.transfers.find(
          (x) => x.launch === tick && x.parent === party.edge,
        )!;
        expect(birth.source).toBe(0);
        expect(lines.get(id(birth.edge, birth.tick))).toMatchObject({
          role,
          depth: 1,
          parent: id(party.edge, party.born),
        });
      }
    }
  }
});
