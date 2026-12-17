# Round 15 Plan — `larva` (Patchy-Oasis Dispersal & Cue-Gated Paid Metamorphosis)

## 1. Core Mechanisms (`apps/lab/src/larva/`, `/larva/`)

1. **Exact matter ledger & exact photon-budget parity:**
   - Matter invariant: `ΣN_cell + ΣbedSediment + Σsites.mass + Σsnow + Σbodies.mass + Σbodies.gut === TOTAL_MATTER` (`0` errors).
   - **Exact integer photon matching:** Compute `totalPhotons = sunBase * X * Z`. In patchy modes (`evolve`, `no_ontogeny`, `age_only`), apportion `totalPhotons` across the `X*Z` columns in proportion to moving sunlit oasis weights (`getLightShafts(t)` with sharp contrast `oasisWeight = 0.08 + shaftGlow`) using deterministic largest-remainder integer rounding so `Σ colPhotons === totalPhotons` **identically** to `uniform_world` (where every column receives `sunBase`) every single tick!
2. **Localized disturbance storms (matched mortality rate in `uniform_world`):**
   - Every `960` ticks (`1` day), a seeded seabed disturbance disc (`radius = 680u`, ~`6.5%` of seabed area) clears settled/remodeling adults inside the disc (`dist2 <= R_STORM^2`), converting all body mass into conserved carcass motes (`CARCASS_ENERGY`) and expelling gut items as waste motes (`0` matter leak).
   - In `uniform_world`, the identical per-storm mortality probability (`areaDisc / (W * L) ≈ 6.5%`) is applied uniformly across settled/remodeling adults via deterministic PRNG — matching storm mortality rate without spatial patchiness!
3. **Explicit 3-stage biphasic life cycle (`larva -> remodeling -> adult`):**
   - **Genome:** Adds `jax`, `jlat` (juvenile tissue mixes summing to 8 each, initialized **identical** to founder `ax/lat` so initial `Δ = 0`!), `cueThr ∈ 0..7` (founder `2`), and `minAge ∈ 1..15` (ticks = `minAge * 24`, founder `3`).
   - **Stage 0 — `larva`:** Born pelagic (`y = min(H - 180, parent.y + 180)`), expresses `jax/jlat` for all physics/buoyancy/drag/upkeep/sensing/feeding. Cannot divide while larval. Must encounter a settlement cue before `maxLarvaAge = 1,440` ticks (1.5 days), or dies of settlement failure (conserved carcass).
   - **Zero-oracle local settlement cue:**
     - `evolve` / `uniform_world`: Fires when `age >= minAge * 24`, `y <= FLOOR_Y + 52` (substrate contact), local cell irradiance `field.light[ci] >= cueThr * 24`, and `energy >= remodelCost + 18`.
     - `age_only`: Fires as soon as `age >= minAge * 24` and `energy >= remodelCost + 18` regardless of light or substrate height (settles immediately onto the bed column below or anchors in place — Wait: to keep zero teleportation, `age_only` settles wherever it is in contact with bed OR starts remodeling immediately at its current `(x,y,z)` and sinks passively under gravity!). Even cleaner: `age_only` fires whenever `age >= minAge * 24` and `y <= FLOOR_Y + 52` (substrate contact, **ignoring local light `cueThr`**!), isolating the local light oasis cue cleanly without teleportation!
     - `no_ontogeny`: Born directly as `adult` expressing `ax/lat` (`jax/jlat` mutate neutrally unexpressed); adults remain mobile if they have `fin`, OR wait — to keep `no_ontogeny` completely fair, `no_ontogeny` uses the exact same sessile-after-settlement life cycle with `jax/jlat` unexpressed (larval phase expresses `ax/lat` instead of `jax/jlat`, pays `0` remodeling cost since `dist = 0`, and still uses the same cue-gated settlement!). That way the ONLY difference between `evolve` and `no_ontogeny` is whether `jax/jlat` is expressed during the larval stage!
   - **Stage 1 — `remodeling`:** Upfront, **non-refundable** integer energy debit `R = metaDistance(g)` (L1 distance between `jax/jlat` and `ax/lat`, always even `0..32`, dissipated as heat), duration `D = 6 + R / 2` ticks. Anchored, zero swimming, zero feeding, full upkeep & storm/predation exposure. Shrinkage/starvation NEVER refunds `R` or reverts stage.
   - **Stage 2 — `adult`:** Irreversibly switches `expressed = ax/lat`, rebuilds geometry (`buildBodyGeometry`), expels any gut items exceeding new `gutCap` as conserved waste motes, anchors to the substrate (`sessile` holdfast: zero horizontal swimming thrust, benthic drag/storm holdfast, full photosynthesis & mouth-reach grazing/predation, eligible to grow and release pelagic larval propagules!).

## 2. Calibration Gate & Pre-Registered 4-Arm Confirmation (`8` Unseen Seeds `1501..1508`, `28,800` Ticks = 30 Days)

- **Calibration gate (separate seed `1499`):** Verify `evolve`, `uniform_world`, `no_ontogeny`, and `age_only` all survive 10 days with nonzero completed metamorphoses, `0` matter errors, and exact photon-sum parity (`ΣI(evolve) === ΣI(uniform)`).
- **Primary endpoints (95% paired bootstrap CIs across `8` unseen seeds):**
  1. **Unsigned ontogenetic divergence `Δ_L1 = |jax−ax| + |jlat−lat|`:** `evolve − no_ontogeny` and `evolve − uniform_world`.
  2. **Signed directional specialization (drift-proof!):**
     - **Pelagic dispersal shift:** `S_disp = (jvac + jfin) − (vac + fin)` (positive = larvae evolve lighter/swimmier than adults; `no_ontogeny` must center near `0`!).
     - **Benthic production shift:** `S_prod = (ax.photo + lat.photo) − (jax.photo + jlat.photo)` (positive = adults evolve more photosynthetic than larvae!).
  3. **Cue-gated oasis settlement quality:** Mean local light intensity at settlement (`settleLight`: `evolve − age_only`) and evolved `cueThr`.
  4. **Frozen-genome paired assay:** Take evolved Day-30 genomes and compare normal biphasic (`jax/jlat -> ax/lat`) vs swapped (`ax/lat -> jax/jlat`) vs monomorphic adult (`ax/lat -> ax/lat`) offspring recruitment in a standardized patchy-oasis tank!
