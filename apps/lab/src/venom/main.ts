import { DAY, venom, type VenomMode } from "./model.ts";
import { venomAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 1601) || 1601;
let mode: VenomMode = (params.get("mode") as VenomMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = venom(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = venomAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let tLoad = 0, dLoad = 0;
  const keys = new Set<number>();
  for (const b of world.bodies) {
    tLoad += b.genome.toxinLoad;
    dLoad += b.genome.detoxLoad;
    keys.add(b.genome.toxinKey);
  }
  hud.innerHTML = `
    <div class="pill">
      <h1>Venom · Round 16 Lock-and-Key Arms Race</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>tLoad <b>${(tLoad / n).toFixed(2)}</b></span>
        <span>dLoad <b>${(dLoad / n).toFixed(2)}</b></span>
        <span>keys <b>${keys.size}</b></span>
      </div>
      <div class="row">
        <span>bites <b>${world.predationBites}</b></span>
        <span>spits <b>${world.chemicalSpits}</b></span>
        <span>contactH <b>${world.meanNonKinContactH.toFixed(2)}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="neutral_tags" ${mode === "neutral_tags" ? "selected" : ""}>neutral_tags</option>
          <option value="static_chemistry" ${mode === "static_chemistry" ? "selected" : ""}>static_chemistry</option>
          <option value="predation_off" ${mode === "predation_off" ? "selected" : ""}>predation_off</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as VenomMode;
    world = venom(seed, { mode });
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
