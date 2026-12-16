# Round 31 (`chemnet`) — Independent Implementation & Scientific Audit (Codex Sol 6.1)

- **Reviewer:** Codex `gpt-6.1-sol` (`reasoningEffort: high`, read-only audit).
- **Independent Verification:** Reproduced all summary fields and all 8 paired bootstrap CIs bit-for-bit from `results.json`; verified `2/2` unit tests pass, darkness fixture reaches `0` bodies by tick `1,500`, integer matter conservation (`0` errors), authoritative withdrawals, post-shrink gut capacity, and consistent enzyme upkeep across all 4 arms.

## Findings & Resolution
1. **[P1 — Qualified in `RESULTS.md`] Thermodynamic closure scope:** While `catabolism + C3->C0` (`7 + 7 = 14 < 16`) is strictly lossy and darkness kills all bodies, prey digestion (`<= 12.6`) + released `C3` (`7`) totals `19.6 > 16` (and plant sites cost `12`). **Action:** Narrowed `RESULTS.md` claims strictly to catabolic-cascade closure and darkness exhaustion rather than universal cycle-safety across trophic digestion paths.
2. **[P1 — Qualified in `RESULTS.md`] `xfeedTotal` provenance:** `lastProducer` cell labels persist across transport and depletion rather than tracking individual molecules. **Action:** Relabeled and qualified `xfeedTotal` in `RESULTS.md` as local cell-label overlap rather than molecule-tracked syntrophy provenance.
3. **[P2 — Disclosed in `RESULTS.md`] `well_mixed_chem` trace-pool remainder pattern:** Disclosed that `(7*t + 31*species) % 546` visits 78/546 cells for 1-molecule pools rather than uniformly exposing intermediates to every cell.
4. **[P2 — Fixed in `RESULTS.md`] Entropy header:** Corrected column label from `H(C0..C3)` to pre-registered `H(C1..C3)` (`1.245` vs `0.320` bits) and explicitly reported 4-species `H(C0..C3)` (`1.565` vs `0.570`).
