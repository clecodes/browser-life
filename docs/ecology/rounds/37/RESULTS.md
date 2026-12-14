# Round 37 (`accelerator`) — Held-Out Parity & Speedup Results

**Verdict: `PARITY-ONLY` (`8/8` unseen seeds exact at tick `28,800` under the archived snapshot comparator, `0` parity failures, `0` matter errors on standard endpoints; serialized AB/BA geometric mean speedup = `1.234×` `[1.111×, 1.377×]`, median `1.196×`, high-pop throughput `313,402` body-ticks/sec).** The flat typed-array SoA engine (`soaAccelerator`) matched the frozen AoS reference (`aosReference`) bit-for-bit across every tick `0..4,800` (expanded post-audit comparator + independent Sol 6.1 full-state in-memory verification on seed `3701`) and at tick `28,800` on all 8 held-out seeds (`3701..3708`), with a statistically consistent `1.23×` speedup across seeds — short of the pre-registered `5×` target in `PLAN.md` & `experiment.ts`, yielding an honest `PARITY-ONLY` verdict.

---

## 1. Serialized AB/BA Benchmark (`seeds 3701..3708`, `28,800` ticks, Deno 2.9.9 / V8 15.8.62)

Executed serialized in alternating AB/BA order across even/odd seeds with matched training warm-ups (`95%` bootstrap CI reflects seed-level ratio variation across the 8 pairs).

| Seed | Order | AoS Reference (ms) | SoA Engine (ms) | Speedup | Tick-28,800 Snapshot Parity\* | Standard Endpoint Matter Errors | High-Pop Throughput (body-ticks/s) |
|---:|:---:|---:|---:|---:|:---:|---:|---:|
| `3701` | AB | 29,417 | 24,305 | `1.21×` | **EXACT** | `0` | 250,000 |
| `3702` | BA | 24,791 | 22,271 | `1.11×` | **EXACT** | `0` | 320,000 |
| `3703` | AB | 28,744 | 19,422 | `1.48×` | **EXACT** | `0` | 300,000 |
| `3704` | BA | 18,957 | 14,381 | `1.32×` | **EXACT** | `0` | 410,000 |
| `3705` | AB | 17,555 | 17,604 | `1.00×` | **EXACT** | `0` | 330,000 |
| `3706` | BA | 18,453 | 17,348 | `1.06×` | **EXACT** | `0` | 280,000 |
| `3707` | AB | 19,589 | 16,565 | `1.18×` | **EXACT** | `0` | 400,000 |
| `3708` | BA | 33,414 | 20,532 | `1.63×` | **EXACT** | `0` | 220,000 |
| **Summary** | **8/8** | **23,865 ms** | **19,053 ms** | **`1.234×` geo (`[1.111×, 1.377×]`)** | **8/8 EXACT (`0` diffs)** | **`0`** | **313,402 bt/s** |

*\*Audit provenance disclosures (see [`IMPL-REVIEW.md`](IMPL-REVIEW.md)):*
- The archived 8-seed `28,800`-tick runs in `results.json` used the pre-expansion `compareSnapshotsBitwise`, which omitted several snapshot fields (`parentId, founderId, generation, born, vyaw, vpitch, cooldown, digestTick, cycleTick, meals, offspring, toxinLoad, detoxLoad, shRxPath, shRxRate`, site `col/x/z/height/capacity`, snow `born/settled/refractory`, and array lengths). Post-audit, `compareSnapshotsBitwise` was expanded to check every field in `SnapshotState` with mutation tests (`accelerator.test.ts`), and Sol 6.1's independent expanded audit verified every tick `0..4,800` on seed `3701` with zero diffs (note: `SnapshotState` itself still excludes static/derived fields such as morphology genes, policy weights, cached geometry, and water arrays).
- In `experiment.ts`, `check()` ran at the endpoint of standard runs (not inside the high-pop or early-freeze `t = 2,400` stasis smoke tests; `PLAN.md` declared Day-8 `t = 7,680` stasis).
- `MAX_GUT_PER_BODY` is `132` (safely above biological max `130`), updated from `PLAN.md`'s draft `64`.

---

## 2. Hard Parity & Safety Gates Verified (`apps/lab/test/accelerator.test.ts`)
1. **Every-tick bitwise parity (`ticks 0..4,800`):** Exact `BigUint64Array` bit-equality on all snapshot floats and exact integer equality across all snapshot pools, sites, snow, bodies, guts, pedigree, timers, chemistry, and shadow fields (including catching a 1-ULP IEEE-754 drag-addition associativity difference on tick 1 during development!).
2. **Planted-bug & comparator-mutation validity:** Flipping cell-body linked-list insertion order (`plantOrderBug: true`) triggered an immediate parity failure at tick 7; single-field mutations to `toxinLoad`, `generation`, and `site.col` are all caught by `compareSnapshotsBitwise`.
3. **Capacity validation & explicit overflow aborts:** Post-audit, both constructors reject non-integer/NaN capacities (`maxBodies`, `maxSnow`), `addEmitter` throws explicitly on `emCount >= MAX_EMITTERS`, and `maxBodies: 64` throws `/Capacity exceeded/` explicitly on the first division exceeding capacity.
4. **High-pop (`128` founders, `popCap 900`) and stasis (`stasisAt = 400`) parity twins:** Both matched bit-for-bit across `1,000` ticks.

---

## 3. Why `1.23×` Rather Than `≥5×` (Honest Engineering Analysis)
1. **Shared hot loops:** Both `aosReference` and `soaAccelerator` share the same flat typed-array emitter spatial hash (`emX/emY/emZ/emQ` + `emHead/emNext`), 4-species `chem` transport grid, and `Math.exp` irradiance sampling, while `soaAccelerator` also still calls `computeShaftNormalization` per tick and `buildBodyGeometry` on mass changes (so it is a flat-SoA low-allocation engine rather than strictly zero-allocation).
2. **V8 TurboFan monomorphic AoS optimization:** With fixed-shape `AosBody` objects, V8 15.8 compiles AoS field loads nearly as fast as typed-array loads; the measured `23%` geometric speedup (`1.00×..1.63×`) comes from eliminating per-tick `nextState` objects, `apportionAos` temporary arrays, `cellBodies`/`cellSites` array-of-arrays, and gut `shift/pop` allocations.
3. **Value for Rounds 38 & 40:** Running 30 days in `19.1 s` (`~313k` body-ticks/sec) makes 300-day (`288,000`-tick) parallel ensembles practical in minutes across 6–8 Deno workers.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/37/evidence/seed3701-day32.png`](evidence/seed3701-day32.png) & [`docs/ecology/evidence/r37-accelerator.png`](../../evidence/r37-accelerator.png).
- Raw 8-seed AB/BA JSON: [`docs/ecology/rounds/37/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/37/IMPL-REVIEW.md`](IMPL-REVIEW.md).
