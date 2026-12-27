/**
 * Readouts shared by the hideout tools. Nothing here changes a world, and nothing in the world knows these numbers.
 */
import { CLEAR, HideoutWorld, PATCH, type Snapshot } from '../../apps/lab/src/hideout/kernel.ts';

export interface Point {
  step: number;
  animals: number;
  /** Over the stretch since the last point: of 1,000 strikes, how many caught an animal. Null at the start. */
  caughtPer1000: number | null;
  /** Over the same stretch: of 1,000 glances, how many held any skin. This is what a blind eye would catch. */
  blindPer1000: number | null;
  /**
   * An eye that knows only the bare ground, per 1,000 strikes: on the home ground, and with the ground moved along.
   * Moving the ground changes the picture for more reasons than skins (the review measured 993 against 997, and 947
   * against 1,000, with plain founders). So read home against away beside the same pair at the start and in the control.
   */
  freshHome: number;
  freshAway: number;
  /**
   * How unlike the ground a skin is, read straight off the picture with no eye: of 1,000 pixels of skin, how many differ
   * from the ground they would cover, at the best of the 25 ways of sliding the animal up to 4 pixels right and down.
   * Sliding lets a skin with the ground's pattern count as matching even when it sits out of step with it. This is the
   * middle animal's number: on the home ground, and with the ground moved along (the mean of the two other layouts).
   * Null if no animal could be counted. The saved runs seed-<n>.json and control-seed-<n>.json were made with the first
   * version of this readout, in which a slide could cross a band edge or the picture's edge; table.ts recomputes.
   */
  unlikeHome: number | null;
  unlikeAway: number | null;
  /** Animals that match the ground beneath them as they sit, with no sliding, in all but 20 of 1,000 pixels of skin. */
  hiddenHome: number;
  hiddenAway: number;
  /** What a blind eye would catch at this moment (the fresh eye's own glances), per 1,000. */
  freshBlind: number;
  births: number;
  /** Different skins alive, and how many animals wear the commonest. */
  skins: number;
  commonest: number;
  /** Middle skin area in pixels (the founder has 448), and middle count of births back to a founder. */
  area: number;
  depth: number;
  /**
   * Mean gap, in hundredths of a grey step, between a skin's average grey and the average of the ground under it.
   * For reading only: it is 0 for a skin of the right average grey whatever its pattern.
   */
  toneGap: number;
  /**
   * For each band of the picture (left, middle, right: at home these are the three kinds of ground): animals there,
   * different skins there, the middle animal's "unlike ground" there, and how many are hidden there.
   */
  onGround: { animals: number; skins: number; unlike: number | null; seated: number | null; hidden: number; counted: number }[];
}

const middle = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1] ?? 0;

/** The same animals on the two other layouts: every band's ground moved one band along, and two. */
export function movedAlong(w: HideoutWorld): HideoutWorld[] {
  const saved: Snapshot = w.snapshot();
  return [1, 2].map((layout) => { const moved = HideoutWorld.restore(saved); moved.setLayout((w.layout + layout) % 3); return moved; });
}

export function freshEye(w: HideoutWorld, rounds: number, moved = movedAlong(w)): { home: number; away: number; blind: number } {
  const per = (t: { hits: number; rounds: number }) => Math.round((1000 * t.hits) / t.rounds);
  const home = w.freshEyeTest(rounds);
  const away = moved.reduce((n, m) => n + per(m.freshEyeTest(rounds)), 0);
  return { home: per(home), away: Math.round(away / moved.length), blind: Math.round((1000 * home.touches) / home.glances) };
}

/** Which third of the picture an animal sits in, by its middle. It does not change when the ground is moved along. */
const bandOf = (w: HideoutWorld, x: number) => Math.floor(((x + PATCH / 2) * 3) / w.cfg.width);
/** The band a patch at column x lies wholly inside, or -1 if it lies across the edge between two bands. */
const wholeBand = (w: HideoutWorld, x: number) => {
  const left = Math.floor((x * 3) / w.cfg.width);
  return left === Math.floor(((x + PATCH - 1) * 3) / w.cfg.width) ? left : -1;
};
const SLIDE = 5;
/**
 * See Point.unlikeHome and Point.hiddenHome. Reads the bare ground and the skins; uses no eye.
 *
 * Corrected after the second review. Only animals whose whole patch lies inside one band are counted (`counted`), a
 * slide is used only if it keeps the whole patch inside that band and inside the picture, and a band with no such
 * animal gives null, not 0. `seated` is the same count with no slide at all: the animal exactly as it sits.
 */
