/**
 * What the page shows of a world of forms (climb 5): the colour and plain name of each form, the two forms a cell is drawn by, the chains it found and how each rose and fell, and what a
 * picked cell takes up and lets out. Reads the world and never writes to it (it sets `watching`, which no rule reads). What a chain is: chains.ts.
 */
import { ChainLedger, holding, type Seat, SEATS, SPELL, WINDOW } from './chains.ts';
import { RECIPE_LEN, STEP_SLOTS, type SoftRoamWorld } from './kernel.ts';

export type Rgb = readonly [number, number, number];
/** By form in the table of six grades: spent, five forms that lie about, and light. */
const COLOURS: readonly Rgb[] = [[128, 132, 134], [70, 200, 185], [84, 150, 250], [176, 110, 240], [238, 88, 140], [250, 138, 62], [248, 212, 80]];
const NAMES = ['spent matter', 'dust', 'pulp', 'flesh', 'sap', 'nectar', 'light'] as const;
/** The table of two grades has light and one form. */
const COLOURS2: readonly Rgb[] = [COLOURS[0], COLOURS[4], COLOURS[6]];
const NAMES2 = ['spent matter', 'leavings', 'light'] as const;
export const formColour = (f: number, top: number): Rgb => (top === 2 ? COLOURS2 : COLOURS)[f];
export const formName = (f: number, top: number): string => (top === 2 ? NAMES2 : NAMES)[f];

/** The step with most points in a cell's recipe as [from, to, points]; [0, 0, 0] when it has none. */
export function mainStep(w: SoftRoamWorld, c: number): [number, number, number] {
  let best = -1;
  const o = c * RECIPE_LEN;
  for (let s = 0; s < STEP_SLOTS; s++) if (w.recipe[o + 3 * s + 2] > (best < 0 ? 0 : w.recipe[best + 2])) best = o + 3 * s;
  return best < 0 ? [0, 0, 0] : [w.recipe[best], w.recipe[best + 1], w.recipe[best + 2]];
}
/** What a cell is drawn by: the form it took up most of and the one it let out most of in the last spell, or by its recipe when it has not lived through one. */
export function formsOf(w: SoftRoamWorld, c: number, ledger?: ChainLedger): [from: number, to: number] {
  const l = ledger?.living(w.cid[c]);
  if (l !== undefined && l.from > 0) return [l.from, l.to];
  const s = mainStep(w, c);
  return [s[0], s[1]];
}

/** Rows in the strip at most, and points of a row's curve. */
const ROWS = 8, POINTS = 240;

export interface ChainRow {
  name: string;
  /** The steps it first passed 5% at and, when it is under now, last fell under at. */
  first: number;
  under: number | null;
  /** The share of all cells, over the last window. */
  share: number;
  /** Its share over the whole time watched, POINTS points at most. */
  curve: number[];
}
export interface ChainsFrame { top: number; rows: ChainRow[]; /** Steps the curves run from and to. */ from: number; to: number; /** Chains that ever passed 5%. */ ever: number; /** Cells by way of living, most first. */ ways: [string, number][]; /** Steps until ten spells are closed, before which no chain can hold; 0 after. */ wait: number; /** Whether a spell has closed since the dish was made or woken: before that no cell is known to be in a chain. */ live: boolean }

/** What was counted while a kept dish grew, from step 0 to where it was kept: all its cells, and those in each chain, at the end of every spell, and the digest of the world then (experiments/softroam/climb5-past.ts). */
export interface ChainPast { digest: number; cells: number[]; chains: Record<string, number[]> }

/** The chains of a world as they rise and fall, spell by spell. */
export class ChainWatch {
  readonly ledger = new ChainLedger();
  private readonly steps: number[] = [];
  private readonly spells: Record<string, number>[] = [];
  private readonly sum = new Map<string, number>();
  private readonly seen = new Map<string, { first: number; under: number | null }>();
  private ways: [string, number][] = [];
  private now: ChainsFrame | null = null;
  private began = 0;
  private live = false;

