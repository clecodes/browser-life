# Round 18 Plan — `devnet` (Variable-Length Developmental Regulatory Grammar)

## 1. Core Mechanisms (`apps/lab/src/devnet/`, `/devnet/`)

1. **Exact matter & developmental invariants:** `ΣN_cell + ΣbedSediment + Σsites + Σsnow + Σbodies.mass + Σbodies.gut === TOTAL_MATTER` (`0` errors). Every module obeys `mixSum(m.mix) === 8`, `0 <= attachParent < idx` (root `0` has `attachParent = -1`), and `1 <= modules.length <= 8`.
2. **Mass-normalized modular geometry (`buildDevGeometry` — ZERO free subdivision bonuses!):**
   - Given `body.mass` and `modules`: module `0` is always expressed; module `i >= 1` is expressed iff `m.activateMass <= body.mass` and its `attachParent` is expressed (in `neutral_duplication`, ONLY indices `0` and `1` are eligible for expression!).
   - Each expressed module gets conserved mass share `m_i = body.mass / nExpr` (total mass across expressed modules equals `body.mass` identically!).
   - Each module's tissue density `rho_i = 166 + 4*jaw + 6*gut + 4*fin - 14*vac` yields volume `V_i = m_i * (180 / rho_i)` and characteristic radius/area `A_i = V_i^(2/3)` — wait: notice that summing `A_i` for `n` identical copies scales as `n * (M/n)^(2/3) = n^(1/3) * M^(2/3)` (pure surface-to-volume effect!), whereas **also scaling drag by `A_i`** means more tiny modules increase BOTH photo surface AND hydrodynamic drag simultaneously! Even cleaner: to strictly obey Sol 6.1's zero-free-bonus gate, compute `photoAreaTop`, `thrustLever`, `jawCrushFactor`, `toughness`, `frontalDrag`, `lateralDrag` as **mass-weighted normalized averages scaled by `body.mass^(2/3)`** (plus angle/aspect geometric orientation factors, where splitting identical modules yields **identical** `photoArea`, `thrustLever`, `jawCrush`, `toughness`, `frontalDrag`, and `netDensity` to 1e-6 — while genuinely specialized modules with different `(angle, aspect, tissueMix)` CAN gain orientation-matched synergy: e.g. wide horizontal `photo` fronds `aspect >= 6` + streamlined axial `fin` tail `angle = 0, aspect <= 2` + dense armored anterior `jaw` head `idx = 0`!).
   - **Unit-tested subdivision invariance:** `apps/lab/test/devnet.test.ts` explicitly verifies that duplicating an identical module does NOT increase `photoAreaTop`, `thrustLever`, or `jawCrushFactor` at fixed `body.mass`!
3. **Per-genome structural & point mutation:**
   - Every tick pays regulatory upkeep `burn += 0.005 * modules.length` (all modules, expressed or silent).
   - At birth (in `evolve`, `neutral_duplication`, `uniform_world`; disabled in `fixed_genome`):
     - Duplication (`p = 1/10`, `len < 8`): appends a copy of a uniformly chosen module with `attachParent = srcIdx`.
     - Deletion (`p = 1/10`, `len > 2` in `neutral_duplication` so slots `0,1` never shift; `len > 1` in `evolve`/`uniform_world`, removing `idx >= 1` and repairing downstream `attachParent` deterministically!).
     - Point mutation: mutates **one** uniformly chosen module per birth (per-genome rate, independent of genome length!).
4. **4-Arm Pre-Registered Confirmation (`8` Unseen Seeds `1801..1808`, 30 Days = `28,800` Ticks):**
   - `evolve`, `fixed_genome` (locked `len = 2`), `neutral_duplication` (identical dup/del/upkeep, slots `>= 2` silent), `uniform_world` (exact uniform photon budget).
   - **Primary endpoints (95% paired bootstrap CIs across `8` unseen seeds):**
     1. Genome length (`meanLen`) and expressed module count (`meanExpr`): `evolve` vs `neutral_duplication`.
     2. **Functional module diversity (`exprDivL1`):** Mean pairwise tissue L1 distance across expressed modules (`evolve` vs `fixed_genome` and vs silent-module `neutral_duplication` drift!).
     3. **Frozen 50/50 competition (`evolve` vs `fixed_genome`):** 4-day common-garden share of Day-30 `evolve` lineages vs Day-30 `fixed_genome` lineages (`> 0.50`).
     4. **Frozen-genome homogenization falsifier:** Day-30 `evolve` genomes vs their own tissue-homogenized copies (same length, same total mass, same aggregate tissue mix averaged across modules) — tests whether cross-module specialization genuinely earns fitness!
