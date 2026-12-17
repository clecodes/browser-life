// Static neighborhood diagnostic. No changes to a simulated world or a founder.
import {
  encodeGenome,
  founderGenome,
  lowbias32,
  M3_FOUNDERS,
  NN_BYTES,
  NN_H,
  NN_O,
  w2,
} from "@bl/schema";
import { controllerForward } from "@bl/sim-ref";
import { PROBE_AXES, probeGenome } from "@bl/lineage";

// Two deterministic panels of 64 distinct inputs sampled without replacement.
const inputs: Int32Array[] = [];
const seen = new Set<string>();
for (let i = 0; inputs.length < 128; i++) {
  const x = Int32Array.from(
    PROBE_AXES,
    (axis, k) => axis[lowbias32(1532000 + 10 * i + k) % axis.length],
  );
  if (!seen.has(x.join())) inputs.push(x);
  seen.add(x.join());
}
const h = new Int32Array(NN_H), o = new Int32Array(NN_O);
function response(w: Int8Array) {
  const bytes = new Uint8Array(128 * 6);
  let i = 0;
  for (const x of inputs) {
    controllerForward(w, x, h, o);
    for (let k = 0; k < 6; k++) bytes[i++] = Math.max(0, o[k]);
  }
  return String.fromCharCode(...bytes);
}

const routes = [
  "cluster,arm,first_slot,first_delta,second_slot,second_delta,channel,grid_inputs_changed,peak_delta",
];
console.log(
  "cluster,arm,proposals,clipped,parent_equal,new_both,distinct_new,silent_path,full_grid_silent_path,synergy,mean_abs_change",
);
for (const f of M3_FOUNDERS) {
  const w = founderGenome(f).weights;
  const parent = response(w);
  const singles = new Map<number, string>();
  const panels = [new Set<string>(), new Set<string>()];
  const key = (slot: number, delta: number) => slot * 49 + delta + 24;
  function register(s: string) {
    panels[0].add(s.slice(0, 384));
    panels[1].add(s.slice(384));
  }
  register(parent);
  for (let slot = 0; slot < NN_BYTES; slot++) {
    const old = w[slot];
    for (let d = -24; d <= 24; d++) {
      if (d === 0) continue;
      w[slot] = Math.min(127, Math.max(-127, old + d));
      const s = response(w);
      register(s);
      if (Math.abs(d) === 12) singles.set(key(slot, d), s);
    }
    w[slot] = old;
  }
  // Recheck seemingly silent intermediates over the entire lineage probe.
  const genome = founderGenome(f);
  const base = probeGenome(encodeGenome(genome, 0, 1)).outs;
  const quiet = new Map<number, boolean>();
  function fullSilent(slot: number, delta: number) {
    const id = key(slot, delta);
    if (!quiet.has(id)) {
      const tmp = genome.weights.slice();
      tmp[slot] += delta;
      const actual =
        probeGenome(encodeGenome({ ...genome, weights: tmp }, 0, 1)).outs;
      quiet.set(id, actual.every((v, i) => v === base[i]));
    }
    return quiet.get(id)!;
  }
  // Same output, opposite signs. Aligned is a follow-up same-sign control.
  // Rotate the second output for the matched cross-channel comparison.
  for (const arm of ["same", "rotated", "aligned"]) {
    let n = 0,
      clipped = 0,
      equal = 0,
      novel = 0,
      silent = 0,
      full = 0,
      synergy = 0,
      distance = 0;
    const unique = new Set<string>();
    for (let k = 0; k < 6; k++) {
      for (let j = 0; j < 8; j++) {
        for (let l = j + 1; l < 8; l++) {
          for (const d of [-12, 12]) {
            const a = w2(j, k), b = w2(l, arm === "rotated" ? (k + 1) % 6 : k);
            const x = w[a], y = w[b], db = arm === "aligned" ? d : -d;
            n++;
            if (Math.abs(x + d) > 127 || Math.abs(y + db) > 127) {
              clipped++;
              continue;
            }
            w[a] += d;
            w[b] += db;
            const s = response(w);
            w[a] = x;
            w[b] = y;
            for (let q = 0; q < s.length; q++) {
              distance += Math.abs(s.charCodeAt(q) - parent.charCodeAt(q));
            }
            if (s === parent) equal++;
            if (
              panels[0].has(s.slice(0, 384)) || panels[1].has(s.slice(384))
            ) {
              continue;
            }
            novel++;
            unique.add(s);
            const first = singles.get(key(a, d)) === parent,
              second = singles.get(key(b, db)) === parent;
            if (first || second) silent++;
            if ((first && fullSilent(a, d)) || (second && fullSilent(b, db))) {
              full++;
              const double = genome.weights.slice();
              double[a] += d;
              double[b] += db;
              const after =
                probeGenome(encodeGenome({ ...genome, weights: double }, 0, 1))
                  .outs;
              let changed = 0, peak = 0;
              for (let i = 0; i < after.length; i += NN_O) {
                let max = 0;
                for (let j = 0; j < NN_O; j++) {
                  max = Math.max(max, Math.abs(after[i + j] - base[i + j]));
                }
                if (max) changed++;
                peak = Math.max(peak, max);
              }
              const edits = first && fullSilent(a, d)
                ? [a, d, b, db]
                : [b, db, a, d];
              routes.push(
                [f.cluster, arm, ...edits, k, changed, peak].join(","),
              );
            }
            if (first && second) synergy++;
          }
        }
      }
    }
    if (response(w) !== parent) throw Error("Founder changed");
    console.log(
      [
        f.cluster,
        arm,
        n,
        clipped,
        equal,
        novel,
        unique.size,
        silent,
        full,
        synergy,
        (distance / ((n - clipped) * parent.length)).toFixed(8),
      ].join(","),
    );
  }
}

if (Deno.args[0]) {
  await Deno.writeTextFile(Deno.args[0], routes.join("\n") + "\n");
}