  /** `past`: what was counted before a kept dish was kept, so its curves begin where the dish did. Left out of account when it is not this dish's: `kept` is the digest it was kept with, for settings may have been changed on waking it. */
  constructor(w: SoftRoamWorld, past?: ChainPast, kept = w.digest()) {
    w.watching = true;
    this.began = w.step;
    if (past === undefined || past.cells.length * SPELL !== w.step || past.digest !== kept) return;
    this.began = 0;
    const names = Object.keys(past.chains);
    past.cells.forEach((all, i) => this.note((i + 1) * SPELL, Object.fromEntries(names.filter((k) => past.chains[k][i] > 0).map((k) => [k, past.chains[k][i] / all]))));
  }

  /** Call after every step. */
  observe(w: SoftRoamWorld): void {
    this.ledger.observe(w);
    if (w.step - this.began < SPELL * (this.spells.length + 1)) return;
    const s = this.ledger.close(w);
    const at: Record<string, number> = {};
    for (const c of s.chains) at[c.name] = c.share;
    this.live = true;
    this.ways = Object.entries(s.ways).sort((a, b) => b[1] - a[1]);
    this.note(s.step, at);
  }

  /** One spell closed: who holds now, who came and who fell. */
  private note(step: number, at: Record<string, number>): void {
    this.steps.push(step);
    this.spells.push(at);
    const last = this.spells.slice(-WINDOW);
    this.sum.clear();
    for (const x of last) for (const [k, v] of Object.entries(x)) this.sum.set(k, (this.sum.get(k) ?? 0) + v / WINDOW);
    const on = (k: string): boolean => holding(last.map((x) => x[k] ?? 0));
    for (const k of this.sum.keys()) if (!this.seen.has(k) && on(k)) this.seen.set(k, { first: step, under: null });
    for (const [k, r] of this.seen) { if (on(k)) r.under = null; else if (r.under === null) r.under = step; }
    this.now = null;
  }

  frame(w: SoftRoamWorld): ChainsFrame {
    if (this.now === null) {
      // Those that hold now come first of all; of the rest the ones that fell last. Shown in the order they arrived.
      const names = [...this.seen].sort((a, b) => (b[1].under ?? Infinity) - (a[1].under ?? Infinity) || (this.sum.get(b[0]) ?? 0) - (this.sum.get(a[0]) ?? 0)).slice(0, ROWS).sort((a, b) => a[1].first - b[1].first || (a[0] < b[0] ? -1 : 1));
      const n = this.spells.length;
      const per = Math.max(1, Math.ceil(n / POINTS));
      const rows = names.map(([name, r]) => {
        const curve: number[] = [];
        for (let i = 0; i < n; i += per) { let t = 0, k = 0; for (let j = i; j < Math.min(n, i + per); j++, k++) t += this.spells[j][name] ?? 0; curve.push(t / k); }
        return { name, first: r.first, under: r.under, share: this.sum.get(name) ?? 0, curve };
      });
      this.now = { top: w.formN + 1, rows, from: this.began, to: n === 0 ? this.began : this.steps[n - 1], ever: this.seen.size, ways: this.ways, wait: 0, live: this.live };
    }
    this.now.wait = Math.max(0, this.began + WINDOW * SPELL - w.step);
    return this.now;
  }

  /** A living cell in the chain of this name, the oldest; -1 when there is none. */
  cellIn(w: SoftRoamWorld, name: string): number {
    let best = -1;
    for (let c = 0; c < w.cap; c++) if (w.alive[c] && (best < 0 || w.cid[c] < w.cid[best]) && this.ledger.trace(w.cid[c])?.name === name) best = c;
    return best;
  }
}

// ------------------------------------------------------------------ in words

