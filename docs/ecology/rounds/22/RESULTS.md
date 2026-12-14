# Round 22 Results — `endo` (Asymmetric-Mass Endosymbiosis & Surface-Adsorbed Micro-Symbionts)

**Verdict: Clean informative negative on positive selection for docking (`P1`) and bidirectional reciprocity (`P3`), alongside a positive `8/8` contrast on the derangement-adjusted `|Δphoto|` statistic vs `equal_mass_only` (`+0.628 [+0.434, +0.858]`) and lower carried occupancy in `evolve` than `exchange_off`.**

Across **32 held-out confirmation runs** (`8` unseen seeds `2201..2208` × `4` modes, `28,800` ticks = 30 tank days each), **32/32 survived** with **0 observed matter conservation errors** and `0` observed carrying/gut-cap violations at every 2,400-tick checkpoint and run endpoint.

*(Audit provenance: `evidence/results.json` was recorded before three post-audit fixes in `apps/lab/src/endo/model.ts` — registering newborn residents in `bodyById` during the division loop, resetting `sentEWin`/`recvNWin` upon vertical host transfer, and enforcing `s.mass < s.genome.divMass` on direct N transfer; see [IMPL-REVIEW.md](IMPL-REVIEW.md).)*

---

## 1. Held-Out 4-Arm Ensemble Summary (`n = 8` Unseen Seeds `2201..2208`)

| Metric (Day 30 / Late Window) | `evolve` | `exchange_off` | `equal_mass_only` | `solitary_only` |
|---|---:|---:|---:|---:|
| Survival (`n=8`) | **8/8** | **8/8** | **8/8** | **8/8** |
| Observed matter errors (sampled checks) | **0** | **0** | **0** | **0** |
| Final population (`MAX_POP = 520`) | `405.3` | `431.3` | `362.9` | `418.8` |
| Max pedigree depth (`maxGeneration`) | `43.1` | `40.0` | `42.1` | `48.0` |
| Mean `dockAff` (`0..7`, founder `2`) | **`1.995`** | `2.355` | `1.667` | `2.189` |
| Mean `exportE` (`0..4`, founder `1`) | `1.773` | `1.782` | `1.240` | `2.006` |
| Mean `exportN` (`0..1`, founder `1`) | `0.518` | `0.490` | `0.484` | `0.484` |
| Mean mass / mass SD / `smallFrac (<= 3)` | `7.71 / 4.04 / 18.5%` | `7.34 / 4.18 / 21.8%` | `8.65 / 4.25 / 16.6%` | `7.55 / 4.03 / 19.4%` |
| Late carried fraction (`carriedFracLate`) | **`3.53%`** | `5.55%` | `5.48%` | `0.00%` |
| Horizontal / vertical acquisitions | `528.1 / 70.0` | `826.1 / 84.8` | `1,198.8 / 28.8` | `0 / 0` |
| Gross `E` / `N` exchanged | `3,409 / 84.5` | `0 / 0` | `13,181 / 171.0` | `0 / 0` |
| 48-tick bidirectional reciprocity (`recipFracLate`) | **`0.21%`** | `0.00%` | `0.27%` | `0.00%` |
| Raw `photo_sym − photo_host` (`rawPhotoDiff`) | `-0.067` | `-0.037` | `-0.033` | `0` |
| Same-size adjusted `compSignedExcess` (recorded, no CI) | `+0.134` | `+0.049` | `+0.020` | `0` |
| Body-array derangement `compAbsExcess` | **`-0.376`** | `-0.268` | `-1.004` | `0` |

---

## 2. Paired Seed Contrasts (`95%` Bootstrap CIs, `2,000` Resamples)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Interpretation |
|---|---:|---|---:|---|
| **P1a:** `meanDockAff` (`evolve − solitary_only`) | `-0.194` | `[-0.817, +0.288]` | 4/8 | **FAIL** (no detected selection above neutral drift) |
| **P1b:** `meanDockAff` (`evolve − exchange_off`) | `-0.359` | `[-1.017, +0.153]` | 2/8 | **FAIL** (no detected gain over cost-matched carrying) |
| **P1c (extra):** `carriedFracLate` (`evolve − exchange_off`) | **`-2.02%`** | **`[-3.95%, -0.38%]`** | 3/8 | Lower carried occupancy in `evolve` than `exchange_off` |
| **P2a (raw):** `rawPhotoDiff` (`evolve`; plan specified size-adjusted) | `-0.067` | `[-0.418, +0.239]` | 4/8 | **FAIL** (size-adjusted `compSignedExcess` mean was `+0.134`) |
| **P2b:** `compAbsExcess` (`evolve − equal_mass_only`) | **`+0.628`** | **`[+0.434, +0.858]`** | **8/8** | Positive contrast on body-array derangement statistic (caveat: order-dependent, not mass-stratified) |
| **P3:** `recipFracLate` (`evolve − equal_mass_only`) | `-0.066%` | `[-0.187%, +0.080%]` | 1/8 | **FAIL** (no detected reciprocity gain; pre-patch window did not reset across host division) |
| **Held-out:** `massStd` (`evolve − solitary_only`) | `+0.010` | `[-0.320, +0.356]` | 4/8 | No detected difference in body-size spread between arms |

---

## 3. Interpretation & Audit Qualifications

1. **No detected selection for endosymbiotic docking (`P1`) or bidirectional reciprocity (`P3`).** Despite eliminating Round 19's spring-tether shear and sustaining a broad size continuum (`mass 1..24`, `18.5%` micro-bodies `<= 3`, `70` vertical acquisitions/run), `dockAff` showed no detected increase over `solitary_only` (`-0.194 [-0.817, +0.288]`) or `exchange_off` (`-0.359 [-1.017, +0.153]`), and directional `photo_sym − photo_host` remained near zero (`raw = -0.067`, size-adjusted `= +0.134`).
2. **Lower carried occupancy in `evolve` vs `exchange_off` (`-2.02%`):** Because direct `N` transfer itself checks `pairEligible(host.mass, sym.mass + 1)` and residents in both arms can also grow autotrophically, the cause of lower carried occupancy in `evolve` remains an open hypothesis rather than a directly demonstrated transfer-ejection mechanism.
3. **Why phototroph-inside-heterotroph specialization did not sweep:** In the shared sunlit water column, large hosts retained direct access to photosynthesis, weakening the obligate metabolic complementarity needed to pay carrying drag and `0.78×` internal shading costs.

---

## 4. Visual Evidence

![Round 22 endo live tank at Day 30](../../evidence/r22-endo.png)

In the live interactive aquarium (`/endo/`, [seed2201-day32.png](evidence/seed2201-day32.png)), Day 30.0 (`pop 457`, `gen 53`) displays the emerged size continuum with large streamlined hosts carrying tiny micro-bodies inside translucent cyan halos (`20` live carried pairs, `97` micro-bodies `mass <= 3`, `5,832` E-flux, `95` N-flux, `111` vertical acquisitions).
