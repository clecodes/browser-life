/**
 * /tissue/ (dev-only, not linked): the tissue world as a watched probe, two jars in lockstep. Left, the world as built
 * (route-2 dials, mortar on); right, the same seed with one layer removed (default: no mortar). Each jar steps in its own
 * worker. Not a gate run: the cells gate was not passed and mortar is a probe, not a gated rung. Flow and erosion do not exist.
 */
import "../chrome.css";
import "./style.css";
import "../theme-core.ts";
import type { Arm, FromWorker, Live, ToWorker } from "./worker.ts";
import type { TissueView } from "./view.ts";
import dialsFile from "../../../../docs/tissue-2026-12-08/DIALS.json";
import mortarDialsFile from "../../../../docs/tissue-2026-12-08/DIALS-pass3-mortar.json";
import statusFile from "./status.json";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

type Rung =
  | { id: string; name: string; built: false }
  | { id: string; name: string; built: true; gate: { ran: boolean; pass: boolean; verdict: string; label: string; seeds: { seed: number; divisions: number; failed: string[] }[] }; gate2: { ran: boolean; reason: string } }
  | { id: string; name: string; built: true; probe: true; note: string };
interface Status { rungs: Rung[]; layers: { id: string; built: boolean }[] }
const status = statusFile as Status;
const dialsText = (f: Record<string, unknown>) => Object.entries(f).filter(([, v]) => typeof v === "number").map(([k, v]) => `${k} ${v}`).join(", ");

/** Every layer that could be switched off, one plain sentence each: what is removed, what to look for. Only built ones are enabled. */
const LAYERS: { id: string; arm?: Arm; label: string; title: string; why: string }[] = [
  { id: "mortar", arm: "noMortar", label: "No mortar", title: "The same seed, with no mortar.",
    why: "Removes the dark mineral grit that sets in the gaps between cells. Look for the two jars to differ only in the dark specks and threads: if the right jar still has the same round cells touching, parting and fusing, then mortar is not what holds them (or fails to hold them)." },
  { id: "food", arm: "noFood", label: "No food", title: "The same seed, with no food.",
    why: "Removes the light that turns waste into food, so nothing new can be made. Look for the right jar to empty: the cells starve and dissolve while the left jar keeps its cells." },
  { id: "repulsion", arm: "noRepulsion", label: "No core repulsion", title: "The same seed, with no core repulsion (the chain-beading base).",
    why: "Switches off the push that keeps the cores of one droplet apart from each other's, which is what makes a colony of separate round cells. Look for the right jar to turn into long chains and worms of beads, and for the left jar to stay rounder." },
  { id: "flow", label: "No flow", title: "", why: "Would stop the water being pushed through the mortar, so nothing would be carried along channels. Not built: the flow rung does not exist." },
  { id: "erosion", label: "No erosion", title: "", why: "Would stop the flow wearing mortar away, so channels could not open and mortar could never be removed. Not built: the erosion rung does not exist." },
];
const builtLayer = (id: string) => status.layers.find((l) => l.id === id)?.built === true;
const ABLATIONS = LAYERS.filter((l) => l.arm && builtLayer(l.id)) as (typeof LAYERS[number] & { arm: Arm })[];

interface Pane {
  worker: Worker;
  ctx: CanvasRenderingContext2D;
  info: HTMLElement;
  live: Live | null;
  dead: boolean;
}

function makePane(canvas: string, info: string): Pane {
  return { worker: new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }), ctx: $<HTMLCanvasElement>(canvas).getContext("2d")!, info: $(info), live: null, dead: false };
}
const left = makePane("left", "left-info");
let right = makePane("right", "right-info");
const panes = () => [left, right];

let gen = 0;
let reqId = 0;
let playing = true;
let arm: Arm = ABLATIONS.find((a) => a.arm === "noMortar")?.arm ?? ABLATIONS[0].arm;
let waiting = 0;
let stepsPerFrame = 25;
let rateT0 = performance.now(), rateSteps = 0;
const playBtn = $<HTMLButtonElement>("play"), errEl = $("error");
const seedEl = $<HTMLInputElement>("seed"), speedEl = $<HTMLSelectElement>("speed");
const view = (): TissueView => (document.querySelector<HTMLInputElement>("input[name=view]:checked")?.value as TissueView) ?? "phases";

