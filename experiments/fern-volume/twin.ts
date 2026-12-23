// Fern in a volume: the GPU version against the CPU version, bit for bit. deno run -A --no-lock experiments/fern-volume/twin.ts
import { stateHash } from "@bl/schema";
import { RefSim3 } from "@bl/sim-ref";
import { FERN_VOLUME_DEFAULTS, FernVolumeRef, createFernVolume, fernVolumeWorld, requestFernVolumeDevice } from "../../apps/lab/src/fern-volume/model.ts";

const device = await requestFernVolumeDevice(navigator.gpu);
let bad = 0;
for (const [reach, hold, food, spread, pull] of [[3, 0, 32, 8, 51], [3, 2, 16, 8, 51], [5, 2, 16, 8, 51], [6, 8, 64, 1, 204]]) {
  const s = { ...FERN_VOLUME_DEFAULTS, size: 24, depth: 16, radius: 5, reach, hold, food, spread, pull, ...(reach === 6 ? { mu: 120, sigma: 80, biomass: 256 } : {}), mutRate: 40_000_000 };
  const ref = new FernVolumeRef(fernVolumeWorld(s), s), gpu = await createFernVolume(device, fernVolumeWorld(s), s);
  const plain = new RefSim3(fernVolumeWorld(s));
  let first = 0;
  for (let t = 1; t <= 60 && !first; t++) { ref.step(); gpu.run(1); if (t <= 5) plain.step(); if (stateHash(ref.state) !== stateHash(await gpu.readState())) first = t; if (t === 5) console.log("  differs from the plain 3D jar by step 5:", stateHash(plain.state) !== stateHash(ref.state)); }
  if (first) bad++;
  console.log(`reach ${reach} hold ${hold} food ${food}: ${first ? `DIFFERS at step ${first}` : "same for 60 steps"}`);
  gpu.destroy();
}
Deno.exit(bad ? 1 : 0);
