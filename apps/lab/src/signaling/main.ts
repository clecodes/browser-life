import "./style.css";
import { DAY, signaling, type SignalingMode } from "./model.ts";
import { renderSignaling } from "./scene.ts";

const params = new URLSearchParams(location.search);
let mode = (params.get("mode") as SignalingMode) || "evolve";
const seed = Number(params.get("seed")) || 3301;
const skip = Number(params.get("skip")) || 0;

let world = signaling(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const app = document.getElementById("app")!;
const canvas = document.createElement("canvas");
app.appendChild(canvas);

const hud = document.createElement("div");
hud.className = "hud";
hud.innerHTML = `
  <h1>Signaling · Round 33 Honest &amp; Deceptive Signaling</h1>
  <div class="meta" id="meta"></div>
  <div class="controls">
    <button id="pause">⏸</button>
    <button id="speed">1×</button>
    <button id="feed">Feed</button>
    <button id="rings">Rings</button>
    <button id="guide">Guide</button>
    <button id="reset">Reset</button>
    <select id="modeSel">
      <option value="evolve">evolve</option>
      <option value="signal_off">signal_off</option>
      <option value="deception_blocked">deception_blocked</option>
      <option value="predator_blind">predator_blind</option>
    </select>
  </div>
`;
app.appendChild(hud);

const panel = document.createElement("div");
panel.className = "panel hidden";
panel.innerHTML = `
  <strong>Round 33: Honest &amp; Deceptive Signaling</strong><br/>
  Organisms evolve zero-oracle local signal amplitude (<code>sigAmp</code>), circular hue (<code>sigHue</code>), receiver tuning (<code>rHue</code>), and a pre-contact mouth bite gate (<code>w16·sigMouth + 0.22·w17 ≥ 0</code>) with continuous handicap upkeep paid before field rebuild.
`;
app.appendChild(panel);

const metaEl = document.getElementById("meta")!;
const modeSel = document.getElementById("modeSel") as HTMLSelectElement;
modeSel.value = mode;

let paused = false, speed = 1, showRings = true, frame = 0;

document.getElementById("pause")!.onclick = (e) => {
  paused = !paused;
  (e.target as HTMLButtonElement).textContent = paused ? "▶" : "⏸";
};
document.getElementById("speed")!.onclick = (e) => {
  speed = speed === 1 ? 4 : speed === 4 ? 12 : 1;
  (e.target as HTMLButtonElement).textContent = `${speed}×`;
};
document.getElementById("feed")!.onclick = () => world.scatter(2400, 1200, 1200);
document.getElementById("rings")!.onclick = () => { showRings = !showRings; };
document.getElementById("guide")!.onclick = () => panel.classList.toggle("hidden");
document.getElementById("reset")!.onclick = () => { world = signaling(seed, { mode }); };
modeSel.onchange = () => { mode = modeSel.value as SignalingMode; world = signaling(seed, { mode }); };

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener("resize", resize);
resize();

function tick() {
  if (!paused) {
    for (let i = 0; i < speed; i++) world.step();
  }
  renderSignaling(canvas, world, { showRings, frame: frame++ });
  const pop = world.getPopSummary();
  const day = Math.floor(world.t / DAY) + 1;
  metaEl.textContent = `Day ${day} · pop ${world.bodies.length} · ρ ${pop.spearmanSigToxin.toFixed(2)} · sig ${pop.meanSigAmp.toFixed(2)} · H ${pop.defendedHueEntropy.toFixed(2)} · abst ${world.biteGateAbstentions} · ${world.mode}`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
