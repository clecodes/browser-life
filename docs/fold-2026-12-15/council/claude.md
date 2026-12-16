# Claude seat: Fold

Position in one line: one bead type with valence at most 2 (3 at nucleation sites), four materials, a wall that is a skin on a cohesive interior, and growth that is local to where monomer arrives. Folds come from skin-on-substrate buckling, so the wrinkle wavelength is a third length that stiffness sets and the bead spacing does not.

## 1. Rules

**Kinds.** One particle record: position (float64), material m in {W, A, B, P}, up to two bond partners (next/prev, as in Vesicle), and for W and P beads four gene bytes (see 4). A "grain" is a bead with no bonds and a "fiber" is a chain, so the sketch's three primitives are one. A closed W chain is a membrane. Small molecules (food F, waste X, free wall lipid L) are integer counts on a grid, as in Vesicle. They pass walls.

**Dynamics.** Overdamped: x += dt*F + noise, with noise from the counter PRNG keyed on (seed, step, id). Only + - * / sqrt are used. Every force is piecewise polynomial, with no exp and no pow, so CPU runs stay bit for bit.

**Pair forces (four materials, symmetric matrix).** Every pair has a soft core: repulsion `k(σ-r)` for r<σ. For r in [σ, 2σ], force is a triangular well of depth `ε_ij`, which is an affinity, not a charge. Integer entries in units of 0.1:

| | W | A | B | P |
|---|---|---|---|---|
| W | -2 | -5 | +3 | -1 |
| A | | -6 | +2 | 0 |
| B | | | -6 | 0 |
| P | | | | -3 |

A and B have equal self-attraction and weak mutual repulsion, so they demix. A wets the wall and B does not, so B ends up in the core with an A shell. That layering is an inner compartment with a thickness, and it costs no extra rule. P is the monomer and polymer, mildly sticky.

**Bonds.** Stretch is a spring to rest length l0. Bending is the second-difference force `kb*(x_{i-1} - 2x_i + x_{i+1} - c0*l0*n̂_i)`, where n̂ is the inward normal (one sqrt) and c0 is a per-bead spontaneous curvature. A nonzero c0 gives asymmetric walls that bud inward or outward and make hairs.

