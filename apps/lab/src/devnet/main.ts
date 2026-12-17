import { DAY, devnet, meanPairwiseModuleDiv, type DevMode } from "./model.ts";
import { devnetAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 1801) || 1801;
let mode: DevMode = (params.get("mode") as DevMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = devnet(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = devnetAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let lenS = 0, exprS = 0, divS = 0;
  for (const b of world.bodies) {
    lenS += b.genome.modules.length;
    exprS += b.expressedCount;
    divS += meanPairwiseModuleDiv(b.genome.modules.slice(0, b.expressedCount));
  }
  hud.innerHTML = `
    <div class="pill">
      <h1>DevNet · Round 18 Variable-Length Regulatory Grammar</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>len <b>${(lenS / n).toFixed(2)}</b></span>
        <span>expr <b>${(exprS / n).toFixed(2)}</b></span>
        <span>modDiv <b>${(divS / n).toFixed(2)}</b></span>
      </div>
      <div class="row">
        <span>meals <b>${world.totalMeals}</b></span>
        <span>bites <b>${world.predationBites}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="fixed_genome" ${mode === "fixed_genome" ? "selected" : ""}>fixed_genome</option>
          <option value="neutral_duplication" ${mode === "neutral_duplication" ? "selected" : ""}>neutral_duplication</option>
          <option value="uniform_world" ${mode === "uniform_world" ? "selected" : ""}>uniform_world</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as DevMode;
    world = devnet(seed, { mode });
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