export function unlike(w: HideoutWorld, band?: number): { unlike: number | null; seated: number | null; hidden: number; counted: number } {
  const W = w.cfg.width, H = w.cfg.height, slid: number[] = [], sat: number[] = [];
  let hidden = 0;
  for (const a of w.slots) {
    if (!a || !a.area) continue;
    const own = wholeBand(w, a.x);
    if (own < 0 || (band !== undefined && own !== band)) continue;
    let best = Infinity, asItSits = 0;
    for (let dy = 0; dy < SLIDE; dy++) for (let dx = 0; dx < SLIDE; dx++) {
      if (a.y + dy + PATCH > H || a.x + dx + PATCH > W || wholeBand(w, a.x + dx) !== own) continue;
      let differ = 0;
      for (let k = 0; k < a.skin.length; k++) {
        if (a.skin[k] === CLEAR) continue;
        if (a.skin[k] !== w.ground[(a.y + dy + Math.floor(k / PATCH)) * W + a.x + dx + (k % PATCH)]) differ++;
      }
      if (!dx && !dy) asItSits = differ;
      if (differ < best) best = differ;
    }
    slid.push(Math.round((1000 * best) / a.area));
    sat.push(Math.round((1000 * asItSits) / a.area));
    if (asItSits * 1000 <= 20 * a.area) hidden++;
  }
  return { unlike: slid.length ? middle(slid) : null, seated: sat.length ? middle(sat) : null, hidden, counted: slid.length };
}

export function toneGap(w: HideoutWorld): number {
  let sum = 0, n = 0;
  for (const a of w.slots) {
    if (!a) continue;
    let skin = 0, ground = 0;
    for (let k = 0; k < a.skin.length; k++) {
      if (a.skin[k] === CLEAR) continue;
      skin += a.skin[k];
      ground += w.ground[(a.y + Math.floor(k / PATCH)) * w.cfg.width + a.x + (k % PATCH)];
    }
    if (!a.area) continue;
    sum += Math.abs(skin - ground) * 100 / a.area;
    n++;
  }
  return n ? Math.round(sum / n) : 0;
}

/** One point of the time series. `last` is the census at the point before. */
export function readPoint(w: HideoutWorld, last: { catches: number; misses: number; touches: number }, rounds: number): Point {
  const c = w.census();
  if (c.residual !== 0) throw new Error(`flesh lost or made: residual ${c.residual} at step ${c.step}`);
  const strikes = c.catches + c.misses - last.catches - last.misses;
  const alive = w.slots.filter((a) => a !== null);
  const count = new Map<string, number>();
  const grounds = [0, 1, 2].map(() => ({ animals: 0, skins: new Set<string>() }));
  for (const a of alive) {
    const key = a.skin.join('');
    count.set(key, (count.get(key) ?? 0) + 1);
    const g = grounds[bandOf(w, a.x)];
    g.animals++; g.skins.add(key);
  }
  const moved = movedAlong(w);
  const fresh = freshEye(w, rounds, moved);
  const home = unlike(w), away = moved.map((m) => unlike(m));
  return {
    step: c.step, animals: c.animals,
    caughtPer1000: strikes ? Math.round((1000 * (c.catches - last.catches)) / strikes) : null,
    blindPer1000: strikes ? Math.round((1000 * (c.touches - last.touches)) / (strikes * w.cfg.glances)) : null,
    freshHome: fresh.home, freshAway: fresh.away, freshBlind: fresh.blind,
    unlikeHome: home.unlike, unlikeAway: away[0].unlike === null || away[1].unlike === null ? null : Math.round((away[0].unlike + away[1].unlike) / 2), hiddenHome: home.hidden, hiddenAway: Math.round((away[0].hidden + away[1].hidden) / 2),
    births: c.births, skins: count.size, commonest: Math.max(0, ...count.values()),
    area: middle(alive.map((a) => a.area)), depth: middle(alive.map((a) => a.depth)), toneGap: toneGap(w),
    onGround: grounds.map((g, band) => ({ animals: g.animals, skins: g.skins.size, ...unlike(w, band) })),
  };
}

export const line = (p: Point) =>
  `${String(p.step).padStart(8)}: ${p.animals} animals, caught ${p.caughtPer1000 ?? '-'} of 1000 strikes (blind ${p.blindPer1000 ?? '-'}); fresh eye home ${p.freshHome} away ${p.freshAway} (blind ${p.freshBlind}); ` +
  `unlike ground ${p.unlikeHome ?? '-'} of 1000 at home, ${p.unlikeAway ?? '-'} away; hidden ${p.hiddenHome} at home, ${p.hiddenAway} away; by band ${p.onGround.map((g) => `${g.unlike ?? '-'}(seated ${g.seated ?? '-'})/${g.hidden}h/${g.animals}`).join(' ')}; ` +
  `births ${p.births}, skins ${p.skins} (commonest ${p.commonest}), area ${p.area}, depth ${p.depth}, tone gap ${p.toneGap}`;
