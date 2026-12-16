# Fold council, round 2 — Gemini

## Q1. Separation and mixing: Hair traction

**Rule** (`fiberForces()`, after the hinge force):
1. For each rooted hair (`mat[k] === MP`, `side[k] >= 0`, `sideDir[k] === 1`), walk `m` along `next` up to `hairPullCap` beads (starting `from = side[k]`).
2. Add outward pull `fHair` to `fx[m], fy[m]` along `(x[m] - x[from], y[m] - y[from]) / len`.
3. Existing `ks` springs transmit tension to the root wall bead; `moveGrains()` blocks wall crossings.
4. No chemotaxis code is added: `extendTip()` requires `food[c] > 0` while `kdFiber` trims chains everywhere, keeping hairs long on food-facing sides and short on depleted sister-facing sides.
5. After a pinch, the bare neck and hairy far side pull sisters apart immediately.

**Dials** (2, default off): `fHair = 0` (probe `0.002–0.004`), `hairPullCap = 24` (caps root tension). O(nFiber), `+ − × ÷ sqrt` only, zero RNG draws, bit-identical at `0`, ledger unchanged.

**Predicted selection:** **`G_HAIR` rises** (reversing S5's −0.31 cost). Hairs buy escape from depleted clumps and tracking of drifting light (`patchSpeed = 0.004`, matched at `~0.8` net thrust on a 200-particle body).

**Falsifying control:** Compare against `fHair = 0` and the neutral twin: sister distance and founder mixing must exceed `fHair = 0`, and live `G_HAIR` must beat `fHair = 0`, neutral, and `G_MARK` (a `lightPatches = 0` run separates patch-tracking from clump escape).

**Likely failure / gaming:** (1) *Symmetry lock*: dense hairs pull radially on all sides, cancelling drift and risking `rupture`. (2) *Wall-growth re-selection*: under plentiful light, sessile high-`G_WALL` lines still out-breed crawlers spending food on P beads. (3) *Mass drag*: speed scales as `F / M`, so heavy bodies stall while tiny fragments zip away.

## Q2. Shape matters: Curvature-fatigue wall death

**Rule** (`deaths()`, wall loop):
1. When `kdBend > 0`, for each W bead `i` (`q = prev[i]`, `j = next[i]`), compute unit bond vectors `u1 = (x[i]-x[q], y[i]-y[q])/l1` and `u2 = (x[j]-x[i], y[j]-y[i])/l2`.
2. Let `turn2 = (u2x - u1x)^2 + (u2y - u1y)^2` (`0` straight, `~0.03` on an R=12 circle, `~0.16` on a wide lobe, `2–4` at hairpins).
3. Test `erand() < kdWall + (turn2 > bendFree ? kdBend * (turn2 - bendFree) : 0)`.
4. Call existing `wallDeath(i)` (exact waste ledger; sub-`minBeads` loops dissolve).

**Dials** (2, default off): `kdBend = 0` (probe `~5e-4`), `bendFree = 0.5` (turns below ~41° pay nothing). O(nWall), `+ − × ÷ sqrt`, bit-identical at `0` (same `erand()` stream).

**Predicted selection:** **`G_KB` rises**. Stiffer walls suppress sharp kinks and form wider, smoother lobes (at `kbMax = 0.055`, bodies still fold and pinch). Holds with `G_WALL`/`G_GRAIN` fixed (D26); if free, `G_GRAIN` leans up too.

**Falsifying control:** Matched flat-death control (`kdBend = 0`, `kdWall` raised to match mean wall death rate) plus neutral twin: `G_KB` must rise only under curvature-weighted death, not higher turnover.

**Likely failure / gaming:** (1) *Division freeze*: excessive `kdBend` kills pinch necks, leaving non-dividing round blobs (`G_WALL` collapses). (2) *Corner refusals*: `wallDeath` refuses deletion if a grain lies in triangle `(q, i, j)`. Above 90° (`turn2 > 2`), a grain at `≥ rp = 1` cannot fit in `(q, i, j)`, and inward clefts are empty—so sharp hairpins and clefts still die, while moderate convex corners (45°–90°) are partially shielded.

## Build first

**Build Q1 (hair traction) first.** Until sisters separate and lines mix, any Q2 shape test is swamped by founder position luck and kin-only crowding. Hair traction is five lines in `fiberForces()`, visibly breaks up S4/S5 clumps, and tests non-growth selection (`G_HAIR` up) immediately—giving Q2 a mixed, competitive dish for `G_KB`.
