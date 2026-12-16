// deno run -A --no-lock tests/deno/reefgrow.ts
// Exercise the three command-line entry points in a fresh output directory on one seen seed.
const root = new URL('../../', import.meta.url);
const out = await Deno.makeTempDir({ prefix: 'reefgrow-test-' });
const options = ['--out', out, '--seeds', '1', '--steps', '1000', '--arms', 'TWIN'];
const base = out + '/TWIN/seed-1';
const decoder = new TextDecoder();

async function run(stage: string, args: string[], failure?: string) {
  const proc = await new Deno.Command(Deno.execPath(), {
    cwd: root, args: ['run', '-A', '--no-lock', `experiments/reefgrow/${stage}.ts`, ...args],
  }).output();
  const error = decoder.decode(proc.stderr);
  if (failure ? proc.success || !error.includes(failure) : !proc.success) {
    throw new Error(`${stage}: expected ${failure ?? 'success'}, got ${proc.code}: ${error}`);
  }
  return decoder.decode(proc.stdout);
}

async function damaged(path: string, change: (text: string) => string, stage: string, failure: string) {
  const original = await Deno.readTextFile(path);
  try {
    await Deno.writeTextFile(path, change(original));
    await run(stage, options, failure);
  } finally {
    await Deno.writeTextFile(path, original);
  }
}

try {
  await run('run', ['--out', out, '--seeds', '13'], 'pass --confirm');
  await run('run', ['--out', out, '--seeds', '13', '--confirm', '--arms', 'LIVE'], 'no overrides');
  await run('analyze', ['--out', out, '--confirm', '--seeds', '13'], 'all eight');
  await run('run', ['--out', out, '--seeds', '1,1'], 'duplicate seeds');
  await run('run', options);
  await run('run', options);
  await run('run', options.map(x => x === '1000' ? '2000' : x), 'mismatch');
  await damaged(base + '.jsonl', s => s.replace('"res":0', '"res":1'), 'run', 'nonconserving');
  await damaged(base + '.samples.json', s => s.replace('"cellId":', '"extra":1,"cellId":'), 'run', 'mismatch');
  const assay = base + '.assay-0.json';
  await run('analyze', options, 'assay-0.json');
  await run('run-assay', options);
  const original = await Deno.stat(assay);
  await run('run-assay', options);
  if (original.mtime?.getTime() !== (await Deno.stat(assay)).mtime?.getTime()) throw new Error('rewrote completed assay');
  await damaged(assay, s => s.replace('"intact":[', '"intact":[1,'), 'analyze', 'stale or incomplete');
  const report = out + '/report.json';
  await run('analyze', [...options, '--json', report]);
  const { rows, founder, decision } = JSON.parse(await Deno.readTextFile(report));
  if (rows.length !== 1 || rows[0].n !== 6 || rows[0].raw !== 6 || rows[0].arm !== 'TWIN' ||
      founder.essential.length !== 1 || decision !== null) throw new Error('invalid calibration report');
  console.log('PASS growable Reef staging, resume, provenance, conservation and calibration guards');
} finally {
  await Deno.remove(out, { recursive: true });
}
