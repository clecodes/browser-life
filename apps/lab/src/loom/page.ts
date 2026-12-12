import "../theme-core.ts";
import { EMPTY, SIDE, bridge, edit, index, label, lifetime, type Mode, type Tool } from "./kernel.ts";
import { census } from "./observe.ts";
import { ancestry } from "./history.ts";
import { legends, renderer, type View } from "./render.ts";
import { advance, bestBridge, fork, point, recent, start, type Run } from "./run.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => el<HTMLInputElement>(id);
const btn = (id: string) => el<HTMLButtonElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const fmt = (n: number) => n.toLocaleString("en-US");
function show(id: string, value: string | number) {
  const v = typeof value === "number" ? fmt(value) : value;
  const node = el(id);
  if (node.textContent !== v) node.textContent = v;
}
const xy = (i: number) => "(" + i%SIDE + ", " + Math.floor(i/SIDE) + ")";
const brushes = {
  inspect: "Pick a tile to read its route and the wires it can use. Zoom centres on your probe.",
  cut: "Disconnect the sockets owned by tiles in the brush. Keep their routes and charge.",
  spark: "Fire the charged tiles here. Other tiles can use their light and routes.",
  erase: "Clear the routes under the brush. Wires remain until their leases expire.",
};
const conditions: Record<Mode,string> = {
  lateral: "Each new wire in B turns a quarter turn away from the original donor. It must earn its own upkeep.",
  live: "Start identical twins. Cut wires in just one and see whether the original pattern returns.",
  turned: "B borrows A’s exact wiring schedule. Each socket looks 90° away at the same distance.",
  local: "Disconnect B and keep the original local Cascade rules. Compare the number of products.",
  fixed: "Keep B’s current wires forever. No new ones form and none expire on their own.",
  decay: "B still builds wires, but using them no longer extends their life.",
};
const canvases = ["a","b"].map(id => el<HTMLCanvasElement>(id));
const [drawA,drawB] = canvases.map(renderer);
const sideways = input("sideways");
const view = select("view"), condition = select("condition");
const seed = input("seed"), mutate = input("mutate"), both = input("both");
const camera = { x:0,y:0,zoom:1 };
const zooms = Array.from(el("zoom").querySelectorAll("button"));
const tools = Array.from(el("tools").querySelectorAll("button"));
const params = new URL(location.href).searchParams;
const requested = Number(params.get("trial") ?? params.get("seed") ?? 1);
let run = start(Number.isInteger(requested) && requested >= 0 && requested <= 0xffffffff ? requested : 1);
let saved: Run | undefined, tool: Tool | "inspect" = "inspect";
let slot = 2*index(48,48), playing = false, target = 0, credit = 0, last = 0, lastDraw = 0;
let drag: { pointer: number; site: number } | undefined;
let findAfterReplay = false;

function graph(data: ReturnType<typeof census>) {
  const points = [...run.points,point(data)];
  const max = Math.ceil(Math.max(4,...points.map(p=>Math.max(p.reach,p.mean))));
  const left = points[0].tick, width = Math.max(1,data.tick-left);
  for (const which of ["reach","mean"] as const) {
    const line = points.map(p => [(p.tick-left)*280/width,82-p[which]*78/max]
      .map(v=>v.toFixed(1)).join(",")).join(" ");
    el(which === "reach" ? "range" : "mean").setAttribute("points",line);
  }
  show("axis","0–" + max + " steps · " + fmt(data.tick-left) + " ticks");
  show("reach", data.furthest);
}

function rows(data: ReturnType<typeof census>) {
  const a = run.a, b = run.b;
  const other = b && census(b);
  const driven = b && run.mode === "turned";
  const table = el<HTMLTableElement>("values");
  const first = recent(a,run.first), second = b && recent(b,run.second);
  show("window", "Reach, products and reuses over the last " + fmt(Math.min(a.tick,1024)) + " ticks.");
  const values: [string,number|string, (number|string)?][] = [
    ["Marked tiles",a.marked,b?.marked],
    ["Wires",data.links,driven ? data.links : other?.links],
    ["Working bridges",data.proven,driven ? "—" : other?.proven],
    ["Past first lease",data.mature,driven || (b && run.mode === "fixed") ? "—" : other?.mature],
    ["Mean length",point(data).mean.toFixed(1),driven ? point(data).mean.toFixed(1) : other && point(other).mean.toFixed(1)],
    ["Reach",first.reach,second?.reach],
    ["Products",first.products,second?.products],
    ["Reuses",first.reused,second?.reused],
  ];
  if (!table.tBodies.length || !!table.tHead !== !!b) {
    table.replaceChildren();
    if (b) {
      const row = table.createTHead().insertRow();
      for (const title of ["","A","B"]) {
        const th = document.createElement("th");
        th.textContent = title;
        row.append(th);
      }
    }
    const body = table.createTBody();
    for (const [name] of values) {
      const row = body.insertRow();
      const th = document.createElement("th");
      th.textContent = name;
      row.append(th);
      row.insertCell();
      if (b) row.insertCell();
    }
  }
  values.forEach(([,a,b], i) => {
    const row = table.tBodies[0].rows[i];
    for (const [j,v] of [a,b].entries()) if (v !== undefined) {
      const val = typeof v === "number" ? fmt(v) : v;
      if (row.cells[j+1].textContent !== val) row.cells[j+1].textContent = val;
    }
  });
}

