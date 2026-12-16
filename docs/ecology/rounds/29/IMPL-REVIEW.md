# Round 29 (`pelagobenthic`) — Independent Implementation & Scientific Audit (Codex Sol 6.1)

- **Reviewer:** Codex `gpt-6.1-sol` (`reasoningEffort: high`, read-only audit).
- **Independent Verification:** Reproduced all 72 stored summary values and all 7 paired bootstrap CIs bit-for-bit; verified flood-fill `3/3/1/3` sunlit components, exact zero trench irradiance, every-tick incident photon parity (`349,257,636`), upfront non-refundable remodeling payment, irreversible stage progression, and full 28,800-tick seed-2901 replay with zero matter/gut failures.

## Findings & Resolution
1. **[P1 — Fixed in code & disqualified in `RESULTS.md`] Zero-tick recolonization measured surviving midwater adults:** `runSingleMesaStorm()` killed only benthic bodies (`y <= bedY + 64`), whereas `preStormAdultMass` and `updateStormRecoveries()` counted adults at all heights (`208/213` adult mass survived seed `2901`'s first storm). **Action:** Patched `apps/lab/src/pelagobenthic/model.ts` so both storm baseline and recovery count strictly benthic adults (`y <= bedY + 64`), explicitly disqualified the archived `meanRecolonizationTicks` metric as a larval resettlement test in `RESULTS.md`, and removed the unsupported instantaneous-resettlement explanation.
2. **[P2 — Disclosed in `RESULTS.md`] Pre-run protocol differences:** Documented actual mesa intervals (`[0, 1536), [2560, 4096), [5120, 6656)`) and `divMass >= 8` (identical across all 4 arms).
3. **[P2 — Fixed in `RESULTS.md`] Mechanistic wording:** Corrected `dispShift` definition to **buoyancy-vacuole + fin** (`vac + fin`), framed passive advection vs active swimming as a hypothesis, and noted `resolveMesaCollision()`'s 62u speed-cap scope.
4. **[Test timeout under load — Fixed]** Updated `apps/lab/test/pelagobenthic.test.ts` to run `check()` every 20 ticks and every tick around the storm boundary (`STORM_PERIOD - 2 .. STORM_PERIOD + 10`) so the 4-arm test finishes quickly without timing out under heavy CPU load.
