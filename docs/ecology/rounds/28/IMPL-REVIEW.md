# Round 28 (`giant`) — Independent Implementation & Scientific Audit (Codex Sol 6.1)

- **Reviewer:** Codex `gpt-6.1-sol` (`reasoningEffort: high`, read-only audit).
- **Independent Verification:** Reproduced all 32-run means and bootstrap CIs cleanly, verified `0` matter errors and multi-scale `cbrt(m)` geometry across `1..128`.

## Findings & Resolution
1. **[High — Fixed in code & regression-tested] Death rebuild deleting newborn attachments:** When a later body died inside the division pass, `rebuildLiveComponents()` omitted `newborns`, pruning their newly created stolon links. **Action:** Updated `rebuildLiveComponents(extraLive)` in `apps/lab/src/giant/model.ts` to include `newborns` and added a controlled regression test in `apps/lab/test/giant.test.ts` verifying newborn link survival (`3/3` tests passing). Disclosed pre-patch provenance in `RESULTS.md`.
2. **[Medium — Fixed in code & regression-tested] Projected width rotation invariance:** `computeProjectedWidth3D()` originally sampled 8 discrete transverse angles, producing small orientation drift at `π/16`. **Action:** Replaced the 8-angle loop with exact analytical pairwise 2D disk diameter `max_{i,j}(dist2D(p_i, p_j) + r_i + r_j)`, verified exact rigid 3D rotation invariance (`< 1e-10`) in `giant.test.ts` (`3/3` tests passing).
3. **[Medium — Fixed in `RESULTS.md`] Mechanistic attribution of `gape_free`:** Qualified `RESULTS.md` so the `evolve − gape_free` contrast is attributed to geometric gape mechanics collectively (whole-engulfment exclusion + nip probability attenuation) rather than engulfment discontinuity alone.
4. **[Low — Fixed in `RESULTS.md`] Pre-run parameter disclosures:** Explicitly documented the `0.10` nip-efficiency floor and uniform `divMass ∈ 6..24` founder distribution (matched across all 4 arms).
