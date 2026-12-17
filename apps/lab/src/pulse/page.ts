// Watch-first /pulse/ lab page: live bioluminescent rendering, space-time strip, presets, and dials.
import { PULSE_DIALS } from "./dials.ts";
import { PulseWorld, type PulseConfig } from "./kernel.ts";
import { PULSE_PRESETS, type PulsePresetId, ecosystemConfig, isotropicControlConfig, purcellAssayConfig } from "./presets.ts";
import { PulseRenderer, VIEW_PX } from "./view.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const view = $<HTMLCanvasElement>("view");
const strip = $<HTMLCanvasElement>("strip");
const counts = $<HTMLCanvasElement>("counts");
const hardness = $<HTMLCanvasElement>("hardness");
const fmt = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 1 });

let presetId: PulsePresetId = "ecosystem";
let base: PulseConfig = ecosystemConfig(1);
let cfg: PulseConfig = { ...base };
let world!: PulseWorld;
const renderer = new PulseRenderer();
const image = new ImageData(VIEW_PX, VIEW_PX);
const rowImage = new ImageData(VIEW_PX, 1);
const STRIP_H = 220;

let running = true;
let pace = 60;
let history: number[][] = [];

function presetConfig(id: PulsePresetId, seed: number): PulseConfig {
  if (id === "assay") return purcellAssayConfig(seed);
  if (id === "isotropic") return isotropicControlConfig(seed);
  return ecosystemConfig(seed);
}

function readHash(): void {
  const h = new URLSearchParams(location.hash.slice(1));
  const p = h.get("preset");
  if (p === "assay" || p === "isotropic" || p === "ecosystem") presetId = p;
  base = presetConfig(presetId, 1);
  cfg = { ...base };
  for (const [k, v] of h) {
    if (k in cfg && Number.isFinite(+v)) {
      (cfg as unknown as Record<string, number>)[k] = +v;
    }
  }
}

function writeHash(): void {
  const h = new URLSearchParams();
  if (presetId !== "ecosystem") h.set("preset", presetId);
  for (const k of Object.keys(cfg) as (keyof PulseConfig)[]) {
    if (cfg[k] !== base[k]) h.set(k, String(cfg[k]));
  }
  const s = h.toString();
  try {
    window.history.replaceState(null, "", s ? `#${s}` : location.pathname);
  } catch {
    /* ignore */
  }
}

function start(): void {
  world = new PulseWorld(cfg);
  renderer.clearWakes();
  strip.width = VIEW_PX;
  strip.height = STRIP_H;
  strip.getContext("2d")!.clearRect(0, 0, VIEW_PX, STRIP_H);
  history = [];
  $("error").textContent = "";
  draw();
  readouts(true);
}

function draw(): void {
  renderer.paint(world, image.data);
  view.getContext("2d")!.putImageData(image, 0, 0);
}

function pushStripRow(): void {
  const g = strip.getContext("2d")!;
  g.drawImage(strip, 0, -1);
  renderer.paintStripRow(world, rowImage.data);
  g.putImageData(rowImage, 0, STRIP_H - 1);
}

function drawCounts(): void {
  const g = counts.getContext("2d")!;
  const W = counts.width;
  const H = counts.height;
  g.clearRect(0, 0, W, H);
  if (history.length < 2) return;
  let maxPop = 10;
  for (const p of history) {
    maxPop = Math.max(maxPop, p[0], p[1], p[2], p[3]);
  }
  const cols = ["#24d97c", "#f0be38", "#f23c4e", "#32e6ff"];
  for (let k = 0; k < 4; k++) {
    g.strokeStyle = cols[k];
    g.lineWidth = k === 3 ? 2 : 1.5;
    g.beginPath();
    history.forEach((p, idx) => {
      const X = (idx / (history.length - 1)) * W;
      const Y = H - 5 - (p[k] / maxPop) * (H - 10);
      if (idx === 0) g.moveTo(X, Y);
      else g.lineTo(X, Y);
    });
    g.stroke();
  }
}

function drawHardness(): void {
  const g = hardness.getContext("2d")!;
  const W = hardness.width;
  const H = hardness.height;
  const bins = new Int32Array(32);
  for (let i = 0; i < world.maxCells; i++) {
    if (world.alive[i]) bins[world.h[i] >> 3]++;
  }
  let mx = 1;
  for (let b = 0; b < 32; b++) if (bins[b] > mx) mx = bins[b];
  g.clearRect(0, 0, W, H);
  const bw = W / 32;
  for (let b = 0; b < 32; b++) {
    const hVal = b * 8 + 4;
    g.fillStyle = hVal < 75 ? "#24d97c" : hVal < 150 ? "#f0be38" : "#f23c4e";
    const bh = (bins[b] / mx) * (H - 4);
    g.fillRect(b * bw + 1, H - bh, bw - 2, bh);
  }
}

let lastCensus = 0;
let rateSteps = 0;
let rateT = performance.now();