function probe() {
  const w = run.a, g = w.wires, i = slot >> 1, j = g.to[slot];
  show("position", (run.b ? "A " : "") + xy(i));
  show("tile",label(w.current.table[i]));
  btn("next").disabled = g.to[slot^1] === EMPTY;
  btn("trace").disabled = j === EMPTY;
  if (j === EMPTY) {
    show("wire","Socket " + (slot%2+1) + " is free.");
    show("story","Find a wire that joined two shorter wires and subsequently made a product.");
    return;
  }
  const age = w.tick - g.born[slot];
  const kind = bridge(g,slot) ? g.uses[slot] ? "Working bridge" : "New bridge" : "Wire";
  show("wire",kind + " from " + xy(j) + " · " + g.length[slot] + " steps · " +
    fmt(g.uses[slot]) + (g.uses[slot] === 1 ? " product · " : " products · ") + fmt(g.until[slot]-w.tick) + " ticks left");
  const x = g.inputs[slot] >> 4, y = g.inputs[slot] & 15;
  const bearing = g.donor[slot] !== j ? " Turned away from " + xy(g.donor[slot]) + "." : "";
  show("story",label(x) + " and " + label(y) + " met at " + xy(g.writer[slot]) + " on tick " + fmt(g.born[slot]) +
    "." + bearing + " Depth " + g.depth[slot] + (g.firstUse[slot] ? " · first used at " + fmt(g.firstUse[slot]) : "") +
    (age >= lifetime(g.length[slot]) ? " · renewed past its first lease" : "") + ".");
}

function render() {
  const v = view.value as View;
  input("levels").max = String(Math.max(6,Math.min(256,run.a.wires.depth[slot])));
  const levels = input("levels").valueAsNumber;
  show("tick",run.a.tick);
  el("edited").hidden = !run.edited;
  const info = drawA(run.a,v,camera,slot,levels);
  if (run.b) {
    const driver = run.mode === "turned" ? run.a : undefined;
    const sameSocket = !driver && run.b.wires.to[slot] === run.a.wires.to[slot] &&
      run.b.wires.born[slot] === run.a.wires.born[slot];
    drawB(run.b,v === "trace" ? "current" : v,camera,slot,levels,driver,sameSocket);
  }
  show("levelCount",levels);
  show("detail",info);
  el("family").hidden = v !== "trace";
  show("legend",legends[v]);
  show("grow", run.a.tick >= 16384 ? "Grow another 16,384" : "Grow to 16,384");
  const data = census(run.a);
  graph(data);
  rows(data);
  probe();
  if (target) el<HTMLProgressElement>("meter").value = run.a.tick;
}

function transport(live: boolean, to = 0) {
  playing = live;
  target = to;
  findAfterReplay = false;
  credit = last = lastDraw = 0;
  show("play",to ? "Stop" : playing ? "Pause" : "Play");
  btn("play").classList.toggle("running",live || !!target);
  el("progress").hidden = !target;
  if (target) {
    const meter = el<HTMLProgressElement>("meter");
    meter.max = target;
    meter.value = run.a.tick;
    show("target","Growing to " + fmt(target));
  }
  btn("jump").disabled = !!target;
  btn("grow").disabled = !!target;

}
function layout() {
  el("bench").classList.toggle("paired",!!run.b);
  condition.disabled = !!run.b;
  if (run.b) condition.value = run.mode;
  const mode = condition.value as Mode;
  sideways.checked = run.sideways;
  sideways.disabled = !!run.b;
  show("firstTitle",run.sideways ? "A · Grow sideways" : "A · Living wires");
  condition.options[0].text = run.sideways ? "Connect the donors" : "Grow sideways";
  show("why",mode === "lateral" && run.sideways
    ? "B connects the original donors directly. A keeps growing sideways." : conditions[mode]);
  show("fork",run.b ? "End comparison · keep A" : "Compare from here");
  show("against","B · " + condition.selectedOptions[0].text);
  show("split","Split at tick " + fmt(run.split));
  show("saved",saved ? "Saved tick " + fmt(saved.a.tick) + " · seed " + saved.a.seed + " in this tab."
    : "Save one moment in this tab. Restart pauses at tick 0.");
  btn("restore").disabled = !saved;
  both.disabled = !!run.b && mode === "turned" && tool === "cut";
  canvases[1].setAttribute("aria-disabled",String(both.disabled));
  show("hint",both.disabled
    ? "Cuts are disabled on B because it borrows A’s wires. Cut on A to disconnect both."
    : brushes[tool]);
  render();
}

