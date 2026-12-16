import "./style.css";
import { DAY, soaAccelerator, type AccelMode } from "./model.ts";
import { renderAccelerator } from "./scene.ts";

const params = new URLSearchParams(location.search);
let mode = (params.get("mode") as AccelMode) || "soa_evolve";
const seed = Number(params.get("seed")) || 3701;
const skip = Number(params.get("skip")) || 0;

let world = soaAccelerator(seed, { mode });
const t0 = performance.now();
for (let i = 0; i < skip; i++) world.step();
const skipMs = performance.now() - t0;

const app = document.getElementById("app")!;
const canvas = document.createElement("canvas");
app.appendChild(canvas);

const hud = document.createElement("div");
hud.className = "hud";
hud.innerHTML = `
  <h1>Accelerator · Round 37 Zero-GC SoA TypedArray Kernel</h1>
  <div class="meta" id="meta"></div>
  <div class="controls">
    <button id="pause">⏸</button>
    <button id="speed">1×</button>
    <button id="guide">Guide</button>
    <button id="reset">Reset</button>
    <select id="modeSel">
      <option value="soa_evolve">soa_evolve</option>
      <option value="soa_high_pop">soa_high_pop</option>
      <option value="soa_stasis">soa_stasis</option>
    </select>
  </div>
`;
app.appendChild(hud);

const panel = document.createElement("div");
panel.className = "panel hidden";
panel.innerHTML = `
  <strong>Round 37: Zero-Allocation SoA TypedArray Engine</strong><br/>
  Bit-for-bit verified parity against the AoS reference engine (BigUint64Array float bits, ordered guts, C0..C3, shadow pedigree) with zero per-tick object/array allocations in <code>step()</code>.
`;
app.appendChild(panel);

const metaEl = document.getElementById("meta")!;
const modeSel = document.getElementById("modeSel") as HTMLSelectElement;
modeSel.value = mode === "aos_reference" ? "soa_evolve" : mode;

let paused = false, speed = 1;
document.getElementById("pause")!.onclick = (e) => { paused = !paused; (e.target as HTMLButtonElement).textContent = paused ? "▶" : "⏸"; };
document.getElementById("speed")!.onclick = (e) => { speed = speed === 1 ? 4 : speed === 4 ? 16 : 1; (e.target as HTMLButtonElement).textContent = `${speed}×`; };
document.getElementById("guide")!.onclick = () => panel.classList.toggle("hidden");
document.getElementById("reset")!.onclick = () => { world = soaAccelerator(seed, { mode }); };
modeSel.onchange = () => { mode = modeSel.value as AccelMode; world = soaAccelerator(seed, { mode }); };

function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.addEventListener("resize", resize);
resize();

function tick() {
  if (!paused) for (let i = 0; i < speed; i++) world.step();
  renderAccelerator(canvas, world);
  const day = Math.floor(world.t / DAY) + 1;
  metaEl.textContent = `Day ${day} · pop ${world.bodyCount} · gen ${world.maxGeneration} · rx ${world.totalReactions} · rej ${world.totalRejects} · skip ${skipMs.toFixed(0)}ms · ${mode}`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
