import { DAY, holobiont, type HolobiontMode } from "./model.ts";
import { holobiontAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") ?? 2501) || 2501;
let mode: HolobiontMode = (params.get("mode") as HolobiontMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = holobiont(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = holobiontAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let carNow = 0, packS = 0, ecmS = 0;
  for (const b of world.bodies) {
    if (b.hostId !== -1) carNow++;
    packS += b.genome.packBias;
    ecmS += b.genome.ecmSecrete;
  }
  const livShare = ((world.livingMatterTotal() / world.totalMatter) * 100).toFixed(1);
  hud.innerHTML = `
    <div class="pill">
      <h1>Holobiont · Round 25 Arc A Synthesis</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>livN <b>${livShare}%</b></span>
        <span>carried <b>${carNow}</b></span>
        <span>ecmM <b>${world.ecmTotal()}</b></span>
      </div>
      <div class="row">
        <span>pack <b>${(packS / n).toFixed(2)}</b></span>
        <span>ecmSec <b>${(ecmS / n).toFixed(2)}</b></span>
        <span>E-flux <b>${world.energyExchanged}</b></span>
        <span>vert <b>${world.verticalAcquisitions}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="no_symbiosis" ${mode === "no_symbiosis" ? "selected" : ""}>no_symbiosis</option>
          <option value="no_engineering" ${mode === "no_engineering" ? "selected" : ""}>no_engineering</option>
          <option value="solitary_only" ${mode === "solitary_only" ? "selected" : ""}>solitary_only</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as HolobiontMode;
    world = holobiont(seed, { mode });
    updateHud();
  });
}

let frame = 0;
let lastTs = performance.now();
function loop(ts: number) {
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  if (!paused) { for (let i = 0; i < stepsPerFrame; i++) world.step(); }
  aq.render(world, dt);
  if ((frame++ & 15) === 0) updateHud();
  requestAnimationFrame(loop);
}
updateHud();
requestAnimationFrame(loop);
