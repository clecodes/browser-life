// Soft Roam 3D cohesion probe (2026-11-29): how much cells shake inside their bodies, and how far links stretch.
//
//   deno run -A --no-lock experiments/softroam/softroam3d-cohesion-probe.ts '<config overrides as JSON>' <seed>
//   e.g. '{}' 1 (the default rules) or '{"steer":true}' 1 (bodies chase as one piece)
//
// Runs the CPU reference from the default aquarium, warms up 1,500 steps, then measures steps 1,500 to 2,500. Every fifth
// step it samples:
// - jitterPerStep: RMS of each cell's one-step displacement minus its body's mean displacement (bodies of 3+ cells), units.
// - bondRms / braceRms: RMS of (length - rest length) over mother bonds and braces, units (one cell is 1,024).
// - foldOverlap: share of cells in bodies of 3+ with an unlinked cell of the same body closer than 0.9 D.
// - outOfPlane: mean thickness (sqrt of the smallest covariance eigenvalue) of bodies of 6+ cells, units.
// - cellsInBodies3: mean cells in bodies of 3+; live: live cells at the end.
// Results quoted on /softroam3d/ (seeds 1 and 2, both already looked at): default jitter 17.6 / 17.5, steer 3.8 / 4.6;
// bond RMS 48 / 49 against 10 / 12; live cells 3,387 / 3,447 against 3,592 / 3,621. Floats are fine here: this reads a
// finished state, it never feeds the simulation.
import { defaultRoam3dConfig, foundRoam3d, R3_D } from '@bl/softroam3d-ref';
const variant = JSON.parse(Deno.args[0] ?? '{}');
const seed = Number(Deno.args[1] ?? 1);
const cfg = { ...defaultRoam3dConfig(), seed, ...variant };
const w = foundRoam3d(cfg);
const c = w.cells as any;
const span = w.dims.spanXZ;
const wd = (a: number, b: number) => { let d = b - a; if (d > span / 2) d -= span; if (d < -span / 2) d += span; return d; };
const WARM = 1500, END = 2500;
w.advance(WARM);
let prev = new Map<number, [number, number, number]>();
let jSum = 0, jN = 0, bSum = 0, bN = 0, brSum = 0, brN = 0, ovl = 0, ovN = 0, thin = 0, thinN = 0, bigCells = 0, samples = 0;
for (let t = WARM; t < END; t++) {
  w.stepOnce();
  const cap = w.dims.cap;
  // body mean displacement
  const bdx = new Map<number, number[]>();
  const size = new Map<number, number>();
  for (let s = 0; s < cap; s++) if (c.alive[s]) size.set(c.root[s], (size.get(c.root[s]) ?? 0) + 1);
  const cur = new Map<number, [number, number, number]>();
  for (let s = 0; s < cap; s++) if (c.alive[s]) cur.set(c.cid[s], [c.x[s], c.y[s], c.z[s]]);
  if (t % 5 === 0) {
    samples++;
    for (let s = 0; s < cap; s++) {
      if (!c.alive[s] || (size.get(c.root[s]) ?? 0) < 3) continue;
      const p = prev.get(c.cid[s]); if (!p) continue;
      const a = bdx.get(c.root[s]) ?? [0, 0, 0, 0];
      a[0] += wd(p[0], c.x[s]); a[1] += c.y[s] - p[1]; a[2] += wd(p[2], c.z[s]); a[3]++;
      bdx.set(c.root[s], a);
    }
    for (let s = 0; s < cap; s++) {
      if (!c.alive[s]) continue;
      const sz = size.get(c.root[s]) ?? 0;
      if (sz >= 3) bigCells++;
      const m = c.mother[s];
      if (m >= 0 && c.alive[m]) { const L = Math.hypot(wd(c.x[s], c.x[m]), c.y[m] - c.y[s], wd(c.z[s], c.z[m])); bSum += (L - R3_D) ** 2; bN++; }
      for (let k = 0; k < 4; k++) { const p = c['brace' + k][s]; if (p >= 0 && c.cid[s] < c.cid[p]) { const L = Math.hypot(wd(c.x[s], c.x[p]), c.y[p] - c.y[s], wd(c.z[s], c.z[p])); brSum += (L - c['braceRest' + k][s]) ** 2; brN++; } }
      if (sz < 3) continue;
      const p = prev.get(c.cid[s]); const a = bdx.get(c.root[s]);
      if (p && a && a[3] > 0) {
        const dx = wd(p[0], c.x[s]) - a[0] / a[3], dy = c.y[s] - p[1] - a[1] / a[3], dz = wd(p[2], c.z[s]) - a[2] / a[3];
        jSum += dx * dx + dy * dy + dz * dz; jN++;
      }
    }
    // same-body unlinked overlaps (fold collisions), O(n^2) per body
    const byRoot = new Map<number, number[]>();
    for (let s = 0; s < cap; s++) if (c.alive[s] && (size.get(c.root[s]) ?? 0) >= 3) { const l = byRoot.get(c.root[s]) ?? []; l.push(s); byRoot.set(c.root[s], l); }
    for (const l of byRoot.values()) {
      for (const a of l) { ovN++; for (const b of l) { if (a === b) continue; const linked = c.mother[a] === b || c.mother[b] === a || [0,1,2,3].some((k) => c['brace' + k][a] === b); if (linked) continue; const d = Math.hypot(wd(c.x[a], c.x[b]), c.y[b] - c.y[a], wd(c.z[a], c.z[b])); if (d < R3_D * 0.9) { ovl++; break; } } }
      // thickness: for plates/blocks, rms distance from best-fit plane ~ use smallest-eigen via power iteration on covariance
      if (l.length >= 6) {
        let mx = 0, my = 0, mz = 0; const x0 = c.x[l[0]], z0 = c.z[l[0]];
        const P = l.map((s: number) => [wd(x0, c.x[s]), c.y[s], wd(z0, c.z[s])]);
        for (const q of P) { mx += q[0]; my += q[1]; mz += q[2]; } mx /= P.length; my /= P.length; mz /= P.length;
        const C = [[0,0,0],[0,0,0],[0,0,0]];
        for (const q of P) { const v = [q[0]-mx, q[1]-my, q[2]-mz]; for (let i=0;i<3;i++) for (let j=0;j<3;j++) C[i][j] += v[i]*v[j]/P.length; }
        // smallest eigenvalue via characteristic eq (symmetric 3x3)
        const p1 = C[0][1]**2 + C[0][2]**2 + C[1][2]**2; const q = (C[0][0]+C[1][1]+C[2][2])/3;
        const p2 = (C[0][0]-q)**2 + (C[1][1]-q)**2 + (C[2][2]-q)**2 + 2*p1; const pp = Math.sqrt(p2/6) || 1;
        const B = C.map((r, i) => r.map((v, j) => (v - (i===j?q:0))/pp));
        const detB = B[0][0]*(B[1][1]*B[2][2]-B[1][2]*B[2][1]) - B[0][1]*(B[1][0]*B[2][2]-B[1][2]*B[2][0]) + B[0][2]*(B[1][0]*B[2][1]-B[1][1]*B[2][0]);
        const r = Math.max(-1, Math.min(1, detB/2)); const phi = Math.acos(r)/3;
        const eMin = q + 2*pp*Math.cos(phi + 2*Math.PI/3);
        thin += Math.sqrt(Math.max(0, eMin)); thinN++;
      }
    }
  }
  prev = cur;
}
const census = (w as any).census?.();
console.log(JSON.stringify({ variant, seed, jitterPerStep: +(Math.sqrt(jSum / jN)).toFixed(1), bondRms: +Math.sqrt(bSum / bN).toFixed(0), braceRms: +Math.sqrt(brSum / Math.max(1, brN)).toFixed(0), foldOverlap: +(ovl / Math.max(1, ovN)).toFixed(3), outOfPlane: +(thin / Math.max(1, thinN)).toFixed(0), cellsInBodies3: Math.round(bigCells / samples), live: census?.live ?? census?.cells }));
