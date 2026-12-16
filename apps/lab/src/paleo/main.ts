import "./style.css";
import { DAY, paleo, type PaleoMode } from "./model.ts";
import { renderPaleo } from "./scene.ts";

const params = new URLSearchParams(location.search);
let mode = (params.get("mode") as PaleoMode) || "evolve_extinction";
const seed = Number(params.get("seed")) || 3801;
const skip = Number(params.get("skip")) || 0;

let world = paleo(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const app = document.getElementById("app")!;
const canvas = document.createElement("canvas");
app.appendChild(canvas);

const hud = document.createElement("div");
hud.className = "hud";
hud.innerHTML = `
  <h1>Paleo · Round 38 300-Day Macro-Evolutionary Radiations</h1>
  <div class="meta" id="meta"></div>
  <div class="controls">
    <button id="pause">⏸</button>
    <button id="speed">1×</button>
    <button id="guide">Guide</button>
    <button id="reset">Reset</button>
    <select id="modeSel">
      <option value="evolve_extinction">evolve_extinction</option>
      <option value="no_extinction">no_extinction</option>
      <option value="stasis_extinction">stasis_extinction</option>
      <option value="gradual_cooling">gradual_cooling</option>
    </select>
  </div>
`;
app.appendChild(hud);

const panel = document.createElement("div");
panel.className = "panel hidden";
panel.innerHTML = `
  <strong>Round 38: 300-Day Macro-Evolutionary Radiations &amp; Mass Extinction Recovery</strong><br/>
  Powered by Round 37's zero-allocation SoA kernel. Day 120–129 conserved impact winter (10% sun, 9,000 per-mille-day deficit) matched in exact integer photons against 120-day gradual cooling and Day-100 stasis fork.
`;
app.appendChild(panel);

const metaEl = document.getElementById("meta")!;
const modeSel = document.getElementById("modeSel") as HTMLSelectElement;
modeSel.value = mode;

let paused = false, speed = 1;
document.getElementById("pause")!.onclick = (e) => { paused = !paused; (e.target as HTMLButtonElement).textContent = paused ? "▶" : "⏸"; };
document.getElementById("speed")!.onclick = (e) => { speed = speed === 1 ? 8 : speed === 8 ? 32 : 1; (e.target as HTMLButtonElement).textContent = `${speed}×`; };
document.getElementById("guide")!.onclick = () => panel.classList.toggle("hidden");
document.getElementById("reset")!.onclick = () => { world = paleo(seed, { mode }); };
modeSel.onchange = () => { mode = modeSel.value as PaleoMode; world = paleo(seed, { mode }); };

function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.addEventListener("resize", resize);
resize();

function tick() {
  if (!paused) for (let i = 0; i < speed; i++) world.step();
  renderPaleo(canvas, world);
  const day = Math.floor(world.t / DAY) + 1;
  const last = world.censuses[world.censuses.length - 1];
  const turn = last ? last.brayCurtisTurnover.toFixed(2) : "0.00";
  const disp = last ? last.rarefiedDisparity.toFixed(2) : "0.00";
  metaEl.textContent = `Day ${day}/300 · pop ${world.bodyCount} · gen ${world.core.maxGeneration} · BC ${turn} · D ${disp} · ${world.mode}`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
