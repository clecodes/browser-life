import { DAY, endo, type EndoMode } from "./model.ts";
import { endoAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") ?? 2201) || 2201;
let mode: EndoMode = (params.get("mode") as EndoMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = endo(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = endoAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let dockSum = 0, carriedNow = 0, hostsNow = 0, smallNow = 0;
  for (const b of world.bodies) {
    dockSum += b.genome.dockAff;
    if (b.hostId !== -1) carriedNow++;
    if (b.residents.length > 0) hostsNow++;
    if (b.mass <= 3) smallNow++;
  }
  hud.innerHTML = `
    <div class="pill">
      <h1>Endo · Round 22 Asymmetric Endosymbiosis</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>hosts <b>${hostsNow}</b></span>
        <span>carried <b>${carriedNow}</b></span>
        <span>mass≤3 <b>${smallNow}</b></span>
      </div>
      <div class="row">
        <span>dock <b>${(dockSum / n).toFixed(2)}</b></span>
        <span>E-flux <b>${world.energyExchanged}</b></span>
        <span>N-flux <b>${world.nutrientExchanged}</b></span>
        <span>vert <b>${world.verticalAcquisitions}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="exchange_off" ${mode === "exchange_off" ? "selected" : ""}>exchange_off</option>
          <option value="equal_mass_only" ${mode === "equal_mass_only" ? "selected" : ""}>equal_mass_only</option>
          <option value="solitary_only" ${mode === "solitary_only" ? "selected" : ""}>solitary_only</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as EndoMode;
    world = endo(seed, { mode });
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
  aq.render(world, dt);
  if ((frame++ & 15) === 0) updateHud();
  requestAnimationFrame(loop);
}
updateHud();
requestAnimationFrame(loop);
