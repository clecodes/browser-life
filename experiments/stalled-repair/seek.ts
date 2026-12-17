import { requestDevice } from "@bl/sim-gpu";
import { genomeHex } from "@bl/schema";
import {
  baseOf,
  calibration,
  change,
  count,
  loadPanel,
  select,
  singleRound,
  sum,
  type Trial,
  viable,
} from "./search.ts";
const [dir] = Deno.args;
const rows = await calibration(dir);
const rank = select(rows);
const write = (name: string, v: unknown) =>
  Deno.writeTextFile(dir + "/" + name + ".json", JSON.stringify(v), {
    createNew: true,
  });
await write("rank", rank);
console.log("rank", rank.slice(0, 8));
if (rank.length < 4) throw Error("too few eligible histories after extension");
const d = await requestDevice(navigator.gpu);
let error = "";
d.addEventListener(
  "uncapturederror",
  (e) => error = (e as GPUUncapturedErrorEvent).error.message,
);
const records = [];
let stalls = 0;
try {
  for (const entry of rank.slice(0, 8)) {
    if (records.length >= 4 && stalls >= 2) break;
    const { id, seeds } = entry;
    const panel = await loadPanel(dir + "/cal", rows, id, seeds);
    let g = baseOf(id),
      current: Trial = { edit: [], results: panel.map((t) => t.row.score) };
    const moves: number[][] = [];
    for (let round = 1; round <= 4; round++) {
      console.log(
        new Date().toISOString(),
        "start",
        id,
        round,
        seeds,
        sum(current),
        count(current),
      );
      const r = await singleRound(d, panel, id, round, g, current);
      if (error) throw Error(error);
      await write("round-" + id + "-" + round, r);
      const rec = { id, seeds, round, base: genomeHex(g), current, moves };
      if (!r.winner) {
        const controls = await viable(d, g, panel);
        if (error) throw Error(error);
        const status = sum(current) < 750
          ? "ceiling"
          : controls.every((c) => c.viable)
          ? "stalled"
          : "nonviable";
        if (status === "stalled") stalls++;
        records.push({ ...rec, status, controls });
        break;
      }
      const t = r.trials.find((t) => t.edit === r.winner)!;
      g = change(g, t.edit);
      current = t;
      moves.push(t.edit);
      console.log("accepted", id, t.edit, sum(current), count(current));
      if (sum(current) < 750 || round === 4) {
        records.push({
          ...rec,
          base: genomeHex(g),
          current,
          status: sum(current) < 750 ? "ceiling" : "round-limit",
        });
        break;
      }
    }
    const record = records.at(-1)!;
    await write("history-" + id, record);
    console.log("settled", id, record.status);
  }
  await write("histories", records);
} finally {
  d.destroy();
}
