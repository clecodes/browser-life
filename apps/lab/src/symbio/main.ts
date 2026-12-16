import { DAY, symbio, type SymbioMode } from "./model.ts";
import { symbioAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 1901) || 1901;
let mode: SymbioMode = (params.get("mode") as SymbioMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = symbio(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = symbioAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let dockS = 0, expES = 0, expNS = 0, sancS = 0;
  for (const b of world.bodies) {
    dockS += b.genome.dockAff;
    expES += b.genome.exportE;
    expNS += b.genome.exportN;
    sancS += b.genome.sanction;
  }
  hud.innerHTML = `
    <div class="pill">
      <h1>Symbio · Round 19 Cross-Kingdom Consortia</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>pairs <b>${world.partners.length}</b></span>
        <span>dock <b>${(dockS / n).toFixed(2)}</b></span>
        <span>expE <b>${(expES / n).toFixed(2)}</b></span>
        <span>expN <b>${(expNS / n).toFixed(2)}</b></span>
      </div>
      <div class="row">
        <span>E-flux <b>${world.energyExchanged}</b></span>
        <span>N-flux <b>${world.nutrientExchanged}</b></span>
        <span>sanc <b>${(sancS / n).toFixed(2)}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="partner_shuffle" ${mode === "partner_shuffle" ? "selected" : ""}>partner_shuffle</option>
          <option value="exchange_off" ${mode === "exchange_off" ? "selected" : ""}>exchange_off</option>
          <option value="solitary_only" ${mode === "solitary_only" ? "selected" : ""}>solitary_only</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as SymbioMode;
    world = symbio(seed, { mode });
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
