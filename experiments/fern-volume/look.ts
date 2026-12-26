// Fern in a volume, headless: grow one spore, write pictures, print one line per look.
// deno run -A --no-lock experiments/fern-volume/look.ts --out runs/fern-volume/a --at 1000,3000 --reach 5 --hold 2 --food 16 [--every 20 --at 2000 --spin 0.03 --film 1 for numbered frames that turn] [--mu --sigma --diffA --size --depth --seed --radius]
import { CH } from "@bl/schema";
import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { FERN_VOLUME_DEFAULTS, createFernVolume, fernVolumeWorld, requestFernVolumeDevice } from "../../apps/lab/src/fern-volume/model.ts";
import { drawVolume, stand, writePng } from "./draw.ts";

const o = parseArgs(Deno.args) as Record<string, unknown>;
const s: Record<string, number> = { ...FERN_VOLUME_DEFAULTS } as never;
for (const k of [...Object.keys(s), "mutRate", "stride", "tall", "footFood", "sheet"]) if (o[k] !== undefined) s[k] = Number(o[k]);
const set = s as unknown as typeof FERN_VOLUME_DEFAULTS;
const at = o.every ? Array.from({ length: Math.floor(Number(o.at) / Number(o.every)) }, (_, k) => (k + 1) * Number(o.every)) : String(o.at ?? "1000,3000").split(",").map(Number).sort((a, b) => a - b), out = String(o.out ?? "runs/fern-volume/look");
const device = await requestFernVolumeDevice(navigator.gpu);
const state = fernVolumeWorld(set), H = set.tall ?? set.size, n = set.size * H * set.depth;
const total = (c: Uint32Array) => { let t = 0; for (let i = 0; i < 4 * n; i++) t += c[i]!; return t; };
const matter = total(state.cells);
const sim = await createFernVolume(device, state, set);
const t0 = performance.now();
let bad = false;
for (const end of at) {
  while (sim.step < end) { sim.run(Math.min(8, end - sim.step)); await device.queue.onSubmittedWorkDone(); }
  const c = await sim.readCells(), m = new Float32Array(n);
  let bound = 0, thick = 0, top = 0, body = 0, high = H;
  for (let i = 0; i < n; i++) { m[i] = c[CH.B * n + i]! + c[CH.P * n + i]!; bound += m[i]!; if (m[i]! > 64) { thick++; high = Math.min(high, Math.floor(i / set.size) % H); } if (m[i]! > 8) body++; top = Math.max(top, m[i]!); }
  const yaw = Number(o.yaw ?? 0.6) + Number(o.spin ?? 0) * at.indexOf(end), level = Number(o.level ?? 64);
  const pic = set.tall ? drawVolume(stand(m, set.size, H, set.depth), set.size, set.depth, H, yaw, 0.25, level, 480, true) : drawVolume(m, set.size, H, set.depth, yaw, 0.6, level);
  await writePng(`${out}-${String(end).padStart(o.film ? 5 : 1, "0")}.png`, pic);
  if (o.save) Deno.writeFileSync(`${out}-${end}.f32`, new Uint8Array(m.buffer));
  if (total(c) !== matter) bad = true;
  if (!o.film || end === at.at(-1)) console.log(`${out} step ${end}: bound ${(bound / matter * 100).toFixed(0)}% of matter, thick ${(thick / n * 100).toFixed(1)}% of cells, over 8 ${(body / n * 100).toFixed(1)}%, densest ${top}, highest at y ${high} of ${H}, matter ${total(c) - matter === 0 ? "exact" : `OFF BY ${total(c) - matter}`}, ${((performance.now() - t0) / end).toFixed(1)} ms a step`);
}
// An inexact world fails loudly, whatever its pictures look like.
Deno.exit(bad ? 1 : 0);