function readouts(force = false): void {
  const now = performance.now();
  if (!force && now - lastCensus < 220) return;
  lastCensus = now;
  const c = world.census();
  history.push([c.grazers, c.omnivores, c.hunters, c.multiCells]);
  if (history.length > 500) history.shift();

  $("r-step").textContent = fmt(c.step);
  $("r-cells").textContent = `${fmt(c.cells)} (${fmt(c.multiCells)} / ${fmt(c.specks)})`;
  $("r-bodies").textContent = `${fmt(c.multiBodies)} (avg ${c.meanBodySize.toFixed(1)}, max ${c.maxBodySize})`;
  $("r-speed").textContent = `${(c.multiCmSpeedFx / 1024).toFixed(3)} tile/s`;
  $("r-trophic").textContent = `${fmt(c.grazers)} / ${fmt(c.omnivores)} / ${fmt(c.hunters)}`;
  $("r-fiss").textContent = `${fmt(c.multiFissions)} multi (${fmt(c.fractures)} bonds)`;

  const resEl = $("r-res");
  if (c.residual === 0) {
    resEl.textContent = "balanced";
    resEl.className = "badge-ok";
  } else {
    resEl.textContent = `OFF by ${c.residual}`;
    resEl.className = "badge-bad";
  }

  if (now - rateT > 800) {
    $("r-rate").textContent = fmt((rateSteps * 1000) / (now - rateT));
    rateSteps = 0;
    rateT = now;
  }
  drawCounts();
  drawHardness();
}

let owed = 0;
let lastT = performance.now();
let stripTick = 0;

function frame(now: number): void {
  const dt = Math.min(100, now - lastT);
  lastT = now;
  if (running) {
    owed = pace === 0 ? Infinity : Math.min(owed + (pace * dt) / 1000, pace);
    const until = performance.now() + 14;
    let did = 0;
    try {
      while (owed >= 1 && performance.now() < until) {
        world.advance();
        if ((world.step & 1) === 0) renderer.updateWakes(world, 234);
        if ((++stripTick & 1) === 0) pushStripRow();
        owed--;
        did++;
      }
    } catch (e) {
      running = false;
      $("error").textContent = String(e);
    }
    if (pace === 0) owed = 0;
    rateSteps += did;
    if (did) {
      draw();
      readouts();
    }
  }
  requestAnimationFrame(frame);
}

function buildPresets(): void {
  const box = $("presets");
  box.textContent = "";
  for (const p of PULSE_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `preset${p.id === presetId ? " active" : ""}`;
    btn.innerHTML = `${p.label}<small>${p.summary}</small>`;
    btn.addEventListener("click", () => {
      presetId = p.id;
      const keepSeed = cfg.seed;
      base = presetConfig(p.id, keepSeed);
      cfg = { ...base };
      buildPresets();
      buildDials();
      writeHash();
      start();
    });
    box.append(btn);
  }
}

function buildDials(): void {
  const box = $("dials");
  box.textContent = "";
  let group = "";
  for (const d of PULSE_DIALS) {
    if (d.group !== group) {
      group = d.group;
      const h = document.createElement("h3");
      h.textContent = group;
      box.append(h);
    }
    const row = document.createElement("label");
    row.className = "dial";
    const name = document.createElement("span");
    name.textContent = d.label;
    const range = document.createElement("input");
    range.type = "range";
    range.min = String(d.min);
    range.max = String(d.max);
    range.step = String(d.step);
    const num = document.createElement("input");
    num.type = "number";
    num.min = String(d.min);
    num.max = String(d.max);
    num.step = String(d.step);
    const say = document.createElement("small");

    const show = () => {
      const v = cfg[d.key] as number;
      range.value = num.value = String(v);
      say.textContent = d.say(v, cfg) + (d.restart ? " (restarts)" : "");
      row.classList.toggle("changed", v !== base[d.key]);
    };
    const set = (raw: string, commit: boolean) => {
      const v = Math.max(d.min, Math.min(d.max, Math.round(+raw)));
      if (!Number.isFinite(v)) return;
      (cfg as unknown as Record<string, number>)[d.key] = v;
      if (world && !d.restart) {
        (world.cfg as unknown as Record<string, number>)[d.key] = v;
      }
      show();
      writeHash();
      if (d.restart && commit) start();
    };

    range.addEventListener("input", () => set(range.value, false));
    range.addEventListener("change", () => set(range.value, true));
    num.addEventListener("change", () => set(num.value, true));
    row.append(name, range, num, say);
    box.append(row);
    show();
  }
}

readHash();
$<HTMLInputElement>("seed").value = String(cfg.seed);
$<HTMLSelectElement>("pace").value = String(pace);
buildPresets();
buildDials();
start();

$("play").addEventListener("click", () => {
  running = !running;
  $("play").textContent = running ? "Pause" : "Play";
});
$("reset").addEventListener("click", start);
$("seed").addEventListener("change", () => {
  cfg.seed = Math.max(0, Math.floor(+$<HTMLInputElement>("seed").value) || 0);
  writeHash();
  start();
});
$("pace").addEventListener("change", () => {
  pace = +$<HTMLSelectElement>("pace").value;
  owed = 0;
});
$("dials-link").addEventListener("click", async () => {
  writeHash();
  try {
    await navigator.clipboard.writeText(location.href);
    $("dials-note").textContent = "Link copied.";
  } catch {
    $("dials-note").textContent = location.href;
  }
});

requestAnimationFrame(frame);
