import {
  DAY,
  dispersalShift,
  larva,
  metaDistance,
  productionShift,
  type LarvaMode,
} from "./model.ts";
import { renderLarva } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;
const ctx = canvas.getContext("2d")!;

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 1501) || 1501;
let mode: LarvaMode = (params.get("mode") as LarvaMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = larva(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

let paused = false;
let stepsPerFrame = 2;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

function updateHud() {
  let nLarva = 0, nRemodel = 0, nAdult = 0;
  let dSum = 0, sDisp = 0, sProd = 0, cueSum = 0;
  for (const b of world.bodies) {
    if (b.stage === "larva") nLarva++;
    else if (b.stage === "remodeling") nRemodel++;
    else nAdult++;
    dSum += metaDistance(b.genome);
    sDisp += dispersalShift(b.genome);
    sProd += productionShift(b.genome);
    cueSum += b.genome.cueThr;
  }
  const n = Math.max(1, world.bodies.length);
  hud.innerHTML = `
    <div class="pill">
      <h1>Larva · Round 15 Biphasic Metamorphosis</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b> (L:${nLarva} R:${nRemodel} A:${nAdult})</span>
        <span>meta <b>${world.metaCompleted}</b></span>
        <span>ΔL1 <b>${(dSum / n).toFixed(2)}</b></span>
      </div>
      <div class="row">
        <span>dispShift <b>${(sDisp / n).toFixed(2)}</b></span>
        <span>prodShift <b>${(sProd / n).toFixed(2)}</b></span>
        <span>cueThr <b>${(cueSum / n).toFixed(2)}</b></span>
        <span>settleI <b>${world.meanSettledLight.toFixed(1)}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="uniform_world" ${mode === "uniform_world" ? "selected" : ""}>uniform_world</option>
          <option value="no_ontogeny" ${mode === "no_ontogeny" ? "selected" : ""}>no_ontogeny</option>
          <option value="age_only" ${mode === "age_only" ? "selected" : ""}>age_only</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as LarvaMode;
    world = larva(seed, { mode });
    updateHud();
  });
}

let frame = 0;
function loop() {
  if (!paused) {
    for (let i = 0; i < stepsPerFrame; i++) world.step();
  }
  renderLarva(ctx, world, window.innerWidth, window.innerHeight);
  if ((frame++ & 15) === 0) updateHud();
  requestAnimationFrame(loop);
}
updateHud();
loop();
