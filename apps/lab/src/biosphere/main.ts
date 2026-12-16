import { DAY, biosphere, functionalBinKey, type BiosphereMode } from "./model.ts";
import { biosphereAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 2001) || 2001;
let mode: BiosphereMode = (params.get("mode") as BiosphereMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = biosphere(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = biosphereAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  const realBins = new Set<string>();
  const shBins = new Set<string>();
  let wChemo = 0, legS = 0, tLoad = 0;
  for (const b of world.bodies) {
    realBins.add(functionalBinKey(b.genome));
    shBins.add(functionalBinKey(b.shadow));
    wChemo += b.genome.w[0];
    legS += b.genome.act.leg;
    tLoad += b.genome.toxinLoad;
  }
  hud.innerHTML = `
    <div class="pill">
      <h1>Biosphere · Round 20 Unified Open-Ended Ecology</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>pairs <b>${world.partners.length}</b></span>
        <span>bins <b>${realBins.size}</b> (sh:${shBins.size})</span>
        <span>wCh <b>${(wChemo / n).toFixed(2)}</b></span>
      </div>
      <div class="row">
        <span>leg <b>${(legS / n).toFixed(2)}</b></span>
        <span>tLoad <b>${(tLoad / n).toFixed(2)}</b></span>
        <span>spits <b>${world.chemicalSpits}</b></span>
        <span>E-ex <b>${world.energyExchanged}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="steady_forcing" ${mode === "steady_forcing" ? "selected" : ""}>steady_forcing</option>
          <option value="stasis" ${mode === "stasis" ? "selected" : ""}>stasis</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as BiosphereMode;
    world = biosphere(seed, { mode });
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
