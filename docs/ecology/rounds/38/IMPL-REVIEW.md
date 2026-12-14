# Round 38 (`paleo`) — Implementation & Scientific Review (Codex Sol 6.1 High)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `reasoningEffort: "high"`, read-only audit of `apps/lab/src/paleo/model.ts`, `apps/lab/test/paleo.test.ts`, `docs/ecology/rounds/38/{PLAN,RESULTS}.md`, `experiment.ts`, `evidence/results.json`).

## Verified Checks
- All mode summaries, stored ratios, and all 6 bootstrap CIs/win counts reproduced within floating-point roundoff.
- Zero consumer rescue floors or extinction-triggered hacks; exact `9,000` per-mille-day deficit (`0.01237%` actual photon difference from diurnal sky phase).
- Seed `3801` reproduced its complete 300-day row with every-tick integrity checks (`0` failures) and matched the undisturbed arm bit-for-bit at Days `60`, `100`, and `120`; all other pulse seeds passed every-tick checks through Day `135`.
- Independent per-tick replays confirmed Days `120–135` true nadir ratios of `0.695, 0.779, 0.709, 0.772, 0.757, 0.653` (mean `72.8%`, `0/6 < 50%`), and confirmed `6/6` higher Day-300 occupied guilds (`22.0` vs `5.17`).

## Findings & Resolution

| Severity | Finding | Resolution Applied |
|---|---|---|
| **P1** | **P3 compared non-homologous live vs shadow traits** (`model.ts:105, 110`: live `mass/jaw/toxinLoad/detoxLoad/rxRate` vs shadow `divMass/rxPath/popcount(keys)/rxRate`). | **Withdrew P3 selection claim** in [`RESULTS.md`](RESULTS.md) and **patched [`apps/lab/src/paleo/model.ts`](../../../../apps/lab/src/paleo/model.ts#L104-L114)** to align chemistry/key traits on both live and shadow. |
| **P1** | **Sparse 64-tick lineage updates could drop ancestry to `-1`** if a parent died between updates (`model.ts:190`, reproduced at tick `159,232` in seed `3801`). | **Patched [`apps/lab/src/paleo/model.ts`](../../../../apps/lab/src/paleo/model.ts#L189)** to update `lineageOfId` on **every tick** after `baselineTagged`; disclosed archived provenance in [`RESULTS.md`](RESULTS.md). |
| **P1** | **`novelGuildsPostImpact` measures non-consecutive census guild occurrence**, not `PLAN.md:17`'s consecutive interaction-motif persistence. | **Relabeled as exploratory guild-occurrence proxy** and highlighted the clean `6/6` Day-300 occupied-guild result (`22.0` vs `5.2`) in [`RESULTS.md`](RESULTS.md). |
| **P2** | **`98.1%` was Day-130 endpoint, not the true nadir (`72.8%`)**; buffering explanation was framed too strongly. | **Reported exact per-tick nadir ratios (`65.3%–77.9%`, mean `72.8%`)** and reframed detritus/catalytic buffering as a working hypothesis in [`RESULTS.md`](RESULTS.md). |
| **P2** | **Field naming/timing deviations (`bio135` stored Day 130, `disp250` stored Day 255), periodic check cadence, and inherited plant `BASAL_REFUGE = 12`.** | **Added Day-250 census** in `paleo/model.ts`, **disclosed all timing/cadence deviations and `BASAL_REFUGE = 12`** explicitly in [`RESULTS.md`](RESULTS.md). |
