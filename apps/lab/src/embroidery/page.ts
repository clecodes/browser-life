import { recipes, STOCK, type Settings } from "./model.ts";
import { palettes, microscope, type Palette } from "./render.ts";
import type { Command, Frame } from "./sim.worker.ts";

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const canvas = el("scope") as HTMLCanvasElement;
const paint = microscope(canvas);
const params = new URLSearchParams(location.search);
type Experiment = keyof typeof recipes;
let experiment: Experiment = params.get("mode") === "differential" ? "differential" : "embroidery";
let config: Settings = { ...recipes[experiment] };
let palette: Palette = "reef";
let seed = params.has("seed") ? Number(params.get("seed")) >>> 0 : 37;
let zoom = 1,
  panX = 0,
  panY = 0;
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches && !params.has("paused");
let frame: Frame | undefined;
let worker: Worker;
let busy = false;
let debt = 0,
  last = 0,
  steps = 0;

const controls: [keyof Settings, string][] = [
  ["grain", "Grain growth"],
  ["wall", "Excess wall"],
  ["stitch", "Thread growth"],
  ["fringe", "Outer hairs"],
  ["bend", "Stiffness"],
  ["pressure", "Outer pressure"],
  ["affinity", "Sorting"],
];
const labels = ["Bath", "Wall", "Threads", "Hairs", "Grains"];
const colors = ["#656a72", "#ffc1a3", "#53eee0", "#ffa3ae", "#fba749"];
labels.forEach((label, i) => {
  el("meter").insertAdjacentHTML("beforeend", '<i id="bar' + i + '" style="background:' + colors[i] + '"></i>');
  el("counts").insertAdjacentHTML(
    "beforeend",
    '<span><i style="background:' + colors[i] + '"></i>' + label + '<b id="count' + i + '"></b></span>',
  );
});
el("total").textContent = STOCK.toLocaleString() + " units";

function render() {
  if (!frame) return;
  paint(frame, palette, zoom, input("raw").checked, panX, panY);
  el("tick").textContent = frame.tick.toLocaleString();
  const count = [STOCK, 0, 0, 0, 0];
  for (let i = 1; i <= frame.high; i++) {
    count[frame.kind[i]]++;
    count[0]--;
  }
  count.forEach((n, i) => {
    el("count" + i).textContent = n.toLocaleString();
    el("bar" + i).style.width = (n / STOCK) * 100 + "%";
  });
}

function request(ticks: number, restart?: number) {
  busy = true;
  worker.postMessage({ ticks, restart, config } satisfies Command);
}

function restart() {
  worker?.terminate();
  frame = undefined;
  busy = false;
  debt = steps = last = 0;
  worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<Frame>) => {
    frame = data;
    busy = false;
    render();
  };
  input("seed").value = String(seed);
  const url = new URL(location.href);
  url.searchParams.set("seed", String(seed));
  url.searchParams.set("mode", experiment);
  history.replaceState(null, "", url);
  request(0, seed);
}

function animate(time: number) {
  if (playing && last) debt = Math.min(8, debt + (time - last) * 0.096 * Number(input("pace").value));
  last = time;
  if (!busy && (steps || debt >= 1)) {
    const ticks = Math.floor(debt);
    request(ticks + steps);
    debt -= ticks;
    steps = 0;
  }
  requestAnimationFrame(animate);
}

function play(on: boolean) {
  playing = on;
  debt = last = 0;
  el("play").classList.toggle("paused", !playing);
  el("play").setAttribute("aria-label", playing ? "Pause" : "Play");
}

for (const [key, label] of controls) {
  const row = document.createElement("label");
  row.className = "slider";
  row.innerHTML = label + '<input id="' + key + '" type="range" min="0" max="100"><output></output>';
  el("sliders").append(row);
  const slider = input(key);
  slider.oninput = () => {
    config[key] = slider.valueAsNumber;
    row.querySelector("output")!.value = slider.value;
    slider.style.setProperty("--v", slider.value + "%");
  };
}

