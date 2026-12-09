import { BaffleWorld, COMB_COLLECTOR, COMB_NEIGHBOR, CUP_COLLECTOR, CUP_NEIGHBOR, GAP_SITE, WIDTH } from "./kernel.ts";
import type { PresetId } from "./kernel.ts";
import { presets } from "./presets.ts";
import { FRAME_HEIGHT, FRAME_SCALE, FRAME_WIDTH, SECTION_ROW, renderFrame, sectionLine } from "./view.ts";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

const pickPreset = element<HTMLSelectElement>("preset");
const seedField = element<HTMLInputElement>("seed");
const speed = element<HTMLSelectElement>("speed");
const play = element<HTMLButtonElement>("play");
const restart = element<HTMLButtonElement>("restart");
const assay = element<HTMLElement>("assay");
const assayDetails = element<HTMLElement>("assay-details");
const gapFlux = element<HTMLElement>("gap-flux");
const assayCrops: [number, HTMLCanvasElement][] = [
  [SECTION_ROW, element<HTMLCanvasElement>("cup-detail")],
  [66, element<HTMLCanvasElement>("comb-detail")],
];
const assayViews = assayCrops.map(([row, canvas]) => {
  canvas.width = 39 * FRAME_SCALE;
  canvas.height = 22 * FRAME_SCALE;
  return { row, canvas, context: canvas.getContext("2d", { alpha: false })! };
});
const gap = element<HTMLButtonElement>("gap");
const flat = element<HTMLInputElement>("flat");
const stage = element<HTMLCanvasElement>("stream");
const section = element<HTMLCanvasElement>("section");
const description = element<HTMLElement>("description");
const matter = element<HTMLElement>("matter");
const headLeft = element<HTMLElement>("head-left");
const headRight = element<HTMLElement>("head-right");
const direction = element<HTMLElement>("direction");
const step = element<HTMLElement>("step");
const living = element<HTMLElement>("living");
const generation = element<HTMLElement>("generation");
const fractures = element<HTMLElement>("fractures");
const intake = [
  [CUP_COLLECTOR, element("cup-intake")],
  [CUP_NEIGHBOR, element("cup-neighbor")],
  [COMB_COLLECTOR, element("comb-intake")],
  [COMB_NEIGHBOR, element("comb-neighbor")],
] as const;

for (const [id, preset] of Object.entries(presets)) pickPreset.add(new Option(preset.name, id));
stage.width = FRAME_WIDTH;
stage.height = FRAME_HEIGHT;
section.width = WIDTH;
section.height = 100;
const ctx = stage.getContext("2d", { alpha: false })!;
const stripContext = section.getContext("2d", { alpha: false })!;
const frame = ctx.createImageData(stage.width, stage.height);
const numbers = new Intl.NumberFormat();
let world: BaffleWorld;
let playing = true;
let lastFrame = 0;
let backlog = 0;

function appendSection(): void {
  stripContext.drawImage(section, 0, 1, WIDTH, section.height - 1, 0, 0, WIDTH, section.height - 1);
  stripContext.putImageData(new ImageData(sectionLine(world, SECTION_ROW), WIDTH), 0, section.height - 1);
}

function draw(time: number): void {
  renderFrame(world, time, frame.data);
  ctx.putImageData(frame, 0, 0);
  const residual = world.matterResidual();
  matter.textContent = residual ? numbers.format(residual) : "balanced";
  matter.toggleAttribute("data-unbalanced", residual !== 0);
  const east = world.flow.direction > 0;
  headLeft.textContent = east ? "Upstream" : "Downstream";
  headRight.textContent = east ? "Downstream" : "Upstream";
  direction.textContent = east ? "Current →" : "← Current";
  step.textContent = numbers.format(world.step);
  living.textContent = numbers.format(world.active.length);
  generation.textContent = numbers.format(world.maximumDepth);
  fractures.textContent = numbers.format(world.fractures);
  if (world.preset === "assay") {
    gap.textContent = world.gapOpen ? "Close cup gap" : "Open cup gap";
    gapFlux.textContent = numbers.format(world.flow.fluxX[GAP_SITE]);
    for (const { row, canvas, context } of assayViews) {
      context.drawImage(stage, 42 * FRAME_SCALE, (row - 11) * FRAME_SCALE, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    }
    for (const [site, display] of intake) display.textContent = numbers.format(world.intake[site]);
  }
}

function reset(gapOpen = true): void {
  const preset = pickPreset.value as PresetId;
  const seed = Math.min(0xffffffff, Math.max(0, Math.trunc(seedField.valueAsNumber || 0)));
  seedField.value = String(seed);
  world = new BaffleWorld({ preset, seed, uniform: preset === "assay" ? flat.checked : undefined, gapOpen });
  description.textContent = presets[preset].description;
  assay.hidden = preset !== "assay";
  assayDetails.hidden = preset !== "assay";
  backlog = 0;
  stripContext.fillStyle = "#0a1119";
  stripContext.fillRect(0, 0, WIDTH, section.height);
  appendSection();
  draw(0);
}

play.onclick = () => {
  playing = !playing;
  play.textContent = playing ? "Pause" : "Play";
  backlog = 0;
};
gap.onclick = () => {
  world.toggleGap();
  appendSection();
  draw(lastFrame / 16);
};
restart.onclick = () => reset();
pickPreset.onchange = () => reset();
seedField.onchange = () => reset();
flat.onchange = () => reset(world.gapOpen);
speed.onchange = () => { backlog = 0; };

function animate(time: number): void {
  const elapsed = Math.min(60, time - lastFrame);
  lastFrame = time;
  if (playing) {
    const rate = Number(speed.value);
    backlog = rate > 0 ? Math.min(24, backlog + elapsed * rate / 1000) : 64;
    const deadline = performance.now() + 9;
    while (backlog >= 1 && performance.now() < deadline) {
      world.tick();
      if (world.step % 8 === 0) appendSection();
      backlog--;
    }
    draw(time / 16);
  }
  requestAnimationFrame(animate);
}

reset();
requestAnimationFrame(animate);
