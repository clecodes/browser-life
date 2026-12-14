import { DAY, gait, type GaitMode } from "./model.ts";
import { gaitAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 1701) || 1701;
let mode: GaitMode = (params.get("mode") as GaitMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = gait(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = gaitAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let finS = 0, jetS = 0, legS = 0, bedS = 0, dutyS = 0;
  for (const b of world.bodies) {
    finS += b.genome.act.fin;
    jetS += b.genome.act.jet;
    legS += b.genome.act.leg;
    dutyS += b.genome.duty;
    bedS += b.totalTicks > 0 ? b.bedTicks / b.totalTicks : 0;
  }
  hud.innerHTML = `
    <div class="pill">
      <h1>Gait · Round 17 Multi-Actuator Locomotion</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>fin <b>${(finS / n).toFixed(2)}</b></span>
        <span>jet <b>${(jetS / n).toFixed(2)}</b></span>
        <span>leg <b>${(legS / n).toFixed(2)}</b></span>
      </div>
      <div class="row">
        <span>duty <b>${(dutyS / n).toFixed(2)}</b></span>
        <span>bedFrac <b>${((bedS / n) * 100).toFixed(1)}%</b></span>
        <span>meals <b>${world.totalMeals}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="single_actuator" ${mode === "single_actuator" ? "selected" : ""}>single_actuator</option>
          <option value="no_bed_traction" ${mode === "no_bed_traction" ? "selected" : ""}>no_bed_traction</option>
          <option value="free_thrust" ${mode === "free_thrust" ? "selected" : ""}>free_thrust</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as GaitMode;
    world = gait(seed, { mode });
    updateHud();
  });
}

let frame = 0;
let lastTs = performance.now();
function loop(ts: number) {
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  if (!paused) {
    for (let i = 0; i < stepsPerFrame; i++) world.step();
  }
  aq.render(world, 0, dt);
  if ((frame++ & 15) === 0) updateHud();
  requestAnimationFrame(loop);
}
updateHud();
requestAnimationFrame(loop);
