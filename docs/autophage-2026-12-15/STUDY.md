# Autophage changes which mutations are nearby

15 December 2026 · Local replication and exploratory experiments · [Cadence Garden plan](PLAN.md)

**A decoder can preserve the current instructions while changing what the next mutation does.** That is the useful engineering result. Our Autophage experiment found a strong effect on decoder diversity and a much less consistent effect on copying. It did not establish escape from an evolutionary plateau.

## What ran on this Mac

We used Alexander Stephen Donahue’s [Autophage v1.5.0](https://github.com/0thernes/autophage/tree/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b), commit `0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b`, in a sibling checkout. Upstream code is Apache-2.0 and documentation is CC BY 4.0. All experiment variants were built in temporary directories. The [observatory](http://127.0.0.1:8787) uses the compiled CLI. Playwright verified live epoch changes, pause and resume. The page still labels itself v1.4.0 and requests a missing favicon.

Apple Clang compiled an x86-64 macOS binary with the upstream portable flags. Rosetta reports no GFNI or BMI2. The [world constructor](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/soup_engine.c#L426-L438) consequently chooses the scalar implementation even when the UI shows “JIT:LIVE”. The 32×32, 200-epoch benchmark at seed 5055 recorded zero compiles and reproduced the [published digest](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/results/02_bench_linux.txt) on both paths. That verifies replay here. It cannot compare native JIT performance or correctness.

Fifteen selected upstream gates passed (T02, T03, T06–08, T10–19), including accounting, observer independence and snapshot resume. We omitted T01, T04, T05 and T09 from this local test driver and did not run Lean. The independent Python property checks passed. The [upstream limitations](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/LIMITATIONS.md) distinguish model proofs and runtime behavior.

### Published comparisons

All three numerical rows reproduced at 24 paired seeds 5000–5023, 16×16 slots and 100 epochs. The [archive](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/results/06_paired_stats_n24.txt) carries an earlier version header. The CLI reports 24/24 wins and p = 0.00010 for each row.

| Metric | Seeded baseline | Restricted comparison |
|---|---:|---:|
| Composite vitality | 87.998 | 22.686 |
| Reverse transcription events | 9,920.042 | 95.750 |
| Distinct decoder matrices | 132.958 | 2.625 |

The [statistics routine](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/main_cli.c#L443-L501) reads all three rows from the same two arms. Five restrictions change together. The [composite](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/metrology_ovbs.c#L420-L494) directly rewards diversity and rewrites. Neither the individual contribution of recoding nor sustained functional improvement follows from this table.

## What the rule actually changes

1. A 16×16 seeded world begins with [eight deliberately constructed programs](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/soup_engine.c#L517-L527). One [starting archetype](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/soup_engine.c#L303-L319) already requests decoder changes. The capacity is supplied by the model.
2. Each slot decodes 64 stored bytes through a binary 8×8 matrix M and bias b. For a byte x the expressed value is y = Mx XOR b. A [rewrite](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/soup_engine.c#L1045-L1066) selects an invertible M′ by swapping rows or XORing one row into another. It stores x′ = M′⁻¹(y XOR b) and pays 25 energy units to heat. The expressed byte stays y.
3. A flip of stored bit j now changes expression by column j of M′. A new basis changes the set of accessible one-bit effects even when the current program reads identically. For an invertible map there are still eight possible effects per byte. They point in different directions.
4. This equivalence ends at decoding. [Execution](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/soup_engine.c#L871-L915) can access the stored bytes and matrix. Repair, copying, inheritance and later edits can respond immediately to the new representation. A cleaner Cadence Garden experiment can leave expressed weights unchanged and vary only the distribution of later mutations.

## A narrower paired experiment

[Criteria recorded before examining paired results](criteria.md) · [C observer](probe.c) · [Build and intervention](probe.py) · [Raw data](paired.csv)

We ran two deterministic histories for each of 24 tuning seeds 2100–2123. The five state hashes at epochs 0, 50, 100, 150 and 200 matched within every pair. All 432 censuses passed integer energy and heat-counter checks. After 200 the ordinary arm continued as before. The sham arm computed each eligible invertible rewrite and discarded its new bytes and decoder. It retained the cost, event counter and all other rules. The sham still allows existing matrices to spread or disappear. The histories can take different numbers of actions, so costs match per event only.

The observer checked exact decoding of every candidate. Over epochs 201–400 the ordinary arm accepted 55,342 rewrites, introducing 199,122 one-bit effects absent from the immediately preceding eight (3.60 per rewrite). This counts repeated effects again at later events. The sham computed 68,674 proposals and applied none. In the CSV, `attempts` counts eligible invertible proposals, `rewrite_counter` includes sham charges and `new_effects` describes the candidate even when discarded.

| Observation | Ordinary | Sham | Ordinary higher / 24 |
|---|---:|---:|---:|
| Mean distinct matrices at 400 | 70.92 | 20.25 | 22 |
| Mean living slots at 400 | 254.83 | 253.38 | 9 (12 ties) |
| Mean late copies per 50 epochs | 1,136.75 | 671.02 | 11 |
| Median late copies per 50 epochs | 232.50 | 240.50 | 11 |
| Mean late copies into vacant slots per 50 epochs | 31.79 | 28.96 | 14 (3 ties) |
| Sustained copy-rate rise, all histories | 8/24 | 10/24 | 2 ordinary-only, 4 sham-only |

Late means cover epochs 301–400. The median within-seed difference was −2.75 copies per 50 epochs. Seed 2101 alone recorded 17,480 ordinary copies during those 100 epochs, **all into occupied slots**, ending with only four decoder matrices. The mean masks a few highly prolific histories.

The [copy counter](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/soup_engine.c#L1179-L1210) includes overwriting an occupied neighbor as well as [copying into inactive slots](https://github.com/0thernes/autophage/blob/0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b/src/soup_engine.c#L1308-L1334). After seeing the high rates we reran all histories with the target’s prior live flag counted. All original CSV fields matched byte for byte. Occupied targets accounted for 53,038/54,564 ordinary and 30,819/32,209 sham late copies. These pooled percentages weight busy worlds heavily. Neither counter requires a new function or a lasting descendant.

### The two flat histories

A history qualified if the range of the three 50-epoch copy counts ending at epochs 100, 150 and 200 was at most 20% of their positive mean. A rise required both final counts to exceed 110% of that mean.

| Seed | Pre-intervention counts | Ordinary final two | Sham final two | Ordinary / sham vacant-target copies over final 100 |
|---|---|---|---|---|
| 2108 | 156, 183, 182 | 230, 337 | 193, 175 | 151 / 100 |
| 2117 | 204, 210, 187 | 250, 243 | 254, 213 | 167 / 149 |

Both passed with recoding and neither passed under sham. Only two qualified, and the endpoint is copy throughput. Seed 2117’s sham missed on one window despite a higher first count. Treat this as a reason to test accessibility directly. It is too little evidence to generalize. We kept the 22 nonqualifying pairs and the original thresholds.

## What is accessible in Cadence Garden?

The rule-1 [mutation function](https://github.com/clecodes/browser-life/blob/60bef19ae6bf6016ad68821cf53f8e02b97fd189/packages/sim-ref/src/step.ts#L839) edits one controller weight or physical parameter per ordinary mutation. We tested one simple change to the set of possible steps. All observations below are exploratory and use commit `3b3dd398702e8018307dce53b1bcf46aa917ca32`.

### 1 · Enumerate response changes

For each of the 12 [M3 founders](../../packages/schema/src/founders.ts) we enumerated 160 weights × 48 nonzero signed deltas from −24 to +24 with rule-1 clipping. This gives 92,160 proposals across founders. We test which changes are possible, without weighting the extra probability of +1 in the actual mutation routine. Shape and motility parameters are outside this controller-only comparison.

The [controller script](controller.ts) uses the CPU forward pass, rectifies the first six outputs exactly as the reaction code does and compares whole response vectors on two deterministic disjoint panels of 64 inputs from the [lineage grid](../../packages/lineage/src/genotype.ts#L237). A response is new only if **neither panel** matches the parent or any single-weight neighbor on that panel. Such a difference also rules out an exact match on the full grid. We make no claim about performance from distance alone.

For each catalytic output and each unordered pair of hidden units we tried two signs, 336 proposals per founder per arm. Every valid proposal spends 24 absolute weight units. In each arm 28 of 4,032 proposals exceeded bounds and were skipped. The controller CSV calls those `clipped`. A pair is one proposed mutation event here, but two ordinary changes could produce the same genome.

| Edit to two outgoing weights | New responses / 4,004 | Same as parent on panels | New with a first edit silent on the full grid | Mean absolute output change |
|---|---:|---:|---:|---:|
| Same output, +12 and −12 | 1,999 | 1,076 | 18 | 0.370 |
| Second output rotated by one, +12 and −12 | 1,559 | 593 | 0 | 0.527 |
| Same output, both +12 or both −12 | 1,952 | 1,059 | 7 | 0.525 |

The first arm beat rotation on new-response counts in 10/12 founders. Against the follow-up same-sign control, it won in eight and tied in two. The count gap shrank from 440 to 47. **Which weights change together looks more promising than insisting their signs cancel.** Rotation also changes which outputs are active. This one control does not establish superiority over arbitrary pairing. The last column equally weights founder means, and uniqueness is assessed within each founder and arm.

### 2 · Check the apparent silent steps

Of the 39 new pairs with at least one apparently silent constituent on both small panels, 25 retained a silent first step across all 26,244 inputs and eight outputs of the lineage probe. These [25 ordered paths](routes.csv) use just ten distinct first edits in clusters 4 and 10. Eighteen paths affect signal emission, three respiration and four growth. These founders were selected for regeneration in earlier work. This sample does not represent arbitrary evolved genomes.

### 3 · Compare four worlds per path

[World experiment](worlds.ts) · [Step of first difference and terminal hashes](worlds.csv)

For each path, we built the parent P, first edit A, second edit B and double AB at initialization, then ran the unmodified CPU reference with further mutation disabled. The two seeds were 73101 and 73102, 32×32 tiles, radius 6 at (16,16), biomass 64, energy 128, nutrient 32, uniform light 200, default μ/σ 60/20. There were 50 unique worlds per seed after sharing parents and intermediates. Each ran for 100 steps with exact matter and energy checks every step. This compares outcomes of constructed genomes. The simulation never chooses or acquires these edits.

Equality compares all seven physical channels, cumulative reaction fluxes, absorbed light and exported heat after each step. The genome is intentionally excluded from this comparison. Terminal state hashes include the genome and can differ even for coincident physical trajectories.

- **One of ten first edits failed the silence check.** Cluster 10, weight 147 +12 diverged at step 86 on seed 73102. It occurs in four paths. The sensor grid is finite and does not cover every encountered input.
- In 36/50 path-seed rows AB differed from P. In 33/50 it differed from B. In **nine paths on both seeds**, A matched P throughout, while AB differed from both P and B. That is evidence that an initially silent step can change what happens after a second step.
- Cluster 10, slots 145 +12 and 97 −12 (respiration), illustrates the distinction. A matched P for both seeds. AB split from B at steps 11 and 2. Final bound matter for P / B / AB was 7,433 / 7,872 / 7,832 and 8,676 / 8,999 / 8,982. B alone exceeded AB on both. The extra change altered the outcome without improving this measure.
- Only two of the 50 rows ended with more bound matter in AB than in both P and B, both on seed 73102. The short run measures neither regeneration nor long-term fitness. Repeated paths share parents and intermediates. No inference treats them as independent trials.

[All founder counts](controller.csv) · [Seed-level analysis](summarize.py) · [Reproduction](reproduce.sh)
