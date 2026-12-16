# Round 26 (`reynolds`) — Observe

## Where Arc A left off & why Arc B opens here
Arc A (R21–R25) tested sessile holdfasts, asymmetric-mass endosymbiosis (`mass 1..24`), vertical symbiont packaging, benthic ECM mats, and their synthesis. Meanwhile `docs/ecology/NEXT-PROGRAMME.md` Pillar 2 diagnoses why Phase II hydrodynamic drafting (R12 `drift`) and gape-limited colonial refuge (R14 `gape`) both returned informative negatives: our Phase I–II worlds spanned only an ~8× mass range (`mass 3..24`), compressing all organisms into a single narrow Reynolds-number regime where drag laws, swimming efficiency, and body-size scaling barely differed across lineages.

## Physical gap in `apps/lab/src/endo/model.ts` & `apps/lab/src/gait/model.ts`
1. **Narrow mass ceiling:** `divMass <= 24` caps linear body radius (`~ mass^(1/3)`) to less than `2.9×` across the entire ecology. True aquatic ecologies span orders of magnitude in Reynolds number (`Re = ρ·L·v / μ`): pico-plankton (`mass 1–3`, low `Re`, viscous linear Stokes drag `F_d ~ μ·L·v` where coasting ceases immediately and diffusive nutrient uptake scales with surface area `~ L`) versus meso-grazers (`mass 8–24`, intermediate `Re`) versus macro-swimmers (`mass 32–128`, high `Re`, quadratic inertial drag `F_d ~ ρ·A·v²` where gliding and burst-coast locomotion pay off).
2. **Scale-blind drag:** Current drag uses pure quadratic `C_quad · |w| · w` at every mass, missing the viscous linear Stokes drag term `C_stokes · L · w` that actually dominates small bodies (`Re < 1`) and creates a genuine physical bifurcation between micro-scale viscous swimming and macro-scale inertial gliding.
3. **Closed-matter budget for macro-bodies:** With `TOTAL_MATTER ~ 3,249` (or modestly scaled world matter if identical across all arms), a mass-64 or mass-96 macro-organism represents ~2–3% of global matter, so growth from `mass 1` to `mass 128` must remain 100% conserved, integer-mass, and strictly bounded in gut capacity (`expelExcessGut` on every mass decrease).

## Research question for Round 26 (`reynolds`)
When organisms evolve across a **100× physical mass dynamic range (`mass 1..128`)** governed by a unified **viscous-plus-inertial Reynolds drag law (`F_drag = c_visc·L·w + c_inert·A·|w|·w`, solved implicitly so water-relative KE never increases)** and scale-honest geometry (`L ∝ mass^(1/3)`, `A ∝ mass^(2/3)`), does the Stokes-to-inertial transition drive repeatable **bimodal or multi-scale size-and-gait divergence** (tiny viscous drifters/autotrophs vs large inertial burst-coast gliders/predators) above size-uniform (`reynolds_flat` pure quadratic) and `mass_capped` (`<= 24`) controls?

## Key controls to design
- `evolve`: Full `mass 1..128` range + unified Stokes (`∝ L·w`) + inertial (`∝ A·|w|·w`) implicit drag + scale-honest surface-area uptake & metabolic scaling.
- `pure_quadratic`: Same `mass 1..128` range, Stokes viscous term zeroed (matched mean drag calibration at founder mass, pure inertial law — isolates whether the Stokes/inertial Reynolds transition drives divergence).
- `pure_stokes`: Same `mass 1..128` range, inertial quadratic term zeroed (linear viscous drag at all sizes — isolates whether inertial gliding enables macro-swimmers).
- `mass_capped`: Identical Stokes+inertial physics, `divMass` capped at `24` (R22 ceiling — isolates the effect of widening the mass dynamic range to `1..128`).
