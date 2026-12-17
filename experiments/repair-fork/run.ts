import { requestDevice } from "@bl/sim-gpu";
import { canonicalObserverJSON, M3_FOUNDER_SET } from "@bl/schema";
import { assay } from "./assay.ts";
import { retrospective, seeds } from "./fork.ts";
import { keys, pairs, quartets, routes } from "../plateau-access/protocol.ts";
const [dir, prior] = Deno.args;
const d = await requestDevice(navigator.gpu);
let fault: string | undefined;
d.addEventListener(
  "uncapturederror",
  (e) => fault = (e as GPUUncapturedErrorEvent).error.message,
);
d.lost.then((info) => {
  if (info.reason !== "destroyed") fault = info.message;
});
const hashes: Record<string, string> = {};
for (
  const name of [
    "docs/autophage-2026-12-15/repair-fork/PROTOCOL.md",
    "experiments/recovery-accessibility/observer.ts",
    "experiments/plateau-access/batch.ts",
    "experiments/plateau-access/protocol.ts",
    ...["run", "fork", "assay"].map((x) =>
      "experiments/repair-fork/" + x + ".ts"
    ),
  ]
) {
  hashes[name] = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await Deno.readFile(name)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
const write = (id: string, obj: unknown) =>
  Deno.writeTextFile(dir + "/" + id + ".json", JSON.stringify(obj), {
    createNew: true,
  });
await write("manifest", {
  hashes,
  commit: "3b3dd398702e8018307dce53b1bcf46aa917ca32",
  M3_FOUNDER_SET,
  adapter: d.adapterInfo.description,
  deno: Deno.version,
  retrospective,
  seeds,
  keys,
  quartets,
  routes,
  pairs,
  replays: [74301, 74332],
});
async function run(seed: number, replay = false) {
  const now = performance.now();
  const result = await assay(d, seed, async (cluster, data) => {
    const name = dir + "/" + seed + "-" + cluster + ".blck";
    if (replay) {
      const old = await Deno.readFile(name);
      if (data.length !== old.length || data.some((v, i) => v !== old[i])) {
        throw Error("source replay mismatch");
      }
    } else await Deno.writeFile(name, data, { createNew: true });
  });
  if (fault) throw Error(fault);
  if (retrospective.includes(seed)) {
    const old = JSON.parse(
      await Deno.readTextFile(prior + "/" + seed + ".json"),
    );
    for (const i of [0, 8]) {
      if (
        canonicalObserverJSON(result.cases[i]) !==
          canonicalObserverJSON(old.cases[i])
      ) throw Error("parent mismatch " + seed + " " + i);
    }
  }
  if (
    replay &&
    JSON.stringify(result) !==
      await Deno.readTextFile(dir + "/" + seed + ".json")
  ) throw Error("replay mismatch");
  await write((replay ? "replay-" : "") + seed, result);
  console.log(
    replay
      ? "Replay matched"
      : retrospective.includes(seed)
      ? "Parents matched"
      : "Completed",
    seed,
    Math.round((performance.now() - now) / 100) / 10,
    "s",
  );
}
try {
  for (const s of [...retrospective, ...seeds]) await run(s);
  for (const s of [74301, 74332]) await run(s, true);
} finally {
  d.destroy();
}
