import { DAY, biofilm, type BiofilmMode } from "./model.ts";
import { biofilmAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") ?? 2401) || 2401;
let mode: BiofilmMode = (params.get("mode") as BiofilmMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = biofilm(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = biofilmAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let ecmS = 0, bedN = 0;
  for (const b of world.bodies) ecmS += b.genome.ecmSecrete;
  for (let c = 0; c < world.ecmMass.length; c++) bedN += world.nutrient[c];
  hud.innerHTML = `
    <div class="pill">
      <h1>Biofilm · Round 24 Benthic ECM Micro-Niches</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}${world.isStorm ? " · STORM" : ""}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>ecmSec <b>${(ecmS / n).toFixed(2)}</b></span>
        <span>ecmM <b>${world.ecmTotal()}</b></span>
        <span>bedN <b>${bedN}</b></span>
      </div>
      <div class="row">
        <span>dep <b>${world.ecmDeposited}</b></span>
        <span>decay <b>${world.ecmDecayed}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="matrix_ghost" ${mode === "matrix_ghost" ? "selected" : ""}>matrix_ghost</option>
          <option value="well_mixed_N" ${mode === "well_mixed_N" ? "selected" : ""}>well_mixed_N</option>
          <option value="static_mat" ${mode === "static_mat" ? "selected" : ""}>static_mat</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as BiofilmMode;
    world = biofilm(seed, { mode });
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
