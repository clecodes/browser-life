# Round 32 (`armsrace`) — Council Synthesis

## Seat 1: Red Queen Arms Race (Opus 5.5)
- **Fast-turnover multi-scale predation (`giant` base, `MIN_MASS = 1`, `divMass ∈ 4..16`):** Drives high generational turnover and intense living predation (`engulfments + nips`) so Red Queen cycles have enough generations to unfold.
- **Individual-fitness chemical reject gate:** On a living bite/engulf passing mechanical roll, compute `h = popcount8(prey.toxinKey ^ pred.detoxKey)`, `dose = max(0, 8 * aT - aD * (8 - h)) ∈ 0..56`. With probability `dose / 64`, the bite is **rejected** (zero matter moves, prey survives intact even against engulfment, predator dissipates `min(energy, dose >> 2)` and pays cooldown); otherwise accepted with attenuated item energy `floor((17 * (64 - dose)) / 64)` and `refractory += dose >> 3`.
- **Realized-pedigree shadow keys:** `shadowToxinKey` and `shadowDetoxKey` inherit along actual parent→child edges with independent domain-separated single-bit mutations (`p = 1/8`), never expressed physically, serving as an exact hitchhiking-matched drift null within every run.
- **5×5 cross-epoch time-shift matrix (days 6, 12, 18, 24, 30):** Measures `S_shift = mean(M[tp > tv] - M[tp < tv])`, `S_diag = diag - offdiag`, and bit-frequency turnover against `M_shadow` across `evolve`, `keys_frozen`, and `venom_off`. Reports demographic preconditions (median lineage depth & predation death share).

## Seat 2: Physics & Skepticism (Sol 6.1)
1. **Pre-contact upkeep & closed accounting:** Resolve venom/detox upkeep for every body BEFORE any contact each tick; unpaid loads (`energy < cost`) are strictly inactive (`activeToxin = activeDetox = 0`) that tick including prey defense. Cap energy loss at `min(energy, damage)`, zero underflow, immediate gut-cap enforcement after every mass change.
2. **Strict bit-for-bit shadow isolation:** Mandatory unit test verifying identical-seed runs with arbitrarily perturbed `shadowToxinKey`/`shadowDetoxKey` produce bit-for-bit identical physical state across every tick (zero shared RNG draws).
3. **Fair 5×5 assay:** Sample abundance/bite-weighted chemical genotypes into standardized encounters (eliminating body mass/age/energy confounds), reporting BOTH load-preserving `M[tp][tv]` AND common-load `M_common[tp][tv]` (fixed load `4`) to isolate pure key matching from load escalation, scored by net predator energy gain per encounter + accept probability.
4. **Clean controls:** `keys_frozen` (founder keys inherited unchanged, loads evolve & pay normally), `venom_off` (mutation & upkeep identical, zero chemical rejection/damage/attenuation).

## Council Resolution
Build Round 32 (`armsrace`) on `giant` (`MIN_MASS = 1`, `divMass ∈ 4..16`) with pre-contact upkeep resolution, individual-fitness reject/accept venom chemistry, bit-for-bit isolated realized-pedigree shadow keys, both load-preserving and common-load 5×5 time-shift matrices (`evolve`, `keys_frozen`, `venom_off`, `fast_mut`), and explicit reporting of generation depth & predation mortality share.
