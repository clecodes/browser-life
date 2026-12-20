/**
 * Droplet genes, GROW: the aggregate half of the tie of PLAN.md section 3. A run of stage 0a's GATED_PAR
 * configuration made through the GROW path (gain 0, loss 0, founders with the core only) must reproduce the
 * stored stage 0a file: every report row and the summary, all but the timing fields.
 *
 * Usage: deno run -A --no-lock experiments/dropgenes/grow-tie-check.ts <GROW run file> <stored stage 0a file>
 * Exit 0 and "TIE HOLDS" when there is no difference; exit 1 and the list of differences otherwise.
 *
 * The two files cannot be equal byte for byte. The differences allowed, each checked rather than skipped:
 *   summary.seconds, summary.stepsPerSecond   timing: not compared
 *   summary.config                            the GROW run has the five grow keys (gain 0, loss 0 required); the
 *                                             other keys must be equal
 *   summary.grow, rows[].grow, growSeries     GROW only: must say that no accessory copy was ever born, gained,
 *                                             lost or carried, and that there was no addition; and must be
 *                                             there in full (one entry per species or kind, one series row
 *                                             per census), so that missing evidence is a difference too
 *   rows[].totals                             seven entries against two: the core's and the parasite's must be
 *                                             equal and the five slots' must be zero
 * Everything else must be equal, key for key. Equal files do not prove equal worlds (the runner saves summaries
 * and report rows, not tile states); the lockstep test in apps/lab/test/dropgenes-grow-tie.test.ts does that.
 */

type Json = Record<string, unknown>;
export interface TieFile { summary: Json; rows: Json[]; growSeries?: { columns: string[]; rows: number[][] }; addSeries?: unknown }

const TIMING = new Set(['seconds', 'stepsPerSecond']);
const GROW_KEYS = ['growKinds', 'growStrength', 'growGain', 'growLoss', 'growNeutral'];

/** JSON with keys sorted, so two values are equal exactly when their texts are. */
function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    const o = v as Json;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canon(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'undefined';
}
const short = (v: unknown) => {
  const t = canon(v);
  return t.length > 80 ? `${t.slice(0, 77)}...` : t;
};