function zoom(z: number) {
  camera.zoom = Math.max(1,Math.min(z,4));
  const i = slot >> 1, n = SIDE/camera.zoom;
  const origin = (v: number) => Math.max(0,Math.min(SIDE-n,v-n/2));
  camera.x = origin(i%SIDE);
  camera.y = origin(Math.floor(i/SIDE));
  for (const b of zooms) b.setAttribute("aria-pressed",String(+b.value === camera.zoom));
}
// Fit the first few generations as a group. A seam crossing stays at 1×
// so that both halves are visible on the torus.
function fitTrace() {
  if (!run.a.history) return;
  const xs: number[] = [], ys: number[] = [];
  for (const edge of ancestry(run.a.history,slot,10).edges) {
    for (const i of [edge.peer,edge.writer,edge.owner]) {
      xs.push(i%SIDE);
      ys.push(Math.floor(i/SIDE));
    }
  }
  if (!xs.length) return;
  const width = Math.max(...xs)-Math.min(...xs), height = Math.max(...ys)-Math.min(...ys);
  const span = Math.max(width,height);
  zoom(span < 20 ? 4 : span < 44 ? 2 : 1);
  const size = SIDE/camera.zoom;
  const place = (start: number, width: number) => Math.min(SIDE-size,Math.max(0,Math.floor(start+(width-size)/2)));
  camera.x = place(Math.min(...xs),width);
  camera.y = place(Math.min(...ys),height);
}
function focus(s: number) {
  slot = s;
  if (run.a.wires.to[slot] === EMPTY && run.a.wires.to[slot^1] !== EMPTY) slot ^= 1;
}
function load(next: Run) {
  transport(false);
  run = next;
  drag = undefined;
  both.checked = false;
  seed.value = String(run.a.seed);
  mutate.checked = run.mutate;
  el("error").hidden = true;
  layout();
}
function trace(find: boolean) {
  transport(false);
  if (find) {
    const best = bestBridge(run.a,view.value === "trace" ? slot : -1);
    if (best < 0) {
      show("story","No other working bridge yet. Let the network grow and try again.");
      return;
    }
    slot = best;
  }
  view.value = "trace";
  fitTrace();
  render();
}
function chooseTool(next: typeof tool) {
  tool = next;
  tools.forEach(b => b.setAttribute("aria-pressed",String(b.value === tool)));
  for (const c of canvases) c.classList.toggle("paint",tool !== "inspect");

  layout();
}
function split() {
  if (run.b) { delete run.b; run.mode = "live"; }
  else fork(run,condition.value as Mode);
  both.checked = false;
  chooseTool(tool);
}
btn("play").onclick = () => transport(!playing && !target);
btn("step").onclick = () => { transport(false); advance(run); render(); };
btn("jump").onclick = () => transport(false,run.a.tick+1000);
btn("grow").onclick = () => transport(false,run.a.tick < 16384 ? 16384 : run.a.tick+16384);
btn("fork").onclick = btn("end").onclick = split;
function trial(n: number) {
  const pair = start(n);
  fork(pair,"lateral");
  view.value = "current";
  zoom(1);
  load(pair);
  transport(false,32768);
}
btn("trial").onclick = () => trial(73);
btn("next").onclick = () => { slot ^= 1; render(); };
btn("find").onclick = () => trace(true);
btn("trace").onclick = () => trace(false);
btn("save").onclick = () => { saved = structuredClone(run); layout(); };
btn("restore").onclick = () => { if (saved) load(structuredClone(saved)); };
btn("notes").onclick = () => { transport(false); el<HTMLDialogElement>("guide").showModal(); };
input("levels").oninput = render;
view.onchange = () => {
  if (view.value === "trace") trace(false);
  else { zoom(1); render(); }
};
condition.onchange = layout;
sideways.onchange = () => { run.edited ||= run.a.tick > 0; run.sideways = sideways.checked; layout(); };
mutate.onchange = () => { run.edited ||= run.a.tick > 0; run.mutate = mutate.checked; render(); };
el("setup").onsubmit = e => {
  e.preventDefault();
  const fresh = start(seed.valueAsNumber,mutate.checked);
  fresh.sideways = run.sideways;
  if (run.b) fork(fresh,run.mode);
  view.value = "current";
  zoom(1);
  load(fresh);
};
for (const b of zooms) b.onclick = () => { zoom(+b.value); render(); };
for (const b of tools) b.onclick = () => chooseTool(b.value as keyof typeof brushes);

