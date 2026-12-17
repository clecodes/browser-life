// Run the independent route assay as each background settles. Freeze all
// chosen controllers together before any held-out world is generated.
import { requestDevice } from "@bl/sim-gpu";
import { type History, testRoutes } from "./routes.ts";
import { calibration, sum } from "./search.ts";
const [dir] = Deno.args;
const rows = await calibration(dir);
const d = await requestDevice(navigator.gpu);
let error = "";
d.addEventListener(
  "uncapturederror",
  (e) => error = (e as GPUUncapturedErrorEvent).error.message,
);
const exists = (file: string) => Deno.stat(file).then(() => true, () => false);
const queue: { id: number }[] = JSON.parse(
  await Deno.readTextFile(dir + "/rank.json"),
);
const candidates = [];
const seen = new Set<number>();
try {
  while (true) {
    const done = await exists(dir + "/histories.json");
    for (const { id } of queue.slice(0, 8)) {
      if (seen.has(id)) continue;
      const name = dir + "/history-" + id + ".json";
      if (!(await exists(name))) continue;
      const h: History = JSON.parse(await Deno.readTextFile(name));
      seen.add(id);
      if (h.status !== "stalled") continue;
      console.log("assay", id);
      const t = await testRoutes(d, dir, h, rows);
      if (error) throw Error(error);
      await Deno.writeTextFile(
        dir + "/routes-" + id + ".json",
        JSON.stringify(t),
        { createNew: true },
      );
      console.log(
        id,
        "silent",
        t.routes.filter((r) => r.silent).length,
        "passes",
        t.routes.filter((r) => r.passes).length,
        "best",
        t.top,
        "path 1",
        t.routes[0],
        "ordinary",
        t.ordinary.edit,
        sum(t.ordinary),
      );
      candidates.push({
        id: t.id,
        base: t.base,
        ordinary: t.ordinary.edit,
        selected: t.selected,
        top: t.top,
      });
    }
    if (done) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  const records: History[] = JSON.parse(
    await Deno.readTextFile(dir + "/histories.json"),
  );
  if (
    records.filter((h) => h.status === "stalled").map((h) => h.id).join() !==
      candidates.map((c) => c.id).join()
  ) throw Error("history mismatch");
  await Deno.writeTextFile(
    dir + "/candidates.json",
    JSON.stringify(candidates),
    { createNew: true },
  );
} finally {
  d.destroy();
}
