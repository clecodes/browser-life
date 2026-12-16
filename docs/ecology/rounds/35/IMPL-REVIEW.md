# Round 35 (`brain`) — Implementation & Scientific Review (Codex Sol 6.1 High)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `reasoningEffort: "high"`, read-only audit of `apps/lab/src/brain/model.ts`, `apps/lab/test/brain.test.ts`, `docs/ecology/rounds/35/{PLAN,RESULTS}.md`, `experiment.ts`, `evidence/results.json`).

## Verified Checks
- Exact integer matter conservation and post-shrink/parent-child gut capacity passed across forced nutritious/aversive digestion, shrink, death, and division probes.
- Ecology upkeep paid before sensing; unpaid probe strictly froze `F` and eligibility traces `e` and reset `h = 0`.
- Zero-oracle dataflow verified: `epochParity` and `patchParity` never reach sensors.
- Both existing unit tests, all 4 mode summaries, all 11 bootstrap CIs/win counts, and full seed-3501 `evolve` replay reproduced exactly.

## Findings & Resolution

| Severity | Finding | Resolution Applied |
|---|---|---|
| **High** | **Frozen dish mirroring always started subjects facing target B** (`model.ts:365-370`), allowing a zero-weight straight cruiser to score `AI_post = 1, latency = 0` in every variant. | **Code patched** in [`apps/lab/src/brain/model.ts`](../../../../apps/lab/src/brain/model.ts#L370) to start subjects with orthogonal counterbalanced headings (`±π/2`) independent of A/B mirror; archived pre-patch dish confound disclosed prominently in [`RESULTS.md`](RESULTS.md). |
| **High** | **`reactive_linear` collapses A/B into summed chemical inputs** (`model.ts:414, 1084`), so it cannot distinguish flavors; claiming "constitutive flavor preference" was unsupported. | **Corrected in [`RESULTS.md`](RESULTS.md)** — attributed `reactive_linear`'s archived dish `AI = +0.517` to the heading-to-B confound rather than flavor preference. |
| **Medium** | **Digestion `tickGain` recorded uncapped potential gain** rather than actual energy-ledger increment (`model.ts:1009-1011`). | **Code patched** in [`apps/lab/src/brain/model.ts`](../../../../apps/lab/src/brain/model.ts#L1009-L1012) to credit `max(0, b.energy - eBefore)`; pre-patch behavior disclosed in [`RESULTS.md`](RESULTS.md). |
| **Medium** | **Frozen dish simplified `PLAN.md` protocol** (`meals >= 4` fallback, no `age >= 600` filter, no energy-200 upkeep ledger inside dish, tested counts not exported). | **Disclosed all deviations explicitly** in [`RESULTS.md`](RESULTS.md) §1. |
| **Medium** | **`lesion` disables post-flip `η` plasticity rather than recurrence `h`** (`model.ts:457`); `RESULTS.md` misstated "lesioning recurrence" and `F ∈ [-1, 1]` instead of `[-8, 8]`. | **Corrected both descriptions** in [`RESULTS.md`](RESULTS.md) (`η-lesion`, `F ∈ [-8, 8]`). |
| **Medium** | **Omitted contrasts** (`exp − noFlip`, `AI` vs `reactive_linear`, within-`evolve` latency CIs), unmatched scrambled `|F|` (`58.8%`), and overstrong negative wording. | **Disclosed omitted contrasts & `|F|` gap** and narrowed verdict in [`RESULTS.md`](RESULTS.md) strictly to "no learning advantage detected under the implemented protocol." |