// ---- one-line status: which rungs passed and which failed, from status.json (written by tools/tissue.ts status) ----
function statusLine(): string {
  const parts: string[] = [];
  for (const r of status.rungs) {
    if (!r.built) continue;
    if ("probe" in r) { parts.push(`Mortar and clusters is a watched probe, not a gated rung. ${r.note}`); continue; }
    const g = r.gate;
    const fails = g.seeds.map((x) => `seed ${x.seed}: ${x.failed.join(", ") || "none"}`).join("; ");
    parts.push(`The cells gate was not passed: it ${g.ran ? (g.pass ? "passed" : "failed") : "was not run"} (criteria failed per ${fails}), and the second gate was withheld, because the divisions found were budding and bridge-breaking, not one cell pinching in two`);
  }
  parts.push("Flow and erosion are not built");
  return parts.join(". ") + ".";
}
$("verdict").textContent = statusLine();
$("dials-line").textContent = `Dials in use, read from docs/tissue-2026-12-08/DIALS.json (the route-2 colony dials): ${dialsText(dialsFile)}. Mortar dials, from DIALS-pass3-mortar.json: ${dialsText(mortarDialsFile)}. These are working dials chosen on tuning seeds 11 to 13, not frozen for a gate.`;

// ---- ablation control: radio buttons with a sentence each; unbuilt layers listed with their sentence, not offered ----
const abBox = $("ablations");
for (const a of ABLATIONS) {
  const l = document.createElement("label");
  const r = document.createElement("input");
  r.type = "radio"; r.name = "ablation"; r.value = a.arm; r.checked = a.arm === arm;
  l.append(r, " " + a.label);
  abBox.append(l);
}
for (const l of LAYERS.filter((x) => !builtLayer(x.id))) {
  const li = document.createElement("li");
  li.textContent = `${l.label} (not offered): ${l.why}`;
  $("ablation-unbuilt").append(li);
}
function describeAblation(): void {
  const a = ABLATIONS.find((x) => x.arm === arm)!;
  $("ablation-why").textContent = a.why;
  $("right-title").textContent = a.title;
  $("right-col").textContent = "Right: " + a.label.toLowerCase();
}
describeAblation();

// ---- views: phases (default), food and waste; flow speed and pressure need the vessels rung, which was not built ----
const vBox = $("views");
for (const [v, label, on] of [["phases", "phases", true], ["solute", "food and waste", true]] as const) {
  const l = document.createElement("label");
  const r = document.createElement("input");
  r.type = "radio"; r.name = "view"; r.value = v; r.checked = v === "phases"; r.disabled = !on;
  l.append(r, " " + label);
  vBox.append(l);
}
{
  const l = document.createElement("label");
  const r = document.createElement("input");
  r.type = "radio"; r.name = "view"; r.value = "flow"; r.disabled = true;
  l.append(r, " flow speed and pressure (not built)");
  vBox.append(l);
}
$("view-why").textContent = "Phases shows what each site holds, with mortar in near-black violet. Food and waste tints the water green where there is food and pink where there is waste: look for the food running out around cells. Flow speed and pressure need the vessels rung, which was not built, so that choice is switched off.";

