/**
 * What the skins are made of at the end of a saved run, and how plain the ground is.
 *
 *   deno run -A --no-lock experiments/hideout/plain.ts <run.json> [<run.json> ...]
 *
 * For each run's last snapshot: how many living animals wear a skin of one grey only, the share of each grey in all
 * skin pixels, and, per band, the share of each grey in the ground and how many of every 1,000 ground 5 by 5 scraps
 * are one grey all over. No simulation is run.
 */
import { HideoutWorld, kindAt, PLAIN } from '../../apps/lab/src/hideout/kernel.ts';

const CLEAR = 4;
for (const path of Deno.args) {
  const run = JSON.parse(await Deno.readTextFile(path));
  const w = HideoutWorld.restore(run.snapshots.at(-1));
  // The readout is per band. A plain ground has none, and its numbers would come out empty with no warning.
  if (w.layout === PLAIN) throw new Error(`${path}: its last snapshot is on the plain ground; this readout needs the three bands`);
  const { width, height } = w.cfg;
  const greys = [0, 0, 0, 0];
  let alive = 0, plain = 0;
  const plainOf = [0, 0, 0, 0];
  for (const a of w.slots) {
    if (!a) continue;
    alive++;
    const seen = new Set<number>();
    for (const v of a.skin) if (v !== CLEAR) { greys[v]++; seen.add(v); }
    if (seen.size === 1) { plain++; plainOf[[...seen][0]]++; }
  }
  const all = greys.reduce((n, v) => n + v, 0);
  console.log(`${path}: ${alive} alive, ${plain} wear one grey only (by grey ${plainOf.join(', ')}); skin pixels by grey, of 1,000: ${greys.map((g) => Math.round(1000 * g / all)).join(', ')}`);
  // Per band, for animals whose whole patch lies inside it: plain skins by grey, other skins, and the middle skin area.
  for (let b = 0; b < 3; b++) {
    const plainBy = [0, 0, 0, 0], bandGreys = [0, 0, 0, 0], areas: number[] = [];
    let other = 0;
    for (const an of w.slots) {
      if (!an || kindAt(w.cfg, w.layout, an.x) !== b || kindAt(w.cfg, w.layout, an.x + 23) !== b) continue;
      const seen = new Set<number>();
      for (const v of an.skin) if (v !== CLEAR) { seen.add(v); bandGreys[v]++; }
      if (seen.size === 1) plainBy[[...seen][0]]++; else other++;
      areas.push(an.area);
    }
    areas.sort((x, y) => x - y);
    console.log(`  band ${b}: ${areas.length} animals wholly inside; plain by grey ${plainBy.join(', ')}; not plain ${other}; middle skin area ${areas[areas.length >> 1] ?? 'none'}, least ${areas[0] ?? 'none'}, under 300: ${areas.filter((v) => v < 300).length}; skin pixels by grey, of 1,000: ${bandGreys.map((g) => Math.round(1000 * g / Math.max(1, bandGreys.reduce((n, v) => n + v, 0)))).join(', ')}`);
  }
  for (let b = 0; b < 3; b++) {
    const share = [0, 0, 0, 0];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (kindAt(w.cfg, w.layout, x) === b) share[w.ground[y * width + x]]++;
    const n = share.reduce((s, v) => s + v, 0);
    let scraps = 0, flat = 0;
    const flatOf = [0, 0, 0, 0];
    for (let y = 0; y + 5 <= height; y++) for (let x = 0; x + 5 <= width; x++) {
      // Only scraps that lie wholly inside this band.
      if (kindAt(w.cfg, w.layout, x) !== b || kindAt(w.cfg, w.layout, x + 4) !== b) continue;
      scraps++;
      const v = w.ground[y * width + x];
      let same = true;
      for (let j = 0; j < 5 && same; j++) for (let i = 0; i < 5; i++) if (w.ground[(y + j) * width + x + i] !== v) { same = false; break; }
      if (same) { flat++; flatOf[v]++; }
    }
    console.log(`  band ${b}: ground by grey, of 1,000: ${share.map((g) => Math.round(1000 * g / n)).join(', ')}; scraps of one grey, of 1,000: ${Math.round(1000 * flat / scraps)} (by grey ${flatOf.map((g) => Math.round(1000 * g / scraps)).join(', ')})`);
  }
}
