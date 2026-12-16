import { gaia, type GaiaMode } from "./model.ts";
import { renderGaia } from "./scene.ts";

const canvas = document.getElementById("canvas") as HTMLCanvasElement;
const statsEl = document.getElementById("stats")!;
const pauseBtn = document.getElementById("pause") as HTMLButtonElement;
const speedBtn = document.getElementById("speed") as HTMLButtonElement;
const modeSel = document.getElementById("mode") as HTMLSelectElement;
const reseedBtn = document.getElementById("reseed") as HTMLButtonElement;

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") ?? 4001) || 4001;
let mode = (params.get("mode") as GaiaMode) || "gaia_evolve";
const skip = Number(params.get("skip") ?? 0) || 0;
modeSel.value = mode;

let world = gaia(seed, { mode });
if (skip > 0) {
  for (let i = 0; i < skip; i++) world.step();
}

let paused = false;
let stepsPerFrame = 2;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
resize();
window.addEventListener("resize", resize);

pauseBtn.onclick = () => { paused = !paused; pauseBtn.textContent = paused ? "Play" : "Pause"; };
speedBtn.onclick = () => {
  stepsPerFrame = stepsPerFrame === 1 ? 2 : stepsPerFrame === 2 ? 6 : stepsPerFrame === 6 ? 16 : 1;
  speedBtn.textContent = `${stepsPerFrame}×`;
};
modeSel.onchange = () => { mode = modeSel.value as GaiaMode; world = gaia(seed, { mode }); };
reseedBtn.onclick = () => { seed++; world = gaia(seed, { mode }); };

function tick() {
  if (!paused) {
    for (let i = 0; i < stepsPerFrame; i++) world.step();
  }
  renderGaia(canvas, world);
  const m = world.metrics();
  statsEl.textContent =
    `Day ${m.day.toFixed(1)}/300 | pop ${m.totalPop} (${m.perBasinPop.join("/")}) | maxGen ${m.maxGeneration}\n` +
    `mass ${m.meanMass.toFixed(1)} | tox ${m.meanToxinLoad.toFixed(2)} det ${m.meanDetoxLoad.toFixed(2)} rx ${m.meanRxRate.toFixed(2)} | mig ${m.totalMigrations}\n` +
    `motifs+${m.novelRealAfterFork} (shad+${m.novelShadowAfterFork}) | Q=${m.modularityQ.toFixed(3)} | matter ${m.totalMatter}`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
