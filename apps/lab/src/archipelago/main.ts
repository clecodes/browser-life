import "./style.css";
import { DAY, archipelago, type ArchipelagoMode } from "./model.ts";
import { renderArchipelago } from "./scene.ts";

const params = new URLSearchParams(location.search);
let mode = (params.get("mode") as ArchipelagoMode) || "evolve_connected";
const seed = Number(params.get("seed")) || 3901;
const skip = Number(params.get("skip")) || 0;

let world = archipelago(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const app = document.getElementById("app")!;
const canvas = document.createElement("canvas");
app.appendChild(canvas);

const hud = document.createElement("div");
hud.className = "hud";
hud.innerHTML = `
  <h1>Archipelago · Round 39 Connected 3-Basin Metacommunity</h1>
  <div class="meta" id="meta"></div>
  <div class="controls">
    <button id="pause">⏸</button>
    <button id="speed">1×</button>
    <button id="guide">Guide</button>
    <button id="reset">Reset</button>
    <select id="modeSel">
      <option value="evolve_connected">evolve_connected</option>
      <option value="isolated_basins">isolated_basins</option>
      <option value="well_mixed_panmictic">well_mixed_panmictic</option>
      <option value="uniform_archipelago">uniform_archipelago</option>
    </select>
  </div>
`;
app.appendChild(hud);

const panel = document.createElement("div");
panel.className = "panel hidden";
panel.innerHTML = `
  <strong>Round 39: Connected 3-Basin Reef Archipelago</strong><br/>
  Three distinct basins (Sunlit Reef, Warm Lagoon, Deep Basin) linked by conserved physical aperture migration (full guts &amp; nutrients conserved globally, exact summed photon parity across all 4 arms). Gold halos mark immigrants.
`;
app.appendChild(panel);

const metaEl = document.getElementById("meta")!;
const modeSel = document.getElementById("modeSel") as HTMLSelectElement;
modeSel.value = mode;

let paused = false, speed = 1;
document.getElementById("pause")!.onclick = (e) => { paused = !paused; (e.target as HTMLButtonElement).textContent = paused ? "▶" : "⏸"; };
document.getElementById("speed")!.onclick = (e) => { speed = speed === 1 ? 4 : speed === 4 ? 12 : 1; (e.target as HTMLButtonElement).textContent = `${speed}×`; };
document.getElementById("guide")!.onclick = () => panel.classList.toggle("hidden");
document.getElementById("reset")!.onclick = () => { world = archipelago(seed, { mode }); };
modeSel.onchange = () => { mode = modeSel.value as ArchipelagoMode; world = archipelago(seed, { mode }); };

function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.addEventListener("resize", resize);
resize();

function tick() {
  if (!paused) for (let i = 0; i < speed; i++) world.step();
  renderArchipelago(canvas, world);
  const sp = world.computeSpatialMetrics();
  const day = Math.floor(world.t / DAY) + 1;
  metaEl.textContent = `Day ${day} · pop ${world.totalPop} · P_ST ${sp.pst.toFixed(3)} · β ${sp.beta.toFixed(2)} · mig ${world.migrantArrivals} (est ${world.migrantEstablished}) · ${world.mode}`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
