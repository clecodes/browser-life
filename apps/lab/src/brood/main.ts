import { DAY, brood, type BroodMode } from "./model.ts";
import { broodAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") ?? 2301) || 2301;
let mode: BroodMode = (params.get("mode") as BroodMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = brood(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = broodAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let packS = 0, nestS = 0, carNow = 0, tuckNow = 0;
  for (const b of world.bodies) {
    packS += b.genome.packBias;
    nestS += b.genome.nestBias;
    if (b.hostId !== -1) carNow++;
    if (b.tuckedSlot >= 0) tuckNow++;
  }
  hud.innerHTML = `
    <div class="pill">
      <h1>Brood · Round 23 Vertical Transmission & Nesting</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>carried <b>${carNow}</b></span>
        <span>tucked <b>${tuckNow}</b></span>
        <span>pack <b>${(packS / n).toFixed(2)}</b></span>
        <span>nest <b>${(nestS / n).toFixed(2)}</b></span>
      </div>
      <div class="row">
        <span>vert <b>${world.verticalAcquisitions}</b></span>
        <span>natal <b>${world.natalRetentions}</b></span>
        <span>E-flux <b>${world.energyExchanged}</b></span>
        <span>N-flux <b>${world.nutrientExchanged}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="horizontal_only" ${mode === "horizontal_only" ? "selected" : ""}>horizontal_only</option>
          <option value="exchange_off" ${mode === "exchange_off" ? "selected" : ""}>exchange_off</option>
          <option value="solitary_only" ${mode === "solitary_only" ? "selected" : ""}>solitary_only</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as BroodMode;
    world = brood(seed, { mode });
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