function fmt(n: number, d = 2): string { return n.toFixed(d); }
function paint(p: Pane, pixels: Uint8Array): void {
  const img = p.ctx.createImageData(512, 512);
  const d = img.data;
  for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) { d[j] = pixels[i]; d[j + 1] = pixels[i + 1]; d[j + 2] = pixels[i + 2]; d[j + 3] = 255; }
  p.ctx.putImageData(img, 0, 0);
}
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const ROWS: { key: string; label: string; get: (l: Live) => string }[] = [
  { key: "shell", label: "cells (shelled droplets)", get: (l) => String(l.summary.shell) },
  { key: "nuc", label: "nuclei (core lumps of 3+ sites inside a cell)", get: (l) => String(l.nuclei) },
  { key: "multi", label: "cells holding 2 or more nuclei", get: (l) => (l.summary.shell ? `${l.multiNuclei} of ${l.summary.shell}` : "none") },
  { key: "clu", label: "clusters of 3 or more cells bonded by mortar", get: (l) => `${l.clusters3}${l.matFlag ? " (one is a mat)" : ""}` },
  { key: "lum", label: "lumens (persistent mortar-closed holes)", get: (l) => String(l.lumens) },
  { key: "ent", label: "entombed cells (ringed by mortar)", get: (l) => pct(l.entombedFrac) },
  { key: "mf", label: "mortar share of all matter (limit 15%)", get: (l) => pct(l.mFrac) },
  { key: "div", label: "divisions so far (the cells gate wanted 6 by step 12,000)", get: (l) => String(l.divisions) },
  { key: "mer", label: "merges so far (net)", get: (l) => String(l.merges) },
  { key: "wrap", label: "how fully the shell wraps the core (cells gate: 0.8)", get: (l) => (l.summary.shell ? fmt(l.summary.wrapMean) : "no cells") },
  { key: "food", label: "food in the water / waste in the water (units)", get: (l) => `${l.summary.F} / ${l.summary.A}` },
  { key: "res", label: "matter residual, worst so far (must be 0)", get: (l) => (l.maxAbsResidual === 0 && l.siteOk ? "0" : `${l.maxAbsResidual}${l.siteOk ? "" : " (site limit broken)"}`) },
];
for (const r of ROWS) {
  const tr = document.createElement("tr");
  const th = document.createElement("th"); th.textContent = r.label;
  const l = document.createElement("td"); l.id = `m-l-${r.key}`;
  const rr = document.createElement("td"); rr.id = `m-r-${r.key}`;
  tr.append(th, l, rr);
  $("measure-rows").append(tr);
}
function readout(side: "l" | "r", live: Live): void {
  for (const r of ROWS) $(`m-${side}-${r.key}`).textContent = r.get(live);
}

function start(): void {
  gen++;
  waiting = 0;
  errEl.textContent = "";
  const seed = Math.max(1, Math.floor(Number(seedEl.value)) || 1);
  for (const [p, a] of [[left, "full"], [right, arm]] as const) {
    const m: ToWorker = { type: "init", seed, arm: a };
    p.worker.postMessage(m);
  }
  rateT0 = performance.now(); rateSteps = 0;
  $("step-count").textContent = "0";
  requestRound();
}

function wire(p: Pane, side: "l" | "r"): void {
  p.worker.onmessage = (e: MessageEvent<FromWorker>) => {
    const m = e.data;
    if (m.type === "error") { errEl.textContent = "The world stopped: " + m.message; playing = false; playBtn.textContent = "Play"; return; }
    if (m.type !== "frame") return;
    if (m.id !== reqId) return;
    paint(p, m.pixels);
    p.live = m.live;
    readout(side, m.live);
    p.info.textContent = `step ${m.step}`;
    if (--waiting === 0) roundDone(m.step);
  };
  p.worker.onerror = (e) => { errEl.textContent = "A world could not start: " + (e.message || "worker error"); p.dead = true; };
}
wire(left, "l");
wire(right, "r");

function roundDone(step: number): void {
  $("step-count").textContent = String(step);
  rateSteps += stepsPerFrame;
  const now = performance.now();
  if (now - rateT0 > 1000) { $("rate").textContent = String(Math.round((rateSteps * 1000) / (now - rateT0))); rateT0 = now; rateSteps = 0; }
  if (playing) requestAnimationFrame(requestRound);
}
function requestRound(): void {
  if (waiting > 0 || left.dead || right.dead) return;
  reqId++;
  waiting = 2;
  for (const p of panes()) p.worker.postMessage({ type: "run", id: reqId, steps: stepsPerFrame, view: view() } satisfies ToWorker);
}

playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? "Pause" : "Play"; if (playing) requestRound(); };
$("restart").onclick = () => { start(); };
seedEl.onchange = () => { start(); };
speedEl.onchange = () => { stepsPerFrame = Number(speedEl.value); };
for (const r of document.querySelectorAll<HTMLInputElement>("input[name=ablation]")) r.onchange = () => { arm = r.value as Arm; describeAblation(); start(); };
for (const r of document.querySelectorAll<HTMLInputElement>("input[name=view]")) r.onchange = () => { if (!playing) { reqId++; waiting = 2; for (const p of panes()) p.worker.postMessage({ type: "run", id: reqId, steps: 0, view: view() } satisfies ToWorker); } };

stepsPerFrame = Number(speedEl.value);
(window as unknown as { __tissue: unknown }).__tissue = { left, get right() { return right; } };
start();