canvases.forEach((c,n) => {
  const use = () => {
    const i = slot >> 1;
    if (n && both.disabled) return;
    if (tool !== "inspect") {
      run.edited = true;
      if (!n || (both.checked && !both.disabled)) edit(run.a,tool,i);
      if (run.b && (n || both.checked) && !(tool === "cut" && run.mode === "turned")) edit(run.b,tool,i);
    }
    render();
  };
  const pointAt = (e: PointerEvent) => {
    if (drag?.pointer !== e.pointerId) return;
    const rect = c.getBoundingClientRect(), size = SIDE/camera.zoom;
    const x = Math.floor((e.clientX-rect.left)*size/rect.width);
    const y = Math.floor((e.clientY-rect.top)*size/rect.height);
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const site = index(x+camera.x,y+camera.y);
    if (site === drag.site) return;
    drag.site = site;
    focus(2*site);
    use();
  };
  c.onpointerdown = e => {
    if (e.button || !e.isPrimary || (n && both.disabled)) return;
    c.setPointerCapture(e.pointerId);
    drag = { pointer:e.pointerId,site:-1 };
    pointAt(e);
  };
  c.onpointermove = pointAt;
  c.onlostpointercapture = () => { drag = undefined; };
  c.onkeydown = e => {
    const i = slot >> 1;
    let x = i % SIDE, y = Math.floor(i / SIDE);
    switch (e.key) {
      case "ArrowLeft": x--; break;
      case "ArrowRight": x++; break;
      case "ArrowUp": y--; break;
      case "ArrowDown": y++; break;
      case "+": case "=": zoom(camera.zoom*2); break;
      case "-": zoom(camera.zoom/2); break;
      case "Enter": use(); break;
      default: return;
    }
    e.preventDefault();
    if (e.key.startsWith("Arrow")) { focus(2*index(x,y)); zoom(camera.zoom); }
    render();
  };
});

function frame(time: number) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(100,time-last) : 0;
  last = time;
  if (document.hidden || (!playing && !target)) return;
  const rate = Number(select("speed").value);
  credit = Math.min(60,credit+dt*rate/1000);
  const deadline = performance.now() + (target ? 18 : 9);
  while ((target ? run.a.tick < target : credit >= 1) && performance.now() < deadline) {
    advance(run);
    if (!target) credit--;
  }
  if (target && run.a.tick >= target) {
    const find = findAfterReplay;
    transport(false);
    if (find) trace(true);
    else render();
  } else if (time-lastDraw >= (target ? 140 : 1000/Math.min(40,rate))) {
    lastDraw = time;
    render();
  }
}
window.addEventListener("error", e => {
  transport(false);
  // One kernel might already have advanced. Discard that pair rather than
  // letting Play continue from two different ticks. Keep the saved moment.
  const fresh = start(run.a.seed,run.mutate);
  fresh.sideways = run.sideways;
  el("error").hidden = false;
  show("error","Stopped and returned to tick zero. " + e.message);
  run = fresh;
  layout();
});

const compare = params.get("compare");
run.sideways = params.has("sideways");
if (compare && Object.hasOwn(conditions,compare)) fork(run,compare as Mode);
seed.value = String(run.a.seed);
chooseTool(tool);
const replay = params.has("late") ? 16384 : params.has("trace") ? 4096 : 0;
if (params.has("trial")) {
  trial(run.a.seed);
} else if (replay) {
  transport(false,replay);
  findAfterReplay = params.has("trace");
} else {
  if (!params.has("start")) {
    while (run.a.tick < 1024) advance(run);
  }
  const best = bestBridge(run.a);
  if (best >= 0) slot = best;
  transport(!matchMedia("(prefers-reduced-motion: reduce)").matches && !params.has("start"));
  render();
}
requestAnimationFrame(frame);
