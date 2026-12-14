import "./style.css";
import { DAY, brain, type BrainMode } from "./model.ts";
import { renderBrain } from "./scene.ts";

const params = new URLSearchParams(location.search);
let mode = (params.get("mode") as BrainMode) || "evolve";
const seed = Number(params.get("seed")) || 3501;
const skip = Number(params.get("skip")) || 0;

let world = brain(seed, { mode });
for (let i = 0; i < skip; i++) world.step();

const app = document.getElementById("app")!;
const canvas = document.createElement("canvas");
app.appendChild(canvas);

const hud = document.createElement("div");
hud.className = "hud";
hud.innerHTML = `
  <h1>Brain · Round 35 Sensory-Motor Plasticity &amp; Reversal Learning</h1>
  <div class="meta" id="meta"></div>
  <div class="controls">
    <button id="pause">⏸</button>
    <button id="speed">1×</button>
    <button id="feed">Feed</button>
    <button id="syn">Synapses</button>
    <button id="guide">Guide</button>
    <button id="reset">Reset</button>
    <select id="modeSel">
      <option value="evolve">evolve</option>
      <option value="plasticity_off">plasticity_off</option>
      <option value="reward_scrambled">reward_scrambled</option>
      <option value="reactive_linear">reactive_linear</option>
    </select>
  </div>
`;
app.appendChild(hud);

const panel = document.createElement("div");
panel.className = "panel hidden";
panel.innerHTML = `
  <strong>Round 35: Modular Recurrent Microcircuits &amp; Hebbian Plasticity</strong><br/>
  Two feed flavours (gold A / magenta B) switch payoffs across patches &amp; jittered epochs. Organisms pay pre-perception neural upkeep for 2 recurrent units and eligibility-trace Hebbian fast weights driven purely by their own energy ledger.
`;
app.appendChild(panel);

const metaEl = document.getElementById("meta")!;
const modeSel = document.getElementById("modeSel") as HTMLSelectElement;
modeSel.value = mode;

let paused = false, speed = 1, showSynapses = true, frame = 0;
document.getElementById("pause")!.onclick = (e) => { paused = !paused; (e.target as HTMLButtonElement).textContent = paused ? "▶" : "⏸"; };
document.getElementById("speed")!.onclick = (e) => { speed = speed === 1 ? 4 : speed === 4 ? 12 : 1; (e.target as HTMLButtonElement).textContent = `${speed}×`; };
document.getElementById("feed")!.onclick = () => world.scatter(2400, 1200, 1200);
document.getElementById("syn")!.onclick = () => { showSynapses = !showSynapses; };
document.getElementById("guide")!.onclick = () => panel.classList.toggle("hidden");
document.getElementById("reset")!.onclick = () => { world = brain(seed, { mode }); };
modeSel.onchange = () => { mode = modeSel.value as BrainMode; world = brain(seed, { mode }); };

function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.addEventListener("resize", resize);
resize();

function tick() {
  if (!paused) for (let i = 0; i < speed; i++) world.step();
  renderBrain(canvas, world, { showSynapses, frame: frame++ });
  const pop = world.summarizePop();
  const day = Math.floor(world.t / DAY) + 1;
  metaEl.textContent = `Day ${day} · pop ${world.bodies.length} · η ${pop.meanEta.toFixed(2)} · |F| ${pop.meanAbsF.toFixed(2)} · nutr ${(pop.nutritiousFrac * 100).toFixed(1)}% · flips ${world.epochFlips} · ${world.mode}`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
