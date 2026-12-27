/**
 * The note's table, made from the files look.ts wrote, so no number is copied by hand.
 *
 *   deno run -A --no-lock experiments/longshot/table.ts [seeds, default 1,2,3,4]
 */
const dir = new URL('../../runs/ideas-2026-12-24/longshot/', import.meta.url).pathname;
const seeds = (Deno.args[0] ?? '1,2,3,4').split(',').map(Number);

interface End { program: string; outline: string; cells: number; motors: number }
interface Readout {
  links: number; programChanges: number; sameAsMother: number; compared: number; distinct: number;
  grown: { same: number; compared: number; distinct: number; known: number };
  founder: End; descendant: End; founderToDescendant: number;
  stills: string[]; order: { score: number; chance: number; distinct: number }; sideLines: number; sideLinesEnded: number;
}
interface Look { extinct?: boolean; settings: { steps: number }; readout: Readout; framesPerLink: number; extent: [number, number]; census: { bodies: number; births: number }; checks: { fingerprintsCompared: number; finalFingerprint: string } }

const read = (name: string): Look | null => { try { return JSON.parse(Deno.readTextFileSync(`${dir}${name}.json`)); } catch { return null; } };
const end = (e: End) => `\`${e.program}\`, ${e.cells} cells${e.motors ? `, ${e.motors} motor${e.motors > 1 ? 's' : ''}` : ''}`;
/** An outline as rows of text: # plain cell, m motor, n nose motor. */
const picture = (outline: string): string[] => {
  const cells = outline.split(' ').map((s) => { const m = /^(-?\d+),(-?\d+)(.)$/.exec(s)!; return { x: Number(m[1]), y: Number(m[2]), k: m[3]! }; });
  const w = Math.max(...cells.map((c) => c.x)) + 1, h = Math.max(...cells.map((c) => c.y)) + 1;
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => { const c = cells.find((q) => q.x === x && q.y === y); return c ? (c.k === 'p' ? '#' : c.k) : '.'; }).join(''));
};

console.log('| Seed | Arm | Bodies on the line | Last body (the founder is `<PPPP`, 5 cells) | Cells that differ from the founder | Same look as its mother | Different looks on the line | Stills ordered by machine (chance) | Side lines that ended |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const seed of seeds) for (const [arm, name] of [['film', `seed-${seed}`], ['control', `control-seed-${seed}`]] as const) {
  const d = read(name);
  if (!d) { console.log(`| ${seed} | ${arm} | not run | | | | | | |`); continue; }
  if (d.extinct) { console.log(`| ${seed} | ${arm} | world empty at the end | | | | | | |`); continue; }
  const r = d.readout;
  console.log(`| ${seed} | ${arm} | ${r.links} | ${end(r.descendant)} | ${r.founderToDescendant} | ${r.sameAsMother} of ${r.compared} | ${r.distinct} | ${r.order.score.toFixed(2)} (${r.order.chance.toFixed(2)}) | ${r.sideLinesEnded} of ${r.sideLines} |`);
}

console.log('\nDetail, not for the table:');
for (const seed of seeds) for (const name of [`seed-${seed}`, `control-seed-${seed}`]) {
  const d = read(name);
  if (!d || d.extinct) continue;
  const r = d.readout;
  console.log(`\n${name}: ${d.settings.steps} steps, ${d.census.bodies} alive, ${d.census.births} births; ${d.framesPerLink} frames a body; body at most ${d.extent[0]} across and ${d.extent[1]} down; ${d.checks.fingerprintsCompared} fingerprints equal (${d.checks.finalFingerprint})`);
  console.log(`  founder ${end(r.founder)}; programs that differ from the mother's ${r.programChanges}; host's grown outlines same as mother's ${r.grown.same} of ${r.grown.compared}, ${r.grown.distinct} different among ${r.grown.known}`);
  console.log(`  the ${r.stills.length} stills, in true order (${r.order.distinct} different):`);
  const pics = r.stills.map(picture), rows = Math.max(...pics.map((p) => p.length));
  for (let y = 0; y < rows; y++) console.log('    ' + pics.map((p) => (p[y] ?? '').padEnd(Math.max(...p.map((q) => q.length)) + 2)).join(''));
}