function select(mode: Experiment) {
  experiment = mode;
  config = { ...recipes[mode] };
  for (const [key] of controls) {
    input(key).value = String(config[key]);
    input(key).dispatchEvent(new Event("input"));
  }
  el("description").textContent =
    mode === "embroidery"
      ? "Threads grow where different grains touch. As space runs out, the strands fold around each other."
      : "The wall gains length faster than the grains fill it. Pressure pushes the extra length into folds.";
  for (const key of Object.keys(recipes)) el(key).setAttribute("aria-pressed", String(key === mode));
  restart();
}
for (const key of Object.keys(recipes) as Experiment[]) el(key).onclick = () => select(key);
el("reset").onclick = () => select(experiment);
for (const name of Object.keys(palettes) as Palette[]) {
  const button = document.createElement("button");
  const swatch = palettes[name]
    .slice(1, 5)
    .map((c) => '<i style="background:' + c + '"></i>')
    .join("");
  button.innerHTML = '<span class="swatch">' + swatch + "</span>" + name;
  el("palettes").append(button);
  button.setAttribute("aria-pressed", String(palette === name));
  button.onclick = () => {
    palette = name;
    for (const b of el("palettes").children) b.setAttribute("aria-pressed", String(b === button));
    el("stage").classList.toggle("paper", palette === "paper");
    render();
  };
}
input("seed").onchange = () => {
  if (input("seed").value && input("seed").checkValidity()) seed = input("seed").valueAsNumber;
  restart();
};
el("shuffle").onclick = () => {
  seed = crypto.getRandomValues(new Uint32Array(1))[0];
  restart();
};
el("play").onclick = () => play(!playing);
el("restart").onclick = restart;
el("step").onclick = () => {
  play(false);
  steps++;
};
el("raw").onchange = render;
el("save").onclick = () => {
  if (!frame) return;
  const a = document.createElement("a");
  a.download = experiment + "-" + frame.seed + "-" + frame.tick + ".png";
  a.href = canvas.toDataURL();
  a.click();
};
const notes = el("notes") as HTMLDialogElement;
el("about").onclick = () => notes.showModal();
el("close").onclick = () => notes.close();
el("focus").onclick = () => {
  const focus = document.querySelector("main")!.classList.toggle("focus");
  el("focus").setAttribute("aria-label", focus ? "Show controls" : "Hide controls");
};
document.onkeydown = (e) => {
  if (notes.open || e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).matches("input,select,button")) return;
  if (e.code === "Space") {
    e.preventDefault();
    play(!playing);
  }
  if (e.code === "KeyF") el("focus").click();
};

function camera(factor: number, x = 0, y = 0) {
  const old = zoom;
  zoom = Math.min(6, Math.max(0.5, zoom * factor));
  panX = x + ((panX - x) * zoom) / old;
  panY = y + ((panY - y) * zoom) / old;
  el("fit").textContent = Math.round(zoom * 100) + "%";
  render();
}
el("in").onclick = () => camera(1.25);
el("out").onclick = () => camera(0.8);
el("fit").onclick = () => {
  zoom = 1;
  panX = panY = 0;
  camera(1);
};
canvas.onwheel = (e) => {
  e.preventDefault();
  camera(Math.exp(-e.deltaY * 0.002), e.offsetX / canvas.clientWidth - 0.5, e.offsetY / canvas.clientHeight - 0.5);
};
canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return;
  panX += e.movementX / canvas.clientWidth;
  panY += e.movementY / canvas.clientHeight;
  render();
};
new ResizeObserver(() => {
  const scale = Math.min(2, Math.max(1.5, devicePixelRatio), 2304 / Math.max(canvas.clientWidth, canvas.clientHeight));
  canvas.width = Math.round(canvas.clientWidth * scale);
  canvas.height = Math.round(canvas.clientHeight * scale);
  render();
}).observe(canvas);
play(playing);
select(experiment);
requestAnimationFrame(animate);
