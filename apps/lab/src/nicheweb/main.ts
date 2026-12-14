import "./style.css";
import { DAY, nicheweb, type NicheWebMode } from "./model.ts";
import { renderNicheWeb } from "./scene.ts";

const params = new URLSearchParams(location.search);
let mode = (params.get("mode") as NicheWebMode) || "evolve";
const seed = Number(params.get("seed")) || 3601;
const skip = Number(params.get("skip")) || 0;

let world = nicheweb(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const app = document.getElementById("app")!;
const canvas = document.createElement("canvas");
app.appendChild(canvas);

const hud = document.createElement("div");
hud.className = "hud";
hud.innerHTML = `
  <h1>NicheWeb · Round 36 Interaction-Graph Open-Endedness</h1>
  <div class="meta" id="meta"></div>
  <div class="controls">
    <button id="pause">⏸</button>
    <button id="speed">1×</button>
    <button id="feed">Feed</button>
    <button id="guilds">Guilds</button>
    <button id="guide">Guide</button>
    <button id="reset">Reset</button>
    <select id="modeSel">
      <option value="evolve">evolve</option>
      <option value="stasis">stasis</option>
      <option value="constant_env">constant_env</option>
      <option value="chem_flat">chem_flat</option>
    </select>
  </div>
`;
app.appendChild(hud);

const panel = document.createElement("div");
panel.className = "panel hidden";
panel.innerHTML = `
  <strong>Round 36: Interaction-Graph Novelty &amp; Direct Cross-Arm Tournaments</strong><br/>
  Unifies 4-species C0..C3 stoichiometry, multi-scale gape predation, and 8-bit lock-and-key venom with a 112-guild ecological interaction-graph tracker (E2-Web) and 3-arena slot-swapped paired-RNG head-to-head tournaments (E1-Direct).
`;
app.appendChild(panel);

const metaEl = document.getElementById("meta")!;
const modeSel = document.getElementById("modeSel") as HTMLSelectElement;
modeSel.value = mode;

let paused = false, speed = 1, showGuilds = true, frame = 0;
document.getElementById("pause")!.onclick = (e) => { paused = !paused; (e.target as HTMLButtonElement).textContent = paused ? "▶" : "⏸"; };
document.getElementById("speed")!.onclick = (e) => { speed = speed === 1 ? 4 : speed === 4 ? 12 : 1; (e.target as HTMLButtonElement).textContent = `${speed}×`; };
document.getElementById("feed")!.onclick = () => world.scatter(2400, 1200, 1200);
document.getElementById("guilds")!.onclick = () => { showGuilds = !showGuilds; };
document.getElementById("guide")!.onclick = () => panel.classList.toggle("hidden");
document.getElementById("reset")!.onclick = () => { world = nicheweb(seed, { mode }); };
modeSel.onchange = () => { mode = modeSel.value as NicheWebMode; world = nicheweb(seed, { mode }); };

function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.addEventListener("resize", resize);
resize();

function tick() {
  if (!paused) for (let i = 0; i < speed; i++) world.step();
  renderNicheWeb(canvas, world, { showGuilds, frame: frame++ });
  const web = world.evaluateE2Web();
  const day = Math.floor(world.t / DAY) + 1;
  metaEl.textContent = `Day ${day} · pop ${world.bodies.length} · R ${web.persistentRichness.toFixed(1)} · rare ${web.rarefiedRichness.toFixed(1)} · Q ${web.modularityQ.toFixed(2)} · rx ${world.totalReactions} · ${world.mode}`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
