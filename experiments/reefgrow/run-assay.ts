/**
 * deno run -A --no-lock experiments/reefgrow/run-assay.ts --founder
 * For a panel, pass the same arguments as run.ts. Resume at checkpoint boundaries.
 */
import { assay, decodeNet, essentialUnits, founderCheck, MARGIN, type Scores, TANK } from './assay.ts';
import { digest, exists, readJson, studyOptions, writeJson } from './io.ts';
import { loadSamples } from './run.ts';

interface Measurement extends Scores {
  cellId: number;
}

interface AssayFile {
  input: string;
  step: number;
  measurements: Measurement[];
  checksum: string;
}

type Run = Awaited<ReturnType<typeof loadSamples>>;

export async function checkpoint(run: Run, step: number, generate: boolean) {
  const path = `${run.base}.assay-${step}.json`;
  const input = await digest(run.meta);
  const samples = run.file.checkpoints[step];
  if (generate && !(await exists(path))) {
    const measurements = samples.map(s => ({ cellId: s.cellId, ...assay(decodeNet(s)) }));
    await writeJson(path, { input, step, measurements, checksum: await digest(measurements) });
  }
  const saved = await readJson<AssayFile>(path);
  const { measurements } = saved;
  if (saved.input !== input || saved.step !== step || !Array.isArray(measurements) ||
      measurements.length !== samples.length || saved.checksum !== await digest(measurements)) {
    throw new Error(`stale or incomplete assay: ${path}`);
  }
  return measurements.map((m, i) => {
    const { cellId, nHid } = samples[i];
    if (m.cellId !== cellId) throw new Error(`assay cell mismatch: ${path}`);
    const essential = essentialUnits(m, nHid).length;
    return { cellId, raw: nHid, essential, inviable: m.intact.every(x => x === 0) };
  });
}

if (import.meta.main) {
  const founder = founderCheck();
  console.log(JSON.stringify({ tank: TANK, margin: MARGIN, founder }));
  if (!Deno.args.includes('--founder')) {
    const study = await studyOptions();
    for (const seed of study.seeds) {
      for (const arm of study.selected) {
        const run = await loadSamples(study, arm, seed);
        for (const step of run.meta.checkpoints) {
          const results = await checkpoint(run, step, true);
          console.log(`${arm.name} s${seed} step=${step} essential/raw: ${results.map(r => r.essential + '/' + r.raw).join(' ')}`);
        }
      }
    }
  }
}
