# Round 19 Results — `symbio` (Cross-Kingdom Metabolic Symbiosis & Consortia)

**Verdict: Clean informative negative on obligate cross-guild mutualism, with a sharp mechanistic finding on cost-offsetting partner transfer and assortative pair retention.**

Across **32 held-out confirmation runs** (`8` unseen seeds `1901..1908` × `4` modes, `28,800` ticks = 30 tank days each), **32/32 survived** with **0 observed matter conservation errors** (seed-dependent `totalMatter = 3,920–3,973`) and `0` observed tether-invariant violations at every 2,400-tick checkpoint and run endpoint.

*(Audit provenance: the 32-run `evidence/results.json` ensemble was recorded prior to two post-audit code fixes in `apps/lab/src/symbio/model.ts` — 3×3×3 cross-cell docking search and resetting `sentE/sentN` pair histories + `<= 260u` distance bound on `partner_shuffle` swaps; see [IMPL-REVIEW.md](IMPL-REVIEW.md).)*

---

## 1. Held-Out 4-Arm Ensemble Summary (`n = 8` Unseen Seeds `1901..1908`)

| Metric (Day 30 / Late Window) | `evolve` | `partner_shuffle` | `exchange_off` | `solitary_only` |
|---|---:|---:|---:|---:|
| Survival (`n=8`) | **8/8** | **8/8** | **8/8** | **8/8** |
| Observed matter errors (2,400-tick + endpoint) | **0** | **0** | **0** | **0** |
| Final population | `502.8` | `496.3` | `508.6` | `492.8` |
| Mean `dockAff` (founder `2`, range `0..7`) | **`1.673`** | `1.804` | `1.182` | `2.241` |
| Mean `exportE` (founder `1`, range `0..4`) | `1.474` | `1.524` | `1.204` | `1.789` |
| Mean `exportN` (founder `1`, range `0..1`) | `0.507` | `0.502` | `0.494` | `0.515` |
| Mean `sanction` (founder `0`, range `0..1`) | `0.497` | `0.514` | `0.498` | `0.491` |
| Late tethered fraction (`tetheredFracLate`) | **`22.3%`** | `22.3%` | `16.4%` | `0.0%` |
| Gross `E` turnover across tethers | **`992,435`** | `731,522` | `0` | `0` |
| Gross `N` units transferred across tethers | **`632.8`** | `471.9` | `0` | `0` |
| Pair-window bidirectional `E↔N` fraction (`recipFracLate`) | **`0.53%`** | `0.54%` | `0.00%` | `0.00%` |
| Net `E` flow from higher-photo → lower-photo | `54.1%` | `51.4%` | `—` (no flow) | `—` (no flow) |
| Partner minus untethered-contact `|photo_A − photo_B|` | **`-0.635`** | `-0.531` | `-0.650` | — |
| Partner `corr(photo_A, photo_B)` (vs untethered `<= 110u` sample) | **`+0.475`** (`+0.168`) | `+0.284` (`+0.153`) | `+0.485` (`+0.144`) | — (`+0.153`) |
| Same-founder tethered pair fraction (no untethered baseline logged) | `84.1%` | `76.7%` | `76.4%` | — |
| 4-day fresh-tank common-garden assay (64 Day-30 genomes: `native` vs `solitary_only`) | `493.8` vs `492.1` | — | — | — |

---

## 2. Paired Seed Contrasts (`95%` Bootstrap CIs, `2,000` Resamples)

