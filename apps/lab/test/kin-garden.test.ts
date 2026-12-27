import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { gardenStore } from "../kin-garden/server";
import { advance, decode, encode, founders, restoreWater } from "../src/kin-garden/dawn";
import { branchHistory, familyTree, type History, Recorder } from "../src/kin-garden/history";
import { highlights } from "../src/kin-garden/movie";
import { resumeTank, type State } from "../src/emergence/r10/model";
import { DAY } from "../src/tidepool/water";

it("keeps one shared successor through races, retries and restarts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kin-clock-"));
  try {
    const store = gardenStore(dir);
    const start = store.read(0);
    await Promise.all([store.next(0), store.next(0)]);
    await store.next(0);
    const restarted = gardenStore(dir);
    expect(restarted.current()).toBe(1);
    expect(restarted.read(0)).toBe(start);
    const dawn = decode(restarted.read(1));
    expect(dawn.hash).toBe("91f8f71e");
    expect(dawn.counts.at(-1)).toEqual({ day: 10, hunters: 58, sippers: 133, total: 405 });
    const ids = Object.entries(dawn.fates).flatMap(([id, f]) =>
      f.death ? f.descendants : [Number(id), ...f.descendants]);
    expect(ids.sort()).toEqual(dawn.state.bodies.map(b => b.id).sort());
    expect(resumeTank(dawn.state).matter()).toBe(resumeTank(founders().state).matter());
    const events: History = JSON.parse(gunzipSync(await restarted.history(1, "events")).toString());
    const frames: State[] = JSON.parse(gunzipSync(await restarted.history(1, "frames")).toString());
    expect(frames.map(f => f.t)).toEqual(Array.from({ length: 10 }, (_, i) => i * DAY));
    const last = frames[9];
    restoreWater(last);
    const clip = resumeTank(last);
    for (let i = 0; i < DAY; i++) clip.step();
    expect(clip.hash()).toBe(dawn.hash);
    expect(events.births.length).toBe(160 + dawn.state.births);
    expect(Object.keys(events.deaths)).toHaveLength(dawn.state.deaths);
    const hunt = events.moments.find(e => e.victim)!;
    expect(events.deaths[hunt.victim!]).toEqual({ tick: hunt.tick, cause: "eaten", eater: hunt.focus });
    const record = new Recorder(dawn.state);
    const later = await advance(dawn, undefined, record);
    const tree = familyTree([events, record.history], later.state.bodies);
    expect(tree.descendants.get(57)).toBe(390);
    expect(tree.deaths.get(57)?.cause).toBe("starved");
    expect(tree.children.get(57)?.map(b => b.id)).toEqual([964, 1763]);
    const family = branchHistory(tree, 57, 20);
    expect(family.counts[0]).toBe(0);
    expect(family.counts[10]).toBe(403);
    expect(family.counts[20]).toBe(tree.descendants.get(57));
    expect(family.ended).toBeUndefined();
    expect(tree.survivors.has(family.youngest!.id)).toBe(true);
    const first = branchHistory(tree, 964, 20);
    expect(first.counts[first.peak]).toBe(144);
    expect(first.start + first.peak).toBe(5);
    for (const b of later.state.bodies) {
      const path = tree.path(b.id);
      expect(path[0].id).toBe(b.founder);
      expect(path.length).toBe(b.gen + 1);
      expect(path.at(-1)?.mouth).toBe(b.mouth);
    }
    expect(restarted.current()).toBe(1);
    expect(later.hash).toBe("1c662748");
    expect(later.counts[0]).toEqual(dawn.counts.at(-1));
    expect(encode(dawn)).toBe(restarted.read(1));
    // A pre-archive garden has only dawn JSON. Both readers can race on a
    // cold cache without committing another shared dawn.
    writeFileSync(join(dir, "2.json"), encode(later));
    const legacy = gardenStore(dir);
    const [edges, movie] = await Promise.all([legacy.history(2, "events"), legacy.history(2, "frames")]);
    expect(gunzipSync(edges).toString()).toBe(JSON.stringify(record.history));
    expect(gunzipSync(movie).toString()).toBe(encode(record.frames));
    expect(legacy.current()).toBe(2);
    expect(legacy.read(2)).toBe(encode(later));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 300_000);

it("counts descendants at day boundaries and tracks losses between daily samples", () => {
  const founder = new Recorder(founders().state).history.births[0];
  const births = [
    founder,
    { ...founder, id: 201, parent: founder.id, born: DAY },
    { ...founder, id: 202, parent: 201, born: DAY + 1 },
    { ...founder, id: 203, parent: 202, born: 2 * DAY + 1 },
  ];
  const history: History = { births, moments: [], deaths: {
    [founder.id]: { tick: 2 * DAY, cause: "starved" },
    201: { tick: 2 * DAY, cause: "starved" },
    202: { tick: 2 * DAY + 2, cause: "starved" },
    203: { tick: 2 * DAY + 3, cause: "eaten", eater: 501 },
  } };
  const tree = familyTree([history], []);
  const branch = branchHistory(tree, founder.id, 3);
  expect(branch.counts).toEqual([0, 1, 1, 0]);
  expect(branch.ended?.id).toBe(203);
  expect(branch.youngest).toBeUndefined();
  expect(branchHistory(tree, 202, 3).counts).toEqual([0, 0, 0]);
  history.deaths[founder.id].tick = history.deaths[203].tick;
  expect(branchHistory(tree, founder.id, 3).ended?.id).toBe(203);
  history.deaths[founder.id].tick = 3 * DAY;
  expect(branchHistory(tree, founder.id, 3).ended?.id).toBe(founder.id);
});

it("restores both participants of a swallow that ends a founder line", () => {
  const start = founders().state;
  const [last, eater] = start.bodies;
  const record = new Recorder(start);
  record.bite(eater, last, 30);
  record.death(last, "eaten", 30);
  const loss = highlights(record.history, [start]).find(m => m.text.includes("ended"));
  expect(loss).toMatchObject({ focus: eater.id, victim: last.id, tick: 30 });
});

it("restores water, rejects incorrect hashes and isolates private removals", () => {
  const start = founders();
  const tank = resumeTank(decode(encode(start)).state);
  expect(tank.field.u).toBeInstanceOf(Int32Array);
  const fork = tank.fork();
  const id = fork.bodies[0].id;
  fork.cull(new Set([id]));
  fork.check();
  expect(fork.matter()).toBe(tank.matter());
  expect(fork.bodies.some(b => b.id === id)).toBe(false);
  expect(tank.hash()).toBe(start.hash);
  start.state.sediment++;
  expect(() => decode(encode(start))).toThrow(/match/);
});
