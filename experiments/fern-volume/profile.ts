// Where a step's time goes. deno run -A --no-lock experiments/fern-volume/profile.ts
import { SETUPS } from "../../apps/lab/src/fern-volume/setups.ts";
import { createFernVolume, fernVolumeWorld } from "../../apps/lab/src/fern-volume/model.ts";
const a = (await navigator.gpu.requestAdapter())!, l = a.limits;
const device = await a.requestDevice({ requiredFeatures: ["timestamp-query"], requiredLimits: { maxStorageBufferBindingSize: l.maxStorageBufferBindingSize, maxBufferSize: l.maxBufferSize, maxComputeWorkgroupStorageSize: l.maxComputeWorkgroupStorageSize } });
console.log("buffer limit MB", l.maxBufferSize / 1e6, l.maxStorageBufferBindingSize / 1e6);
const s = SETUPS.coral!.settings, sim = await createFernVolume(device, fernVolumeWorld(s), s);
for (let k = 0; k < 100; k++) { sim.run(4); await device.queue.onSubmittedWorkDone(); }
const N = 60, set = device.createQuerySet({ type: "timestamp", count: N }), q = device.createBuffer({ size: N * 8, usage: 0x200 | 4 }), r = device.createBuffer({ size: N * 8, usage: 9 });
sim.profile = { set, next: 0 }; const e = device.createCommandEncoder(); for (let k = 0; k < 5; k++) sim.encodeStep(e); e.resolveQuerySet(set, 0, N, q, 0); e.copyBufferToBuffer(q, 0, r, 0, N * 8); device.queue.submit([e.finish()]);
await r.mapAsync(1); const t = new BigUint64Array(r.getMappedRange());
["affinity", "flow", "transport", "light", "react", "tick"].forEach((name, p) => { let ms = 0; for (let k = 0; k < 5; k++) ms += Number(t[2 * (6 * k + p) + 1]! - t[2 * (6 * k + p)]!) / 5e6; console.log(name, ms.toFixed(2), "ms"); });
Deno.exit(0);