| Pre-Registered Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Interpretation |
|---|---:|---|---:|---|
| `dockAff`: `evolve − exchange_off` | **`+0.491`** | **`[+0.048, +0.906]`** | **7/8** | Receiving conserved transfer maintained significantly higher `dockAff` than `exchange_off` (caveat: `exchange_off` also had `0` sanctions vs `8,031` in `evolve`) |
| `tetheredFrac`: `evolve − exchange_off` | **`+5.93%`** | **`[+1.49%, +10.27%]`** | **7/8** | Corresponding `+36%` relative increase in late tethered fraction |
| `dockAff`: `evolve − solitary_only` | `-0.568` | `[-1.325, +0.183]` | 3/8 | No detected positive selection for docking above unexpressed `solitary_only` drift (point estimate lower, CI spans zero) |
| `recipFracLate`: `evolve − exchange_off` | `+0.53%` | `[+0.39%, +0.70%]` | 8/8 | Nonzero but rare surviving-window bidirectional trade (`0.53%`) |
| `recipFracLate`: `evolve − partner_shuffle` | `-0.012 pp` | `[-0.198, +0.225]` | 4/8 | No detected reciprocity advantage over `partner_shuffle` (caveat: recorded `partner_shuffle` retained prior pair counters across swaps) |
| Partner minus `<= 110u` untethered `|photo_A − photo_B|` (`evolve`) | **`-0.635`** | **`[-0.826, -0.431]`** | **0/8** | Tethered pairs were more similar in `photo` than `<= 110u` untethered pairs on all `8/8` seeds (caveat: tether lengths span `0..260u` and untethered pairs include cross-cell/elsewhere-tethered bodies) |
| `compDelta`: `evolve − partner_shuffle` | `-0.104` | `[-0.278, +0.082]` | 4/8 | No detected complementarity gain from partner fidelity |
| 4-day fresh-tank common-garden (`native − solitary_only`, 64 Day-30 genomes) | `+1.63` | `[-6.88, +10.00]` | 4/8 | No detected 4-day population advantage from enabling tethers in fresh-tank assays |

---

## 3. Mechanistic Interpretation & Audit Qualifications

1. **Cost-offsetting partner transfer without demonstrated net advantage over solitude.** `evolve` maintained significantly higher `dockAff` (`+0.491 [+0.048, +0.906]`, `7/8`) and tethered fraction (`+5.93% [+1.49%, +10.27%]`, `7/8`) than `exchange_off` (where donors pay the same state-conditional energy-debit formula without recipients receiving the transfer, though `exchange_off` also suppressed sanctions to `0` vs `8,031` in `evolve` because recorded contributions were zero). However, `evolve` showed no detected `dockAff` gain above unexpressed `solitary_only` drift (`1.673` vs `2.241`, `Δ = -0.568 [-1.325, +0.183]`), and seeding 64 Day-30 evolved genomes into fresh 4-day common-garden tanks (`native` vs `solitary_only`) showed no detected population difference (`493.8` vs `492.1`, `Δ = +1.63 [-6.88, +10.00]`).
2. **Assortative pairing rather than cross-guild complementarity.** On all `8/8` seeds, tethered pairs had smaller `|photo_A − photo_B|` than untethered `<= 110u` pairs (`Δ = -0.635 [-0.826, -0.431]`, `partnerPhotoCorr = +0.475` vs `+0.168`, and `+0.485` in `exchange_off`, dropping to `+0.284` in `partner_shuffle`). A plausible **hypothesis** is that bodies with similar buoyancy/speed stay within the `260u` overstretch limit longer and remain near kin after division, whereas dissimilar phototroph–benthic pairs pull tethers apart — though docking eligibility (same-cell search in the recorded build) and spatial depth composition also contribute and were not fully matched in the untethered `<= 110u` control sample.
3. **Rare bidirectional `E↔N` trade (`0.53%`).** Surviving 48-tick pair windows showing both `E` export one way and `N` export the other averaged only `0.53%` in `evolve` (vs `0.54%` in `partner_shuffle`, `Δ = -0.012 pp [-0.198, +0.225]`). Gross energy turnover was large (`992k` E/tank), while `exportN` (`0.507`) and `sanction` (`0.497`) remained near `0.50`, consistent with weak or neutral selection on those two binary loci.

---

## 4. Visual Evidence

![Round 19 symbio live tank at Day 35.2](../../evidence/r19-symbio.png)

In the live interactive aquarium (`/symbio/`, [seed1901-day32.png](evidence/seed1901-day32.png)), anonymous partner tethers render as warm glowing metabolic bridges with directional amber (`E`) and cyan (`N`) transfer pulses across `56` live tethered pairs (`653k` E and `1,624` N exchanged by Day 35.2). Most visible bridges connect morphologically similar neighbors within the same depth zone rather than distinct phototroph–heterotroph pairs.
