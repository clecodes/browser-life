# Round 32 (`armsrace`) — Observe

## Context
Round 16 (`venom`) tested 8-bit lock-and-key chemical defense (`toxinKey`, `detoxKey`, `toxinLoad`, `detoxLoad`) over 30 days (`~35` generations) and found no sustained Red Queen time-shift signal because predator–prey turnover was too slow (`~35` gen) and living predation made up too small a share of total mortality.

## Physical hypothesis for Round 32 (`armsrace`)
Combine our multi-scale `mass 1..64` predation regime (which generated `16,000+` living bites+engulfments per 30 days in R28!) with fast-turnover `MIN_MASS = 1`, `divMass ∈ 4..24` demography (`80–150+` generations in 30 days) and **conserved 8-bit lock-and-key venom/detox coevolution**:
- Every living bite/engulfment checks Hamming match between prey `toxinKey` and predator `detoxKey`; unneutralized venom dissipates predator energy (capped at available energy, zero underflow) and reduces assimilation yield, returning rejected matter conservatively.
- Continuous per-tick upkeep on `toxinLoad + detoxLoad` (paid whether bitten or not; unpaid loads become inactive).
- **Direct 5×5 time-shift cross-epoch assay** (`days 6, 12, 18, 24, 30`): pit frozen predators from epoch `t_p` against frozen prey from epoch `t_v` across all 25 `(t_p, t_v)` pairs! Under genuine Red Queen coevolution, contemporary predators outperform past-matched predators (`t_p = t_v` or `t_p > t_v` > `t_p < t_v`) while allele frequencies cycle continuously above `keys_frozen` (identical loads & upkeep, keys fixed), `venom_off` (zero venom damage, identical upkeep), and `shadow_keys` (unexpressed shadow keys mutating along the identical realized pedigree — exact drift control!).

## Research question for Round 32 (`armsrace`)
Under high-turnover living predation (`100+` generations), does 8-bit lock-and-key venom/detox chemistry produce **measurable Red Queen time-shift adaptation** (contemporary/future predator advantage over past predators in the `5×5` epoch matrix + faster key turnover than realized-pedigree `shadow_keys`) above `keys_frozen` and `venom_off` controls?