const SEAT_WORDS: Readonly<Record<Seat, string>> = { in: 'inside it', on: 'around it', by: 'beside it in the same cell', to: 'joined to it', gr: 'on open ground' };
/** A chain's name taken apart: its ways, and between each two how the taker sits to the maker. */
export function partsOf(name: string): { ways: [number, number][]; seats: Seat[] } {
  const p = name.split(' ');
  const ways: [number, number][] = [], seats: Seat[] = [];
  p.forEach((x, i) => { if (i % 2 === 0) { const [a, b] = x.split('>').map(Number); ways.push([a, b]); } else seats.push(SEATS.find((s) => s === x)!); });
  return { ways, seats };
}
/** "light to nectar; inside it, nectar to flesh; joined to it, flesh to dust". */
export function chainWords(name: string, top: number): string {
  const { ways, seats } = partsOf(name);
  return ways.map(([a, b], i) => `${i === 0 ? '' : `${SEAT_WORDS[seats[i - 1]]}, `}${formName(a, top)} to ${formName(b, top)}`).join('; ');
}

/** What the page says of a picked cell in a world of forms. */
export interface FormsCard {
  top: number;
  from: number;
  to: number;
  /** Units taken up from others and let out for others in the last spell, by form (index: form); null before it has lived through one. */
  took: number[] | null;
  out: number[] | null;
  /** The recipe it works by, as [from, to, points], and the points for moving. */
  steps: [number, number, number][];
  swim: number;
  /** The recipe it carries and does not work by, when that is another one. */
  other: [number, number, number][] | null;
  /** The chain that ends with it, of two links or more. */
  chain: string | null;
  /** Who gives it most of what it mainly takes. */
  supplier: { way: [number, number]; seat: Seat; units: number; cid: number } | null;
  /** Its colours: what it takes, what it lets out. */
  colours: [Rgb, Rgb];
}
const stepsAt = (a: ArrayLike<number>, o: number): [number, number, number][] => {
  const r: [number, number, number][] = [];
  for (let s = 0; s < STEP_SLOTS; s++) if (a[o + 3 * s + 2] > 0) r.push([a[o + 3 * s], a[o + 3 * s + 1], a[o + 3 * s + 2]]);
  return r.sort((x, y) => y[2] - x[2] || y[0] - x[0]);
};
export function formsCard(w: SoftRoamWorld, c: number, ledger: ChainLedger): FormsCard {
  const top = w.formN + 1;
  const [from, to] = formsOf(w, c, ledger);
  const l = ledger.living(w.cid[c]);
  const s = ledger.suppliers.get(w.cid[c]);
  const t = ledger.trace(w.cid[c]);
  const steps = stepsAt(w.recipe, c * RECIPE_LEN);
  const other = w.rolesOn ? stepsAt(w.book, (c * 2 + 1 - w.role[c]) * RECIPE_LEN) : steps;
  return {
    top, from, to, took: l ? l.took.slice(0, top + 1) : null, out: l ? l.out.slice(0, top + 1) : null, steps, swim: w.recipe[c * RECIPE_LEN + 3 * STEP_SLOTS],
    other: JSON.stringify(other) === JSON.stringify(steps) ? null : other,
    chain: t !== null && t.path.length >= 3 ? t.name : null,
    supplier: s ? { way: s.way.split('>').map(Number) as [number, number], seat: s.seat, units: s.units, cid: s.maker } : null,
    colours: [formColour(from, top), formColour(to, top)],
  };
}
/** "14 light to sap, 2 moving". */
export const recipeWords = (steps: readonly (readonly [number, number, number])[], swim: number, top: number): string => [...steps.map(([a, b, p]) => `${p} on ${formName(a, top)} to ${formName(b, top)}`), ...(swim > 0 ? [`${swim} on moving`] : [])].join(', ') || 'none';
/** "312 sap, 20 dust": amounts by form, most first. */
export const amounts = (v: readonly number[], top: number): string => v.map((n, f) => ({ n, f })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => `${Math.round(x.n).toLocaleString('en-US')} ${formName(x.f, top)}`).join(', ') || 'nothing';
