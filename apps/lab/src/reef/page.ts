import './style.css';
import { ReefWorld, defaultReefConfig, type ReefConfig } from './model.ts';
import { observeBodies, observeMatter, observeNiches } from './observe.ts';
import { renderReef, type ReefViewMode } from './render.ts';

type RegimeId =
  | 'FULL'
  | 'NO_SHADOW'
  | 'NO_GRAVITY'
  | 'NO_BONDS'
  | 'GRAZE_FULL'
  | 'SWIM_NO_GRAZE'
  | 'GRAZE_NO_SWIM';

const REGIMES: Record<RegimeId, Partial<ReefConfig>> = {
  FULL: { shadows: true, gravity: true, bonds: true, grazing: false, swimming: false },
  NO_SHADOW: { shadows: false, gravity: true, bonds: true, grazing: false, swimming: false },
  NO_GRAVITY: { shadows: true, gravity: false, bonds: true, grazing: false, swimming: false },
  NO_BONDS: { shadows: true, gravity: true, bonds: false, grazing: false, swimming: false },
  GRAZE_FULL: { shadows: true, gravity: true, bonds: true, grazing: true, swimming: true },
  SWIM_NO_GRAZE: { shadows: true, gravity: true, bonds: true, grazing: false, swimming: true },
  GRAZE_NO_SWIM: { shadows: true, gravity: true, bonds: true, grazing: true, swimming: false },
};

const canvas = document.getElementById('world') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const playBtn = document.getElementById('play') as HTMLButtonElement;
const stepBtn = document.getElementById('step') as HTMLButtonElement;
const resetBtn = document.getElementById('reset') as HTMLButtonElement;
const regimeSel = document.getElementById('regime') as HTMLSelectElement;
const viewSel = document.getElementById('view') as HTMLSelectElement;
const paceSel = document.getElementById('pace') as HTMLSelectElement;
const seedInput = document.getElementById('seed') as HTMLInputElement;
const statsEl = document.getElementById('stats') as HTMLElement;
const inspectorEl = document.getElementById('inspector') as HTMLElement;
const matterBadge = document.getElementById('matter-badge') as HTMLElement;

let world: ReefWorld;
let playing = false;
let selectedCellId: number | null = null;
let rafId = 0;

function createWorld(): void {
  const regime = (regimeSel.value as RegimeId) || 'FULL';
  const seed = Math.max(1, Math.floor(Number(seedInput.value) || 1));
  world = new ReefWorld(
    defaultReefConfig({
      gw: 40,
      gh: 20,
      seed,
      ...REGIMES[regime],
    }),
  );
  world.seedDefaultFounders(24);
  selectedCellId = null;
  drawAndReport();
}

function drawAndReport(): void {
  const mode = (viewSel.value as ReefViewMode) || 'traits';
  renderReef(ctx, world, mode, selectedCellId);

  const m = observeMatter(world);
  const b = observeBodies(world);
  const n = observeNiches(world);

  matterBadge.textContent = `Matter: ${m.total} (residual ${m.residual})`;
  matterBadge.dataset.ok = m.residual === 0 ? 'true' : 'false';

  statsEl.innerHTML = [
    `<div><span>Step</span><strong>${world.stepCount.toLocaleString()}</strong></div>`,
    `<div><span>Cells / Bonds</span><strong>${n.cells} / ${n.bonds}</strong></div>`,
    `<div><span>Multicellular</span><strong>${(b.multicellCellShare * 100).toFixed(1)}% (max ${b.maxBodySize})</strong></div>`,
    `<div><span>Canopy 90% H</span><strong>${b.canopyHeight90.toFixed(1)} / ${world.height}</strong></div>`,
    `<div><span>Vert diff (Pig / Anc / Dig)</span><strong>${b.diffPigment >= 0 ? '+' : ''}${b.diffPigment.toFixed(3)} / ${b.diffAnchor >= 0 ? '+' : ''}${b.diffAnchor.toFixed(3)} / ${b.diffDigest >= 0 ? '+' : ''}${b.diffDigest.toFixed(3)}</strong></div>`,
    `<div><span>Roles (Ph/Gr/Det/Mix)</span><strong>${(n.phototrophShare * 100).toFixed(0)}% / ${(n.grazerShare * 100).toFixed(0)}% / ${(n.detritivoreShare * 100).toFixed(0)}% / ${(n.mixotrophShare * 100).toFixed(0)}%</strong></div>`,
    `<div><span>Mean traits (Pig/Arm/Dig/Con)</span><strong>${n.meanPigment.toFixed(2)} / ${n.meanArmor.toFixed(2)} / ${n.meanDigest.toFixed(2)} / ${n.meanContract.toFixed(2)}</strong></div>`,
    `<div><span>Grazed mass / Speed</span><strong>${n.totalMassGrazed.toLocaleString()} / ${n.meanSpeed.toFixed(2)}</strong></div>`,
    `<div><span>Pools (Nut / Det / Bio)</span><strong>${m.nut} / ${m.det} / ${m.cellMass + m.cellNut}</strong></div>`,
  ].join('');

  if (selectedCellId !== null) {
    const c = world.cells.find((x) => x.id === selectedCellId);
    if (!c) {
      inspectorEl.textContent = 'Selected cell died. Click another cell to inspect.';
    } else {
      const totE = c.photoEarned + c.detEarned;
      const pPct = totE > 1e-6 ? ((c.photoEarned / totE) * 100).toFixed(0) : '0';
      inspectorEl.textContent =
        `Cell #${c.id} (founder ${c.founderId}, lineage ${c.lineageId}, age ${c.age}) · ` +
        `y=${c.y.toFixed(1)} light=${c.light.toFixed(2)} · ` +
        `mass=${c.mass} nut=${c.nut} E=${c.energy.toFixed(1)} bonds=${c.bondCount} · ` +
        `pig=${c.pigment.toFixed(2)} arm=${c.armor.toFixed(2)} dig=${c.digest.toFixed(2)} anc=${c.anchor.toFixed(2)} bndK=${c.bondKeep.toFixed(2)} · ` +
        `photo=${pPct}%`;
    }
  } else {
    inspectorEl.textContent = 'Click any cell to inspect its local light, traits, bonds, and energy source.';
  }
}

function tick(): void {
  if (!playing) return;
  const pace = Number(paceSel.value) || 4;
  if (pace === 0) {
    const deadline = performance.now() + 12;
    while (performance.now() < deadline) world.stepN(2);
  } else {
    world.stepN(pace);
  }
  drawAndReport();
  rafId = requestAnimationFrame(tick);
}

playBtn.addEventListener('click', () => {
  playing = !playing;
  playBtn.textContent = playing ? 'Pause' : 'Play';
  if (playing) rafId = requestAnimationFrame(tick);
  else cancelAnimationFrame(rafId);
});

stepBtn.addEventListener('click', () => {
  world.step();
  drawAndReport();
});

resetBtn.addEventListener('click', () => {
  createWorld();
});

regimeSel.addEventListener('change', () => createWorld());
seedInput.addEventListener('change', () => createWorld());
viewSel.addEventListener('change', () => drawAndReport());

canvas.addEventListener('click', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const wx = ((ev.clientX - rect.left) / rect.width) * world.width;
  const wy = ((ev.clientY - rect.top) / rect.height) * world.height;
  let bestId: number | null = null;
  let bestD2 = (world.config.cellRadius * 3) ** 2;
  for (const c of world.cells) {
    const dx = c.x - wx;
    const dy = c.y - wy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestId = c.id;
    }
  }
  selectedCellId = bestId;
  drawAndReport();
});

createWorld();
