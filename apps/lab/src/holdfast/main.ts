import { DAY, holdfast, type HoldfastMode } from "./model.ts";
import { holdfastAquarium } from "./scene.ts";

const canvas = document.getElementById("tank") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") ?? 2101) || 2101;
let mode: HoldfastMode = (params.get("mode") as HoldfastMode) || "evolve";
const skip = Math.max(0, Number(params.get("skip") ?? 0) || 0);

let world = holdfast(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const aq = holdfastAquarium(canvas);
window.addEventListener("resize", () => aq.size());

let paused = false;
let stepsPerFrame = 2;

function updateHud() {
  const n = Math.max(1, world.bodies.length);
  let secSum = 0, ancSum = 0, anchoredNow = 0;
  for (const b of world.bodies) {
    secSum += b.genome.secrete;
    ancSum += b.genome.anchor;
    if (b.anchoredSlot >= 0) anchoredNow++;
  }
  let moundsGe8 = 0;
  for (const m of world.mounds) if (m.mass >= 8) moundsGe8++;
  hud.innerHTML = `
    <div class="pill">
      <h1>Holdfast · Round 21 Sessile Reef Builders</h1>
      <div class="sub">mode=${world.mode} · seed=${seed} · day ${(world.t / DAY).toFixed(1)} · gen ${world.maxGeneration}${world.isStorm ? " · STORM" : ""}</div>
      <div class="row">
        <span>pop <b>${world.bodies.length}</b></span>
        <span>anchored <b>${anchoredNow}</b></span>
        <span>anchor <b>${(ancSum / n).toFixed(2)}</b></span>
        <span>secrete <b>${(secSum / n).toFixed(2)}</b></span>
      </div>
      <div class="row">
        <span>reefM <b>${world.moundMassTotal()}</b></span>
        <span>mounds≥8 <b>${moundsGe8}</b></span>
        <span>blocked <b>${world.blockedAttacks}</b></span>
      </div>
      <div class="controls">
        <button id="btn-pause">${paused ? "Resume" : "Pause"}</button>
        <button id="btn-speed">${stepsPerFrame}x</button>
        <select id="sel-mode">
          <option value="evolve" ${mode === "evolve" ? "selected" : ""}>evolve</option>
          <option value="ghost_reef" ${mode === "ghost_reef" ? "selected" : ""}>ghost_reef</option>
          <option value="mobile_only" ${mode === "mobile_only" ? "selected" : ""}>mobile_only</option>
          <option value="static_reef" ${mode === "static_reef" ? "selected" : ""}>static_reef</option>
        </select>
      </div>
    </div>`;
  document.getElementById("btn-pause")?.addEventListener("click", () => { paused = !paused; updateHud(); });
  document.getElementById("btn-speed")?.addEventListener("click", () => { stepsPerFrame = stepsPerFrame >= 8 ? 1 : stepsPerFrame * 2; updateHud(); });
  document.getElementById("sel-mode")?.addEventListener("change", (ev) => {
    mode = (ev.target as HTMLSelectElement).value as HoldfastMode;
    world = holdfast(seed, { mode });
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
