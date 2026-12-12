// Assay-only interception immediately after signal evaluation and before mechanics.
// The network still updates its two inherited signals in both arms.
import { SoftRoamWorld } from "../../apps/lab/src/softroam/kernel.ts";

type RecordRow = { count: number; go: number; flex: number };
type PulseStage = {
  pulseStage(): void;
  live: Int32Array;
  liveN: number;
  pulseW: Int8Array;
  cid: Uint32Array;
  pulseGo: Int8Array;
  pulseFlex: Int8Array;
};
const [, effect, , mode, file] = Deno.args;
if (effect !== "1" || !["dynamic", "clamp"].includes(mode) || !file) {
  throw Error("seed 1 swap dynamic|clamp calibration.json");
}
const target: Record<string, RecordRow> = mode === "clamp"
  ? JSON.parse(await Deno.readTextFile(file))
  : {};
const observed: Record<string, RecordRow> = {};
const rows = new Map<number, { sum: RecordRow; go: number; flex: number }>();
const stage = SoftRoamWorld.prototype as unknown as PulseStage;
const evaluate = stage.pulseStage;
stage.pulseStage = function (this: PulseStage) {
  evaluate.call(this);
  for (let j = 0; j < this.liveN; j++) {
    const c = this.live[j], id = this.cid[c];
    let row = rows.get(id);
    if (!row) {
      const key = this.pulseW.subarray(c * 40, c * 40 + 40).join(",");
      const calibration = target[key];
      if (mode === "clamp" && !calibration) {
        throw Error("missing lineage calibration");
      }
      row = {
        sum: observed[key] ??= { count: 0, go: 0, flex: 0 },
        go: calibration ? Math.round(calibration.go / calibration.count) : 0,
        flex: calibration
          ? Math.round(calibration.flex / calibration.count)
          : 0,
      };
      rows.set(id, row);
    }
    if (mode === "clamp") {
      this.pulseGo[c] = row.go;
      this.pulseFlex[c] = row.flex;
    }
    row.sum.go += this.pulseGo[c];
    row.sum.flex += this.pulseFlex[c];
    row.sum.count++;
  }
};
await import("./selection.ts");
if (Object.keys(observed).length !== 120) {
  throw Error("missing founder outputs");
}
if (mode === "dynamic") {
  await Deno.writeTextFile(file, JSON.stringify(observed));
} else {
  let maxGap = 0;
  for (const [key, r] of Object.entries(observed)) {
    const d = target[key];
    for (const k of ["go", "flex"] as const) {
      maxGap = Math.max(maxGap, Math.abs(r[k] / r.count - d[k] / d.count));
    }
  }
  if (maxGap > 0.50000001) throw Error("clamp failed to match mean output");
  await Deno.writeTextFile(
    file + ".check",
    JSON.stringify({ maxGap, lineages: 120 }),
  );
}
