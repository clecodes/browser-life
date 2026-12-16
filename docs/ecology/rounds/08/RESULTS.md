# Round 8 Results — `engineer` (Ecosystem Engineering & Dynamic Flora)

## 1. Headline Findings (8 Unseen Seeds `501..508`, 30 Days = 28,800 Ticks)

All **32/32 runs** survived with **0 matter conservation errors** (`docs/ecology/rounds/08/evidence/results.json`), and `reefTotal === reefDeposited - reefEroded` across every run.

| Condition | Survived | `meanPop` | `meanSecrete` | `reefTotal` | `reefDeposited` | `meanMass` | `frontalDrag` | `inReefFrac` | Final Sites | Sites Born / Extinct |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | **352.5** | 0.752 | 155.0 | 4,908 | 9.26 | 2.460 | 0.294 | **0.0** | +5.0 / -27.0 |
| `ghost` | 8/8 | 352.3 | 1.158 | 222.4 | 5,435 | 8.97 | 2.509 | 0.000 | 0.0 | +5.1 / -27.1 |
| `shuffle` | 8/8 | 352.9 | 1.457 | 179.3 | 5,269 | 9.19 | 2.459 | 0.257 | 0.0 | +5.8 / -27.8 |
| `static_flora` | 8/8 | 312.0 | 1.235 | 115.0 | 3,933 | 9.49 | 2.788 | 0.233 | 29.4 | +0.0 / -0.0 |

### Paired Bootstrap 95% Confidence Intervals (All 8 Paired Surviving Seeds)

- **`evolve` vs `ghost` (matched secretion/erosion accounting, zero physical reef):**
  - `Δ secrete = -0.406 [-0.948, +0.067]`, `Δ reefTotal = -67.4 [-185.3, +66.4]`
  - `Δ mass = +0.295 [-0.648, +1.250]`, `Δ frontalDrag = -0.049 [-0.518, +0.436]`, `Δ pop = +0.25 [-34.5, +33.9]`.
- **`evolve` vs `shuffle`:** `Δ secrete = -0.705 [-1.566, +0.017]`.
- **`evolve` vs `static_flora` (dynamic seeding flora without `ROOT_REFUGE` vs Shallows' 30 fixed sites):**
  - **`Δ pop = +40.5 [+5.8, +77.5]`** (`352.5` vs `312.0`) while final rooted plant sites dropped from `29.4` to **`0.0`** across all `24/24` dynamic-flora runs!

## 2. Scientific Interpretation (Calibrated per Sol 6.1 Audit)

1. **Plant-free ecosystem persistence under dynamic flora (`24/24` runs):** Under the combined dynamic-flora condition (`ROOT_REFUGE = 0`, 22 initial sites, conserved drifting seeds), plants initially colonized `+5.0..+5.8` new sites before grazers drove all rooted flora to `0` across every single run — yet the consumer/phototroph ecosystem persisted at a **higher population (`+40.5 [+5.8, +77.5]`)** than with 30 fixed refuge-protected sites, demonstrating complete independence from Shallows' original authored plant sites!
2. **Informative negative on adaptive reef secretion:** Depositing conserved calcified mounds (`155` standing mass, `29.4%` reef occupancy, visibly rising on the seabed in `docs/ecology/rounds/08/evidence/seed501-day31.png` and `seed501-day31.mp4`) was NOT positively selected over the matched-accounting `ghost` control (`0.752` vs `1.158`, `Δ = -0.406 [-0.948, +0.067]`) or `shuffle` (`1.457`), with no detected body-size or frontal-drag shift. Uncompensated local reef secretion acts as a costly shared public good open to non-secreting free-riders.

## 3. Advancing to Round 9 (`colony` — Major Evolutionary Transitions)

Next: **Round 9 (`colony`)** tests whether solitary clonal founders (`stickProb = 0`) can undergo a **major evolutionary transition** into physically tethered, resource-sharing, somatically differentiated multicellular colonies (`solo / tip / interior` + `germMask`) beyond `adhesion_off`, `sharing_off`, and `diff_off`!
