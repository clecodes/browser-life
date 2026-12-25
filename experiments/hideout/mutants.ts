/**
 * Can copying reach a different skin from the founder? No eye and no world here: only rules and the skins they paint.
 *
 *   deno run -A --no-lock experiments/hideout/mutants.ts [draws, default 200]
 *
 *  1. 200 single copy errors of the founder's rule, drawn the way the world draws them: how many change the painted
 *     skin, and how many of those are still a skin (enough pixels to be born).
 *  2. Every possible one-entry change of the founder's rule (125 entries, 4 other values each), counted the same way.
 *  3. The same 200 draws from a rule ten copy errors along, since most of the founder's 125 entries are never read.
 *  4. 200 lines of descent of 40 born young each, with the world's own chance of an error in a copy: how many end
 *     unlike the founder, and on how many different skins.
 *
 * Writes runs/ideas-2026-12-24/hideout/mutants.json.
 */
import { copyError, defaultHideoutConfig, ENTRIES, founderRule, hash, paintSkin } from '../../apps/lab/src/hideout/kernel.ts';

const cfg = defaultHideoutConfig();
const draws = Number(Deno.args[0] ?? 200);
const key = (rule: Uint8Array) => paintSkin(rule).skin.join('');
const scan = (from: Uint8Array, channel: number) => {
  const was = key(from), seen = new Set<string>();
  let changed = 0, stillSkin = 0;
  for (let k = 0; k < draws; k++) {
    const rule = copyError(from, hash(1, k, 0, channel), hash(1, k, 1, channel), hash(1, k, 2, channel), cfg.repeatPer256);
    const { skin, area } = paintSkin(rule);
    if (skin.join('') === was) continue;
    changed++;
    if (area >= cfg.minSkin) { stillSkin++; seen.add(skin.join('')); }
  }
  return { draws, changed, stillSkin, differentSkins: seen.size };
};

const founder = founderRule();
const single = scan(founder, 300);

const every = { changes: 0, changed: 0, stillSkin: 0, differentSkins: 0 };
{
  const was = key(founder), seen = new Set<string>();
  for (let e = 0; e < ENTRIES; e++) for (let v = 0; v < 5; v++) {
    if (v === founder[e]) continue;
    every.changes++;
    const rule = founder.slice();
    rule[e] = v;
    const { skin, area } = paintSkin(rule);
    if (skin.join('') === was) continue;
    every.changed++;
    if (area >= cfg.minSkin) { every.stillSkin++; seen.add(skin.join('')); }
  }
  every.differentSkins = seen.size;
}

/**
 * A line of descent. Each young one is a copy, with one error at the chance given (in 256). A rule that is not a skin is
 * not born, and that birth is drawn again. Throws rather than return a line that is shorter than asked for.
 */
const descend = (line: number, births: number, errorPer256: number) => {
  let rule = founder;
  for (let b = 0, k = 0; b < births; k++) {
    if (k > births * 50) throw new Error('a line of descent that cannot go on');
    if ((hash(2, line, k, 305) & 255) >= errorPer256) { b++; continue; }
    const next = copyError(rule, hash(2, line, k, 301), hash(2, line, k, 302), hash(2, line, k, 303), cfg.repeatPer256);
    if (paintSkin(next).area < cfg.minSkin) continue;
    rule = next; b++;
  }
  return rule;
};
// Ten copy errors along, every copy with an error, to get a rule that reads more of its table.
const later = scan(descend(0, 10, 256), 304);
const ends = new Set<string>();
let unlikeFounder = 0;
for (let line = 0; line < draws; line++) { const k = key(descend(line, 40, cfg.errorPer256)); ends.add(k); if (k !== key(founder)) unlikeFounder++; }

const result = {
  key: 'hideout', minSkin: cfg.minSkin, repeatPer256: cfg.repeatPer256, errorPer256: cfg.errorPer256,
  singleErrorsOfFounder: single, everyOneEntryChangeOfFounder: every, singleErrorsTenBirthsAlong: later,
  linesOfFortyBirths: { lines: draws, endUnlikeFounder: unlikeFounder, differentSkins: ends.size },
};
console.log(`founder, ${single.draws} single copy errors: ${single.changed} change the painted skin, ${single.stillSkin} of those are still a skin (${single.differentSkins} different skins)`);
console.log(`founder, every one-entry change (${every.changes}): ${every.changed} change the painted skin, ${every.stillSkin} of those are still a skin (${every.differentSkins} different skins)`);
console.log(`ten copy errors along, ${later.draws} single copy errors: ${later.changed} change the painted skin, ${later.stillSkin} of those are still a skin (${later.differentSkins} different skins)`);
console.log(`${draws} lines of 40 births (an error in ${cfg.errorPer256} of 256 copies): ${unlikeFounder} end unlike the founder, on ${ends.size} different skins`);
const dir = new URL('../../runs/ideas-2026-12-24/hideout/', import.meta.url);
await Deno.mkdir(dir, { recursive: true });
await Deno.writeTextFile(new URL('mutants.json', dir), JSON.stringify(result, null, 1));
