import "./style.css";
import { DAY, reggraph, type RegGraphMode } from "./model.ts";
import { renderRegGraph } from "./scene.ts";

const params = new URLSearchParams(location.search);
let mode = (params.get("mode") as RegGraphMode) || "evolve";
const seed = Number(params.get("seed")) || 3401;
const skip = Number(params.get("skip")) || 0;

let world = reggraph(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const app = document.getElementById("app")!;
const canvas = document.createElement("canvas");
app.appendChild(canvas);

const hud = document.createElement("div");
hud.className = "hud";
hud.innerHTML = `
  <h1>RegGraph · Round 34 Cis-Regulatory Gene Networks</h1>
  <div class="meta" id="meta"></div>
  <div class="controls">
    <button id="pause">⏸</button>
    <button id="speed">1×</button>
    <button id="feed">Feed</button>
    <button id="edges">Edges</button>
    <button id="guide">Guide</button>
    <button id="reset">Reset</button>
    <select id="modeSel">
      <option value="evolve">evolve</option>
      <option value="cue_scrambled">cue_scrambled</option>
      <option value="constitutive_only">constitutive_only</option>
      <option value="neutral_edges">neutral_edges</option>
    </select>
  </div>
`;
app.appendChild(hud);

const panel = document.createElement("div");
panel.className = "panel hidden";
panel.innerHTML = `
  <strong>Round 34: Cis-Regulatory Gene Networks</strong><br/>
  Zero-sum effort budget <code>(P, M, G)</code> (sum 8) modulated by 0–6 paid cis-regulatory edges reading local light, nutrient, energy, and bed contact.
`;
app.appendChild(panel);

const metaEl = document.getElementById("meta")!;
const modeSel = document.getElementById("modeSel") as HTMLSelectElement;
modeSel.value = mode;

let paused = false, speed = 1, showEdges = true, frame = 0;
document.getElementById("pause")!.onclick = (e) => { paused = !paused; (e.target as HTMLButtonElement).textContent = paused ? "▶" : "⏸"; };
document.getElementById("speed")!.onclick = (e) => { speed = speed === 1 ? 4 : speed === 4 ? 12 : 1; (e.target as HTMLButtonElement).textContent = `${speed}×`; };
document.getElementById("feed")!.onclick = () => world.scatter(2400, 1200, 1200);
document.getElementById("edges")!.onclick = () => { showEdges = !showEdges; };
document.getElementById("guide")!.onclick = () => panel.classList.toggle("hidden");
document.getElementById("reset")!.onclick = () => { world = reggraph(seed, { mode }); };
modeSel.onchange = () => { mode = modeSel.value as RegGraphMode; world = reggraph(seed, { mode }); };

function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.addEventListener("resize", resize);
resize();

function tick() {
  if (!paused) for (let i = 0; i < speed; i++) world.step();
  renderRegGraph(canvas, world, { showEdges, frame: frame++ });
  const pop = world.summarizePop();
  const day = Math.floor(world.t / DAY) + 1;
  metaEl.textContent = `Day ${day} · pop ${world.bodies.length} · L ${pop.meanL.toFixed(2)} · A ${pop.meanA.toFixed(2)} · Π ${pop.meanPi.toFixed(2)} · PMG ${pop.meanP.toFixed(1)}/${pop.meanM.toFixed(1)}/${pop.meanG.toFixed(1)} · ${world.mode}`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
