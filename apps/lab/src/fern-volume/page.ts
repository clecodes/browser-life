/** /fern-volume/ (development only: not in the production build): grows a fern in a volume on the GPU and shows it in the lab's volume view. */
import type { GpuSim3 } from "@bl/sim-gpu";
import { VolumeView } from "../volume3d/view.ts";
import { boxExtent } from "../volume3d/contract.ts";
import { emptyPacked, type Packed } from "../volume3d/pack.ts";
import { createFernVolume, fernVolumeWorld, requestFernVolumeDevice } from "./model.ts";
import { SETUPS } from "./setups.ts";
import { crisp, packFern } from "./look.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const query = new URLSearchParams(location.search);
const setupSel = $<HTMLSelectElement>("setup"), play = $<HTMLButtonElement>("play"), info = $("info");
for (const [id, s] of Object.entries(SETUPS)) setupSel.add(new Option(s.label, id));
const wanted = query.get("setup");
if (wanted && Object.hasOwn(SETUPS, wanted)) setupSel.value = wanted;

const view = new VolumeView($<HTMLCanvasElement>("view"));
view.setParam("thickness", 160);
view.setParam("surface", 1);
view.setParam("haze", 0.05);
view.setTurntable(true);
$<HTMLInputElement>("turn").onchange = (e) => view.setTurntable((e.target as HTMLInputElement).checked);
// A frond is cut through its thickness; a coral is opened from the top.
let cutOpen = (_kept: number) => {};
$<HTMLInputElement>("cut").oninput = (e) => cutOpen(Number((e.target as HTMLInputElement).value));

let playing = true, gen = 0;
play.onclick = () => { playing = !playing; play.textContent = playing ? "Pause" : "Play"; };
const fail = (e: unknown) => { $("error").textContent = e instanceof Error ? e.message : String(e); };

let device: GPUDevice | undefined;
async function grow(mine: number): Promise<void> {
  if (mine !== gen) return;
  const setup = SETUPS[setupSel.value]!, s = { ...setup.settings, seed: Number(query.get("seed") ?? 1) };
  $("why").textContent = setup.why;
  if (!navigator.gpu) throw new Error("This look needs WebGPU, which this browser does not have.");
  if (!device) {
    const d = crisp(await requestFernVolumeDevice(navigator.gpu));
    device = d;
    void d.lost.then((why) => { if (device === d) { device = undefined; view.setActive(false); fail(`The graphics card stopped (${why.message || why.reason}). Press Start again.`); } });
  }
  const gpu = device;
  if (mine !== gen) return;
  view.attach(gpu);
  view.clear();
  const upright = s.tall !== undefined, cut = $<HTMLInputElement>("cut");
  view.setPose(upright ? "side" : "oblique");
  // A frond stands low in its tall box: come closer and look at its middle.
  if (upright) { view.cam.setBox(boxExtent({ W: s.size, H: s.depth, D: s.tall! })); view.cam.setPose({ yaw: 0.45, pitch: 0.12, dist: 0.95, targetFrac: [0.5, 0.42, 0.5] }); }
  cutOpen = (kept) => { view.cut = upright ? kept : 1; view.peel = upright ? 0 : Math.round((1 - kept) * s.depth); view.request(); };
  cutOpen(Number(cut.value));
  view.setActive(true);
  const sim: GpuSim3 = await createFernVolume(gpu, fernVolumeWorld(s), s);
  try {
    let packed: Packed = emptyPacked(upright ? { W: s.size, H: s.depth, D: s.tall! } : { W: s.size, H: s.size, D: s.depth }), chunk = 2;
    while (mine === gen && device === gpu) {
      if (playing) {
        const t = performance.now();
        for (let k = 0; k < chunk && mine === gen; k++) { sim.run(2); await gpu.queue.onSubmittedWorkDone(); }
        const ms = performance.now() - t, rate = (2 * chunk * 1000) / ms;
        packed = packFern(await sim.readCells(), packed, upright);
        if (mine !== gen) break;
        view.uploadPacked(packed);
        info.textContent = `step ${sim.step.toLocaleString("en")} · ${rate.toFixed(0)} steps a second`;
        chunk = Math.max(1, Math.min(64, Math.round((chunk * 400) / Math.max(1, ms))));
      }
      await new Promise((r) => setTimeout(r, playing ? 0 : 100));
    }
  } finally {
    sim.destroy();
  }
}
// One world at a time: a restart tells the running one to stop, and begins once it has let go of the graphics card.
let chain: Promise<void> = Promise.resolve();
const start = () => {
  $("error").textContent = "";
  const mine = ++gen;
  chain = chain.then(() => grow(mine)).catch((e) => { if (mine === gen) fail(e); });
};
$("again").onclick = start;
setupSel.onchange = start;
start();
Object.assign(globalThis, { fernVolume: { view } });
