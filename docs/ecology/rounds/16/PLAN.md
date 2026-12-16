# Round 16 Plan — `venom` (Co-Evolving Lock-and-Key Chemical Arms Races)

## 1. Core Mechanisms (`apps/lab/src/venom/`, `/venom/`)

1. **Exact matter & bounded-energy ledger:** `ΣN_cell + ΣbedSediment + Σsites + Σsnow + Σbodies.mass + Σbodies.gut === TOTAL_MATTER` (`0` errors). Built on Round 11's proven continuous sub-cell `plume` substrate (`whiskerLen`, `eyeSize`, patchy shafts, zero-oracle mouth-contact feeding).
2. **Lock-and-key chemical genes:**
   - `toxinKey: number` (`0..255`, 8-bit integer), `detoxKey: number` (`0..255`, 8-bit integer).
   - `toxinLoad: number` (`0..7`, founder `2`), `detoxLoad: number` (`0..7`, founder `2`).
   - Initial founder keys seeded deterministically (`key(seed, 0, i * 17 + 1) & 255` and `key(seed, 0, i * 17 + 2) & 255`), identical across all 4 arms.
   - Mutation at birth: each key flips 1 random bit with `p = 1/8` (in `static_chemistry`, mutations apply only to inert `shadowToxinKey`/`shadowDetoxKey` while functional keys stay frozen); each load steps `±1` with `p = 1/8`, clamped to `0..7`.
   - **Continuous metabolic upkeep:** `burn += 0.004 * (toxinLoad + detoxLoad)` every tick unconditionally (zero free weapons; paid even during starvation or bite-free intervals).
3. **Contact-only chemical bite mechanics (zero oracle):**
   - Only when a predator makes physical mouth contact with a living prey (`jawForce >= 12`):
     - Effective Hamming mismatch `h = (mode === "neutral_tags") ? 4 : popcount8(prey.toxinKey ^ pred.detoxKey)` (making `neutral_tags` strictly cost- and mean-damage-matched!).
     - `dose = max(0, 8 * prey.toxinLoad - pred.detoxLoad * (8 - h))` (`0..56`).
     - **Spit / recoil:** With probability `dose / 64`, bite is rejected (`chemicalSpits++`), zero matter moves, predator loses `min(b.energy, dose / 4)` energy (capped at available energy — zero underflow!) and adds `2 + (dose >> 3)` cooldown.
     - **Swallow:** Prey loses 1 mass into predator gut with `energy = (15 * (64 - dose)) >> 6` (`>= 1`) and `refractory = 3 + (dose >> 3)`. Matter conservation is preserved identically through `digest()`.

## 2. Pre-Registered 4-Arm Confirmation (`8` Unseen Seeds `1601..1608`, `28,800` Ticks = 30 Days)

| Condition | Keys Mutate | Key Matching (`h`) | Loads Evolve & Upkeep | Living Predation | Purpose |
|---|---|---|---|---|---|
| `evolve` | Functional | Actual `popcount8` | On | On | Full Red Queen chemical co-evolution |
| `neutral_tags` | Functional (unlinked) | Fixed mean `h = 4` | On | On | Exact cost- & mean-damage-matched drift null |
| `static_chemistry` | Inert shadow only | Actual `popcount8` | On | On | Separates standing-key sorting from de-novo innovation |
| `predation_off` | Functional | N/A | On | Off | Cost-only load purging baseline |

- **Primary endpoints (Days 10, 20, 30 archived cohorts; 95% paired bootstrap CIs across `8` unseen seeds):**
  1. **Double-centered cross-epoch tracking residual (`diagExcess`):** Compute `3 × 3` expected predator yield matrix `W_ij = mean[15 * (1 - dose/64)^2]` for Day-`i` predators (`jawForce >= 12`) vs Day-`j` prey (both **native loads** and **standardized loads `= 3`** to isolate pure key matching!), double-center `W_tilde_ij = W_ij - rowMean_i - colMean_j + grandMean`, and measure `diagExcess = mean(W_tilde_ii) - mean_{i != j}(W_tilde_ij)`. Positive `evolve − neutral_tags` proves adaptive Red Queen key tracking beyond genetic drift!
  2. **Time-lagged shift (`pastAdv = mean(W_tilde[t, t-1]) - mean(W_tilde[t-1, t])`):** Distinguishes predator chasing vs prey escape.
  3. **Evolved `toxinLoad` & `detoxLoad`** (`evolve` vs `predation_off` and `neutral_tags`), plus **non-kin Hamming alignment** (`H_shuffled − H_contact`) and top-5 allele turnover (Day 10 → Day 30).