/** Every difference between a GROW-path run and the stored one-gene run, beyond the allowed ones. Empty: the tie holds. */
export function growTieDifferences(grow: TieFile, stored: TieFile): string[] {
  const out: string[] = [];
  const gs = grow.summary;
  const ss = stored.summary;

  for (const k of new Set([...Object.keys(gs), ...Object.keys(ss)])) {
    if (TIMING.has(k) || k === 'config' || k === 'grow') continue;
    if (canon(gs[k]) !== canon(ss[k])) out.push(`summary.${k}: ${short(gs[k])} against the stored ${short(ss[k])}`);
  }
  for (const k of TIMING) if (typeof gs[k] !== 'number' || typeof ss[k] !== 'number') out.push(`summary.${k}: missing`);

  const gc = (gs.config ?? {}) as Json;
  const sc = (ss.config ?? {}) as Json;
  for (const k of new Set([...Object.keys(gc), ...Object.keys(sc)])) {
    if (GROW_KEYS.includes(k)) continue;
    if (canon(gc[k]) !== canon(sc[k])) out.push(`summary.config.${k}: ${short(gc[k])} against the stored ${short(sc[k])}`);
  }
  for (const k of GROW_KEYS) if (k in sc) out.push(`summary.config.${k}: the stored file has a GROW key`);
  if (!Array.isArray(gc.growKinds)) out.push('summary.config.growKinds: the run was not made through the GROW path');
  // The evidence that every slot stayed empty must be there in full: one entry per species or per kind.
  const slots = Array.isArray(gc.growKinds) ? gc.growKinds.length : 0;
  const species = 2 + slots;
  const kinds = 1 + slots;
  if (gc.growGain !== 0) out.push(`summary.config.growGain: ${short(gc.growGain)}, the tie needs 0`);
  if (gc.growLoss !== 0) out.push(`summary.config.growLoss: ${short(gc.growLoss)}, the tie needs 0`);
  if ('grow' in ss) out.push('summary.grow: the stored file has a grow section');

  const g = gs.grow as Json | undefined;
  if (!g) out.push('summary.grow: missing');
  else {
    if (canon(g.founders) !== canon(['core'])) out.push(`summary.grow.founders: ${short(g.founders)}, the tie needs the core only`);
    if (g.addition !== null) out.push('summary.grow.addition: the tie needs no addition');
    const tallies = (g.tallies ?? {}) as Record<string, number[]>;
    for (const name of ['births', 'gained', 'lost']) {
      const t = tallies[name];
      if (!Array.isArray(t) || t.length !== species) out.push(`summary.grow.tallies.${name}: missing, or not one entry per species (${species})`);
      else if (t.slice(name === 'births' ? 2 : 0).some((v) => v !== 0)) out.push(`summary.grow.tallies.${name}: an accessory copy was ${name === 'births' ? 'born' : name}: ${short(t)}`);
    }
    const first = g.firstCarried as (number | null)[] | undefined;
    if (!Array.isArray(first) || first.length !== kinds) out.push(`summary.grow.firstCarried: missing, or not one entry per kind (${kinds})`);
    else if (first.slice(1).some((v) => v !== null)) out.push(`summary.grow.firstCarried: an accessory kind was carried: ${short(first)}`);
  }

  if (grow.rows.length !== stored.rows.length) out.push(`rows: ${grow.rows.length} against the stored ${stored.rows.length}`);
  const n = Math.min(grow.rows.length, stored.rows.length);
  for (let i = 0; i < n; i++) {
    const gr = grow.rows[i];
    const sr = stored.rows[i];
    for (const k of new Set([...Object.keys(gr), ...Object.keys(sr)])) {
      if (k === 'totals' || k === 'grow') continue;
      if (canon(gr[k]) !== canon(sr[k])) out.push(`rows[${i}].${k} (step ${short(sr.step)}): ${short(gr[k])} against the stored ${short(sr[k])}`);
    }
    const gt = gr.totals as number[] | undefined;
    const st = sr.totals as number[] | undefined;
    if (!Array.isArray(gt) || !Array.isArray(st) || st.length !== 2 || gt.length !== species) out.push(`rows[${i}].totals: unexpected shape (the GROW row needs ${species} entries, the stored row 2)`);
    else {
      if (gt[0] !== st[0] || gt[1] !== st[1]) out.push(`rows[${i}].totals: core and parasite ${gt[0]}, ${gt[1]} against the stored ${st[0]}, ${st[1]}`);
      if (gt.slice(2).some((v) => v !== 0)) out.push(`rows[${i}].totals: a slot holds copies: ${short(gt)}`);
    }
    if ('grow' in sr) out.push(`rows[${i}].grow: the stored row has a grow block`);
    const rg = gr.grow as Json | undefined;
    if (!rg) out.push(`rows[${i}].grow: missing`);
    else if (rg.carriage === null ? gr.compartments !== 0 : !Array.isArray(rg.carriage) || rg.carriage.length !== kinds) out.push(`rows[${i}].grow.carriage: missing, or not one entry per kind (${kinds})`);
    else if (Array.isArray(rg.carriage) && (rg.carriage as number[]).slice(1).some((v) => v !== 0)) out.push(`rows[${i}].grow.carriage: an accessory kind is carried`);
  }

  const series = grow.growSeries;
  if (!series) out.push('growSeries: missing');
  else {
    const at = series.columns.indexOf('carriers:core');
    const dec = series.columns.indexOf('sumDecoyCount');
    const census = gs.census as number;
    const stepsRun = gs.stepsRun as number;
    if (at < 0 || dec < 0 || series.columns.length !== at + kinds) out.push('growSeries: unexpected columns');
    else if (!(census > 0) || !Array.isArray(series.rows) || series.rows.length !== Math.floor(stepsRun / census) + 1 || series.rows.some((r, i) => !Array.isArray(r) || r.length !== series.columns.length || r[0] !== i * census)) {
      out.push('growSeries: not one full row per census of the run');
    } else if (series.rows.some((r) => r[dec] !== 0 || r.slice(at + 1).some((v) => v !== 0))) out.push('growSeries: an accessory kind is carried at some census');
  }
  if (grow.addSeries !== undefined) out.push('addSeries: the tie needs no addition');
  return out;
}

/** The Deno globals this command line uses; declared here so the Node test typecheck can import the pure functions above. */
declare const Deno: {
  args: string[];
  exit(code: number): never;
  readTextFile(path: string): Promise<string>;
};

if (import.meta.main) {
  const [growPath, storedPath] = Deno.args;
  if (!growPath || !storedPath) {
    console.error('Usage: grow-tie-check.ts <GROW run file> <stored stage 0a file>');
    Deno.exit(2);
  }
  const grow = JSON.parse(await Deno.readTextFile(growPath)) as TieFile;
  const stored = JSON.parse(await Deno.readTextFile(storedPath)) as TieFile;
  const diffs = growTieDifferences(grow, stored);
  const keys = Object.keys(stored.summary).filter((k) => !TIMING.has(k)).length;
  if (diffs.length === 0) {
    console.log(`TIE HOLDS: ${stored.rows.length} report rows and ${keys} summary fields equal (timing fields apart); every slot empty throughout.`);
  } else {
    console.log(`TIE BROKEN: ${diffs.length} differences`);
    for (const d of diffs.slice(0, 60)) console.log(`  ${d}`);
    Deno.exit(1);
  }
}
