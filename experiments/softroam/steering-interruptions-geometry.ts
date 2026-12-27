/** Vary the sub-tile start around the earlier strip assay, without altering the evolved controller. */
import { writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { observe } from './steering-interruptions-swim.ts';
import { mute } from './steering-interruptions.ts';
import { examples } from './steering-interruptions-contest.ts';

export function positions(parent: number[], daughter: number[]) {
  const modes = [(n: number[]) => n, (n: number[]) => mute(n, 0), (n: number[]) => mute(n, 1)];
  return modes.map((edit, mode) => {
    let seen = 0, more = 0, same = 0, fewer = 0, stronger = 0, equal = 0, weaker = 0;
    for (let y = -480; y < 512; y += 64) {
      for (let x = -480; x < 512; x += 64) {
        const a = observe(edit(parent), -1, 4, false, x, y), b = observe(edit(daughter), -1, 4, false, x, y);
        if (!a.frames[0].left) continue;
        seen++;
        const reads = (r: typeof a) => r.frames.filter((f) => f.left > 0).length;
        const diff = reads(b) - reads(a);
        if (diff > 0) more++;
        else if (diff === 0) same++;
        else fewer++;
        if (b.turn < a.turn) stronger++;
        else if (a.turn === b.turn) equal++;
        else weaker++;
      }
    }
    return { mode, seen, more, same, fewer, stronger, equal, weaker };
  });
}
if (import.meta.main) {
  const dir = argv[2], { c } = examples(dir);
  const result = positions(c(14817), c(15082));
  console.log(result);
  writeFileSync(dir + '/geometry.json', JSON.stringify(result));
}