**Growth, wall.** A free lipid L within r of a W bond splits that bond and inserts a bead (Vesicle's insertion) with probability `kIn*g_i`, where g is the bead's growth gene. Insertion is local, so the faster-growing patch of wall is where lipid arrives.

**Growth, fiber.** A P bead with one bond is a tip. A free P grain within r_b of a tip bonds to it and extends the chain, with probability `kPol`. No branching in v1. A W bead with its nucleator gene set may take a third bond to a P grain, which starts a hair on the surface. Rings of P can close (tip meets tail) only if both ends are free, which keeps coils from knotting.

**Confinement.** Wall bonds repel grains (A, B, P) with a force capped at `beadCap`, as in Vesicle. A grain never crosses a wall short of rupture. Leaks are only the grid molecules (F, X, L). There is no permeability gene in v1. Permeability is a free parameter that does nothing until something needs it.

## 2. Matter and energy ledger

One integer currency, "unit". Beads, grains and grid counts are all one unit each. The total is Σbeads + Σgrains + ΣF + ΣX + ΣL, and it is conserved exactly. The reactions below are each 1:1 or 1:0, so the residual is zero by construction, and a test checks it each step:

- Light turns X to F in lit cells, which is the only energy input. Use Vesicle's patchy light.
- Interior enzymes turn F to A or B. An A or B grain copies itself next to its own kind: F + A to 2A, with a cap on local crowding.
- Wall beads catalyse F to L, and L inserts into the wall as above.
- Wall beads catalyse F to P at the inner face, as Vesicle's solute is made against the wall. P adds to tips.
- Decay: any bead goes to X with probability `kd`. A dying bead mends its bond (the neighbours join) or ends the chain. Grains decay the same way.

The drive is the light on X, the same as in Vesicle. Nothing else is needed. The ledger closes because only F is "burned", and F returns through X.

## 3. Where form comes from

(a) **Folds: skin on a cohesive substrate.** The sketch's wording, "a boundary that grows faster than its room must fold," fails with Vesicle's osmotic pressure, because turgor rounds the loop and never wrinkles it. Do the opposite. Make the interior a cohesive condensed drop (A-A and W-A adhesion above), so the wall cannot lift off it. Then a wall that grows faster than the drop's surface must buckle. The wavelength follows the usual law λ ∝ (kb/k_adh)^¼.
(b) **Inner compartments:** demixing plus wetting gives an A shell and a B core. A fold that pinches shut against itself, held by W-W adhesion, makes a closed lumen. A coil of P inside the drop makes septa.
(c) **Appendages:** a nucleator bead, P tips and a free-P supply give hairs. A c0 > 0 patch of wall gives blisters.
(d) **More than one length:** body radius R, wrinkle λ (set by kb and adhesion), shell thickness t (set by the A:B ratio), and hair length. The bead spacing l0 must not set any of them, and that is how we avoid Fern's single width.

**Most likely failure.** The wall grows but stays smooth: the drop is not cohesive enough, so the skin lifts away and the body rounds up, or the skin wrinkles at the bead scale (λ ≈ 2 l0). Detect it in the first hour: sweep l0 at fixed physical stiffness. If the curvature autocorrelation peak scales with l0, the pattern is a discretisation artefact. Also watch the isoperimetric ratio Q = perimeter²/(4π·area) against the growth ratio; Q should leave 1 and not return.

## 4. Heredity and division, with no declared organisms

**Where the genes live.** On wall beads, as in Vesicle `wallGenes`, which is already built and tested: four bytes (g growth, c0 curvature, n nucleator, a adhesion shift toward A or B). Grains carry only a material id and obey the global matrix. I would not put heritable parameters on grains. A grain has no parent in a way that survives mixing, and Vesicle already showed that solute heredity is the weak design.

**Copying.** A bead inserted into a bond copies the four bytes from one end of that bond, each with small independent shifts (`mut`, `mutStep`). A hair tip copies from the bead that nucleated it.

**Division.** Reuse Vesicle's pinch: two wall segments across a neck come within rw facing each other, and the loop splits into two. Mechanics should make the neck. Elongation comes from differential growth: a c0 patch or a polar A/B split makes a dumbbell. Do not require division before stage 5. Tissue spent a month on it. If the dumbbell does not form on its own, we learn that early and cheaply.

**Selection.** The light is patchy and X is limited, so a body that grows its skin at the right rate for its drop (no lifting, no collapse) gets more lipid. Lines that wrinkle gain surface area per volume, which is more wall facing the food. That is a real advantage with a real cost, since a wall too long for its drop tears off.

## 5. Measures and bars

All from positions and bonds, streamed per census.

1. **Length separation.** Take the wall curvature autocorrelation (peak λ_w), the A/B pair correlation (domain size ξ) and the body radius R. Bar: at least two of the three lie more than 3× apart, over 3 or more seeds. Plus the l0 sweep: λ_w stays within 20% when l0 changes by 2×.
2. **Fold index.** The count of inflection pairs in the closed wall, per unit length, together with Q > 1.4. Bar: it stays above 0 for the last 30% of the run, and the wall is not self-intersecting.
3. **Compartments.** The count of regions bounded by wall plus A shell (a flood fill on a grid over the beads). Bar: at least 2 regions, more than 200 steps old, in more than one body.
4. **Appendage distribution.** The hair length histogram. Bar: bimodal or heavy-tailed (not all 1 or 2 beads), with a hair ≥ 3 l0.

**Controls that must fail.** (i) growth ratio wall:drop = 1, so Q stays about 1; (ii) the drop made non-adhesive (A-A near 0, as in Vesicle turgor), so it rounds; (iii) A = B in the matrix, so no domains; (iv) P off, so no hairs; (v) bead noise at 4× to catch fold counts that are only jitter; (vi) a rigid wall (kb large), so λ_w grows past R and no folds appear.

## 6. Build order

0. **Kernel.** Cell list, determinism (two runs byte-equal), ledger residual 0 over 10^4 steps. Cheap test: a 200-bead run and a hash.
1. **Demixing alone.** A and B in a closed dish with no wall; domain size ξ versus time. Cheap: does coarsening stall at a size we can set? If not, no compartments.
2. **Skin on a drop, ledger off.** A fixed drop and a fixed-length loop whose rest length l0 is slowly raised by hand. Measure λ_w versus kb and adhesion and the l0 sweep. This is the decisive test for (a) and (d). If λ_w ∝ l0, stop and rethink.
3. **Real wall growth.** Lipid insertion and light. Sweep the wall:drop growth ratio on seeds 1–3.
4. **Hairs.** P, tips, nucleators. Test: hair length distribution with nucleator rate swept.
5. **Heredity and pinch.** Genes on beads, mutation, `mut` swept, and does a dumbbell form unaided?
6. **Small population** (10 to 30 bodies), confirmed on fresh seeds.

Each stage is run on seeds 1–3 and kept only if its bar passes. The bars are written before the run.

## 7. Cut and add

**Cut:** the per-material, ~100-parameter heritable table, and the separate primitive for membranes. Four materials, a four-byte gene on wall beads and one matrix are enough to show two nested scales. A 100-parameter table makes every negative result uninformative, since there is always another knob.

**Add:** spontaneous curvature c0 with an oriented wall (interior on the left, as in Vesicle). Without it, folding only goes one way, outward-inward symmetry is never broken, and blisters, buds and hairs cannot be told apart from noise. One extra parameter makes inward budding, lumens and surface hairs different outcomes of the same rule.

**Where I disagree with the owner's sketch.** (1) Folds come from a cohesive interior, not from a growing wall in a pressurised room. (2) Heredity sits on wall beads only. (3) Division is not an early target. (4) The first experiment should have no ledger and no growth chemistry, just the buckling length test (stage 2), because it decides whether this world has a second length at all.
