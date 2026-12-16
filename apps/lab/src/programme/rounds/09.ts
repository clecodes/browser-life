import { mobile, type Copy, type Frame } from "./06.ts";
import { schedule } from "./07.ts";
import { key } from "../../wake/water.ts";
import type { Spec } from "../measure.ts";
export function kind(word: string) {
  return +(word[0] === word[2]);
}
type Entry = {
  id: number[];
  at: number;
  k: number;
  children: number;
  born: number[];
};
export function cohort() {
  const parents = new Map<string, Entry>(),
    active: Entry[] = [];
  const ticks = [0, 0],
    n = [0, 0],
    kids = [0, 0],
    wins = [0, 0];
  let time = 0;
  function track(e: Copy) {
    const last = e.sequences.at(-1)!,
      k = kind(last);
    if (e.depth >= 2) {
      if (kind(e.sequences.at(-2)!) !== k) throw Error("Class changed");
      const p = parents.get(e.ids.slice(-6, -3).join() + "@" + e.previous);
      if (p && e.released <= p.at + 1536) {
        if (e.formed <= p.at || p.k !== k) throw Error("Invalid inheritance");
        if (!p.children++) wins[k]++;
        kids[k]++;
      }
    }
    if (e.released < 3841 || e.released > 13824) return;
    const id = e.ids.slice(-3),
      label = id.join() + "@" + e.released;
    if (parents.has(label)) throw Error("Duplicate release");
    const entry = { id, at: e.released, k, children: 0, born: [] };
    parents.set(label, entry);
    active.push(entry);
    n[k]++;
  }
  function inspect(f: Frame) {
    time = f.t;
    let i = 0;
    for (const p of active) {
      const [a, b, c] = p.id;
      if (time === p.at) p.born = [f.birth[a], f.birth[b]];
      if (
        time >= p.at + 1536 ||
        f.east[a] !== b ||
        f.east[b] !== c ||
        f.birth[a] !== p.born[0] ||
        f.birth[b] !== p.born[1]
      )
        continue;
      ticks[p.k]++;
      active[i++] = p;
    }
    active.length = i;
  }
  function metrics() {
    const support = +(n[0] > 0 && n[1] > 0);
    const alternating = kids[1] / (n[1] || 1),
      repeat = kids[0] / (n[0] || 1);
    return {
      support,
      alternating,
      repeat,
      gap: support * (alternating - repeat),
      adjusted:
        support *
        1000 *
        (kids[1] / (ticks[1] || 1) - kids[0] / (ticks[0] || 1)),
      altParents: n[1],
      repeatParents: n[0],
      altKids: kids[1],
      repeatKids: kids[0],
      altWins: wins[1],
      repeatWins: wins[0],
      altTicks: ticks[1],
      repeatTicks: ticks[0],
    };
  }
  return {
    track,
    inspect,
    metrics,
    caption: () =>
      time < 3841
        ? "Class census begins at tick 3,841."
        : "Children / released parents · alternating " +
          kids[1] +
          " / " +
          n[1] +
          " · repeat " +
          kids[0] +
          " / " +
          n[0],
  };
}
export const spec: Spec = {
  name: "Weave",
  question:
    "Whose pattern travels further when the water favours a different kind of bond?",
  arms: ["unlike", "like", "flat", "affinity", "random"],
  contrasts: [
    ["unlike", "like"],
    ["unlike", "flat"],
    ["unlike", "affinity"],
    ["unlike", "random"],
    ["like", "flat"],
    ["like", "affinity"],
    ["like", "random"],
  ],
  first: 29001,
  n: 36,
  create(seed, arm) {
    const c = cohort(),
      end = 15360,
      r = schedule(seed, "periodic", end),
      rates = new Uint8Array(385);
    const sim = mobile(seed, {
      end,
      rung: (_, t) => r[t],
      inspect: c.inspect,
      onCopy: c.track,
      loss(t, east, _, types) {
        for (let i = 1; i < east.length; i++)
          if (east[i]) {
            const v = east[i],
              same = types[i] === types[v],
              slow =
                arm === "unlike"
                  ? !same
                  : arm === "like"
                    ? same
                    : !!(
                        key(
                          seed,
                          arm === "random" ? t : 0,
                          890000 + Math.min(i, v) * 400 + Math.max(i, v),
                        ) & 1
                      );
            rates[i] = arm === "flat" ? 2 : slow ? 1 : 8;
          }
        return rates;
      },
    });
    return {
      ...sim,
      caption: c.caption,
      extras: () => ({ ...sim.extras!(), ...c.metrics() }),
    };
  },
};
