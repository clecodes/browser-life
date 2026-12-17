import { requestDevice } from "@bl/sim-gpu";
import { M3_FOUNDER_SET } from "@bl/schema";
import { assay } from "./assay.ts";
import { keys, pairs, quartets, routes, seeds } from "./protocol.ts";
const [dir] = Deno.args;
const device = await requestDevice(navigator.gpu);
let fault: string | undefined;
device.addEventListener(
  "uncapturederror",
  (e) => fault = (e as GPUUncapturedErrorEvent).error.message,
);
device.lost.then((info) => {
  if (info.reason !== "destroyed") fault = info.message;
});
const hashes: Record<string, string> = {};
for (
  const file of [
    "docs/autophage-2026-12-15/PLAN.md",
    "experiments/recovery-accessibility/observer.ts",
    ...["batch", "assay", "protocol", "screen", "check", "calibrate"].map((n) =>
      "experiments/plateau-access/" + n + ".ts"
    ),
  ]
) {
  hashes[file] = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await Deno.readFile(file)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
const manifest = {
  commit: "3b3dd398702e8018307dce53b1bcf46aa917ca32",
  M3_FOUNDER_SET,
  hashes,
  deno: Deno.version,
  adapter: device.adapterInfo.description,
  keys,
  pairs,
  quartets,
  routes,
  seeds,
  method:
    "GPU lanes, CPU lesions, exact physical and ledger comparison before first step and every tick. Seeds 74101 and 74116 replayed in full.",
};
const save = (name: string, v: unknown) =>
  Deno.writeTextFile(dir + "/" + name + ".json", JSON.stringify(v), {
    createNew: true,
  });
await save("manifest", manifest);
for (const seed of [...seeds, seeds[0], seeds[15]]) {
  const replay = seed === seeds[0] || seed === seeds[15];
  const now = performance.now();
  const run = await assay(device, seed);
  if (fault) throw Error(fault);
  const name = String(seed);
  if (
    replay &&
    await Deno.stat(dir + "/" + name + ".json").then(() => true, () => false)
  ) {
    if (
      JSON.stringify(run) !==
        await Deno.readTextFile(dir + "/" + name + ".json")
    ) throw Error("replay mismatch");
    await save("replay-" + name, run);
    console.log("Replay matched", seed);
  } else await save(name, run);
  console.log(
    "Finished",
    seed,
    Math.round((performance.now() - now) / 1000),
    "s",
  );
}
device.destroy();
