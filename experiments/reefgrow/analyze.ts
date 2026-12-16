/**
 * Read completed assays using the same options as run.ts, plus optional --json <file>.
 * Only a complete, frozen confirmation panel gets a decision.
 */
import { founderCheck, MARGIN, TANK } from './assay.ts';
import { argOf, studyOptions, writeJson } from './io.ts';
import { type Checkpoint, judge, summarize } from './rule.ts';
import { checkpoint } from './run-assay.ts';
import { loadSamples } from './run.ts';

if (import.meta.main) {
  const study = await studyOptions(true);
  const founder = founderCheck();
  const rows: Checkpoint[] = [];
  for (const seed of study.seeds) {
    for (const arm of study.selected) {
      const run = await loadSamples(study, arm, seed);
      for (const t of run.meta.checkpoints) {
        rows.push(summarize(seed, arm.name, t, await checkpoint(run, t, false)));
      }
    }
  }
  const decision = study.confirm ? judge(rows, founder.essential.length) : null;
  console.log(`Founder: ${founder.essential.length}/${founder.knockouts.length} essential (margin ${MARGIN})`);
  console.log('seed\tarm\tstep\tn\traw\tessential\tinviable');
  for (const r of rows) {
    console.log([r.seed, r.arm, r.t, r.n, r.raw?.toFixed(3) ?? 'NA', r.essential?.toFixed(3) ?? 'NA', r.inviable].join('\t'));
  }
  if (decision) {
    for (const [pair, d] of Object.entries(decision)) {
      console.log(`${pair}: ${d.verdict} (${d.wins}/${d.perSeed.length} wins)`);
    }
  } else {
    console.log('Calibration only. No confirmation verdict.');
  }
  const output = argOf('json', '');
  if (output) await writeJson(output, { study, tank: TANK, margin: MARGIN, founder, rows, decision });
}
