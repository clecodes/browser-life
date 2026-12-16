# Do Reef networks acquire more essential units?

Implementation protocol, 14 December 2026. The November sandbox supplied the model, world arms and sampling schedule. The tank, thresholds and decision rules below were chosen during reconstruction. This is a calibration protocol until the files are frozen. No confirmation result is claimed.

## Worlds and sampling

Use the 40 × 20 grazing and swimming Reef with 24 founders. Keep the original mutation rules. A division can duplicate a uniformly chosen hidden unit (0.005 probability), then delete a uniformly chosen unit (0.005). Duplicates initially share incoming weights and split signed outgoing weights exactly. The network has 1–16 hidden units with 17 signed bytes per unit. The 16-unit cap bounds the genome at 272 weights and each absolute summed kin weight at 16 × 127, within Int16. Hidden units add no matter. At 0.003 energy per unit relative to six, base maintenance ranges from 0.010 to 0.055.

- LIVE expresses the evolving network. TWIN expresses the original founder and mutates an unexpressed shadow on its own random stream. Sample the shadow in TWIN and express it in the assay.
- LIVE_COST and TWIN_COST charge for expressed and shadow size respectively. The latter selects on size even with fixed behavior, so report the cost comparison separately. The free pair determines the primary conclusion.
- FIXED allows weight mutation with six hidden units and no structural changes. Report it as a control for changes attainable with fixed size.

Record world censuses every 1,000 steps. At 0, 50,000, 100,000, 150,000 and 200,000 steps, draw six cells without replacement, preferring those that have divided and filling from the rest. At step zero this samples the initial standing variation. The two worlds can differ in generation time and ancestry. Cells may share ancestors. Count independent world seeds as replicates.

## Paired knockout assay

Express each sampled genotype in isolation with four identical copies, no mutation or per-unit charge, in a fresh 12 × 8 grazing and swimming tank. Use evenly spaced columns and alternating heights. Score total living cell mass at step 500 on each of tank seeds 1–4. Keep starts and seeds matched. For each hidden unit zero all nine outgoing weights in a separate run. Keep the network length and its family labels intact. Require exact zero matter residual at every world census and assay endpoint.

In a pilot at 250-step intervals through step 1,000, the founder had accumulated substantial biomass at 500 steps, before its later plateau. Intact founder masses at 500 steps were 985, 974, 1,012 and 978. Use their range of 38 matter quanta as the fixed loss margin. Require the paired loss to exceed 38 both on average and on at least three of four seeds. The founder has one essential unit (index 0) by this measure. The three units with zero outgoing weights reproduce the intact scores. This empirical margin is a screening threshold, not a statistical error bound.

Report mean raw and essential counts on the same sample, with equal weight per sampled cell. Keep intact networks that die in all tanks in the denominator with zero essential units and report their count. Poor transplant survival can depress the twin score. Empty samples have undefined means. Report every checkpoint. Neither the assay nor its endpoint measures lifetime fitness in the source ecology.

## Decision at 200,000 steps

On each seed subtract the starting mean essential count from the final one within each arm. A paired win needs all four conditions.

1. Live gain is at least one unit.
2. The live endpoint exceeds the hand-wired founder by at least one unit.
3. Twin gain is less than one unit.
4. Live gain exceeds twin gain by at least one unit.

Call a rise with seven or eight wins across seeds 13–20. Stop if the live endpoint stays at or below the founder on all eight seeds while mean live raw size differs from six by at least 0.5 in either direction on at least seven. Otherwise report no demonstrated rise. Fewer than six sampled cells at either endpoint in either paired arm makes that comparison inconclusive. Missing files or invalid data halt analysis. This tests endpoint gains only, with no requirement for monotone growth or claim of open-ended evolution.

## Running locally

Run from the repository root. Use calibration seeds 1–4 for development. Seeds 5–12 were previously seen. Keep all arguments identical across stages, apart from the optional analysis output. For a short pilot with two checkpoints use

```sh
deno run --no-lock experiments/reefgrow/run-assay.ts --founder
out=runs/reefgrow/pilot
deno run -A --no-lock experiments/reefgrow/run.ts --out "$out" --steps 50000 --seeds 1
deno run -A --no-lock experiments/reefgrow/run-assay.ts --out "$out" --steps 50000 --seeds 1
deno run -A --no-lock experiments/reefgrow/analyze.ts --out "$out" --steps 50000 --seeds 1 --json "$out/report.json"
```

Use a fresh output directory after changing code or settings. Repeat a command to resume. World output binds each sample file by digest. Assay files contain the individual scores by tank, keyed to the world header and checkpoint. The analyzer recomputes classifications. The report is descriptive for calibration runs.

After calibration and review, the separate freeze operation is
`deno eval --no-lock "import {writeFrozen} from './experiments/reefgrow/io.ts'; await writeFrozen()"`.
Preserve that manifest with the code and plan before confirmation. Use a new directory and replace `--steps 50000 --seeds 1` with `--confirm --seeds 13-20` on all three commands. The first two stages can split the seed range across jobs. Only the full frozen panel gets a verdict.
