# Fold world: spec v1 (2026-12-15)

Merged from the three council seats (`council/claude.md`, `council/codex.md`, `council/gemini.md`) and the mechanics
research (`RESEARCH.md`). Decisions and their reasons are in `DECISIONS.md`. Every number here is a starting dial:
dials move only on calibration seeds (11, 12, 13) and are frozen in `DIALS.json` before a gate seed is run.

## What exists

A closed 2D dish. One particle record with a material:

- **W, wall bead.** Lives in closed oriented loops (interior on the left going `next`), as in Vesicle. A wall bond is
  a barrier: no grain crosses it. Each W bead carries 8 bytes of heredity (`types.ts`).
- **A and B, grains.** Free particles. They push each other apart at short range and attract at mid range by a
  symmetric affinity matrix. A sticks to itself and to the wall; B sticks to itself and avoids A and the wall.
- **P, fiber bead.** Lives in open chains. A chain is rooted on one wall bead (`side`), on the outer face (a hair) or
  the inner face (a strut), and grows at its free tip. P beads copy the bytes of the wall bead that started them.
- **Food and waste**, integer counts on a grid. Walls do not stop them.

No body, organism, species or division is declared. A body is whatever a ring of wall bonds encloses.

## Numbers and reproducibility

Positions are float64. The step uses only `+ - * /` and `Math.sqrt` (and `Math.floor`/`Math.imul` on integers), so a
run is reproducible bit for bit on any JS engine, as Vesicle is. Random draws come from seeded integer streams (one for
motion noise, one for events), never `Math.random`. Force accumulation and event order are fixed (slot order).
Counts are integers. **Matter = live particles + Σ food + Σ waste, and it never changes.** Every event moves exactly
one unit: a birth takes one food from a grid cell, a death puts one waste into the cell under the particle.

## Forces (overdamped: position += clamp(force + noise))

1. **Grain and bead pairs** not bonded to each other, within `rc = 2σ` (σ = 1.6): soft core `kRep·(1 − r/σ)` outward
   for r < σ; for σ ≤ r < 2σ a tent well of height `eps[mi][mj]` (positive = attraction) peaking at 1.5σ. Starting
   matrix (symmetric):

   |   | W | A | B | P |
   |---|---|---|---|---|
   | W | 0 | 0.5 | −0.3 | 0.1 |
   | A |   | 0.6 | −0.2 | 0 |
   | B |   |   | 0.6 | 0 |
   | P |   |   |   | 0.2 |

   W–W pairs feel no pair force at all (wall/wall contact is rule 3 only), so the pair range σ adds no stiffness that
   depends on the bead spacing. W–grain attraction acts only on the inner
   face (the grain is on the left of the bead's bonds), so a wall does not glue itself to another body's contents.
2. **Bonds.** Stretch: spring `ks·(l − l0)` on `next`/`prev` and on `side`. Bend on every W bead and every interior P
   bead: `kb_i · (x_prev − 2x_i + x_next − c0_i · l0 · n̂_i)` with the reaction shared by the two neighbours, where
   `kb_i = kbMin + (kbMax − kbMin)·gene[G_KB]/255` for W (a fixed `kbP` for P), n̂ the inward normal and
   `c0_i = c0Max·(gene[G_C0] − 128)/128`. A root P bead is pulled toward the point `l0` along the wall's outer (hair)
   or inner (strut) normal from its W bead (`kHinge`), reaction on the W bead.
3. **Wall as barrier.** Port Vesicle's mechanics unchanged in kind: wall bonds repel grains and P beads closer than
   `rp` (force capped at `beadCap`), wall bonds repel non-adjacent wall beads closer than `rw`, a grain or bead move
   that would cross a wall bond is rejected, bead moves are limited so a wall cannot sweep over a grain. Wall/wall
   contact skips bonds fewer than `ceil(2·rw/l0) + 1` hops along the loop from the bead, so it too adds no bending
   stiffness at small `l0`. A weak
   ambient pressure `pOut` presses walls inward. Hair roots are exempt from the barrier of their own wall bead's two
   bonds only.
4. **Pinch and rupture.** Vesicle's `tryPinch` (a wall bead meets a non-adjacent bond of its own loop, interiors
   facing, both sub-loops at least `minBeads` and `minArea`) reconnects one loop into two. Beads and contents stay
   where they are. A loop with `burstRun` bonds in a row stretched past `sBurst` ruptures: its beads become waste.

## Growth, all catalysed by wall beads (and fiber tips), one food unit per birth

`a(g) = g/255`. A wall bead only catalyses while it has **company**: at least `needA` A grains within `rCat` on its
inner face (`needA` = 0 turns the requirement off, as a control). This is the interior's job: a wall with no A behind
it, or one that has lifted off its contents, stops growing. (B has no job in v1; see DECISIONS D10.)

Each step, each W bead `i` with company, in slot order, with food in its grid cell:

- **Wall.** With probability `kWall·a(gene[G_WALL])`, if bond (i, next) is at least `minSplit·l0` long: take one food,
  insert a W bead at the bond's midpoint. The new bead copies all 8 bytes as one block from `i` or `next` (even
  odds); each byte then shifts by ±1..`mutStep` with probability `mut`.
- **Grains.** With probability `kGrain·a(gene[G_GRAIN])`, if fewer than `crowdCap` grains lie within `rCrowd` of the
  spot one σ inside the wall at `i`: take one food, put a grain there, B with probability `gene[G_BSHARE]/255`, else A.
- **Fibers.** If `i` has no `side`: with probability `kHair·a(gene[G_HAIR])` start a hair (root P bead one `l0` outside),
  else with probability `kStrut·a(gene[G_STRUT])` start a strut (one `l0` inside); one food each; the placement must
  not cross a wall bond.
- **Tips.** A free P tip with food in its cell extends by one bead along its tangent with probability `kTip`, if the
  new bond crosses no wall bond and the chain is shorter than `maxChain`.

Death: a grain becomes waste with probability `kdGrain` per step; a P bead with `kdFiber` (the chain is cut there, and a
piece with no root keeps existing until it decays); a W bead with `kdWall` (its neighbours are joined; a loop below
`minBeads` dissolves to waste; a fiber on a dead wall bead loses its root). Light turns waste to food with probability
`kLight` per unit per step in lit cells (uniform, or Vesicle's drifting patches). Food and waste diffuse by Vesicle's
integer rule.

## What was cut, and why

- The ~100 heritable parameters per material (all three seats): with that many dials every negative is uninformative.
- Genes on grains (all three seats): a grain has no parent that survives mixing. Heredity lives in the wall.
- A separate membrane primitive (Claude, Gemini): a membrane is a closed chain of the one bead type.
- Free P grains that polymerise anywhere, branching, fiber rings, fibers as grain barriers (septa), inner-face
  tethers (Codex), self-shaded light (Gemini), permeability genes. Each is a named reserve move if a bar fails for
  the reason it addresses; none is in v1.
- Vesicle's lipid field and tension-favoured insertion: growth must continue under compression or nothing folds
  (Codex).

## Stages, each with its gate (bars in BARS.md, written before the runs)

- **S0 kernel.** Determinism (two runs, same digest), ledger exact every step, no grain ever crosses a wall.
- **S1 demixing.** A and B alone in a dish separate into domains.
- **S2 skin on a drop.** A fixed drop of grains, wall growth only (`G_GRAIN` = 0). Does the wall fold, and is the fold
  wavelength set by stiffness and not by the bead spacing (the `l0` sweep)? This decides whether the world has a second
  length at all. If it fails: stop and use a reserve move.
- **S3 the owner's first experiment.** One wall, A and B, fibers on; sweep the wall : grain growth ratio with the
  ledger exact. Folds, chambers, differentiation, appendages?
- **S4 heredity and division.** Mutation on. Do bodies divide by pinching, and do daughters resemble parents?
- **S5 evolution.** A small population under patchy light with a neutral twin. Do the read bytes move beyond drift?

## Changing the bead spacing at fixed physics (the S2 sweep)

Derived here, not left to the builder. The bend force is the second difference, so the bending modulus per unit length
is `kb·l0³`; the stretch modulus is `ks·l0`; wall–grain adhesion per unit length is `eps[W][·]/l0`. Halving `l0`
therefore means `kb × 8`, `ks × 2`, `eps[W][A]` and `eps[W][B]` × ½, with `rp`, `rw`, σ, `pOut` (already per length) and
the per-bead insertion probability unchanged (twice the beads, each inserting at the same rate, is the same growth per
length). Drag per length doubles, so the fine run relaxes more slowly: the growth-off tail is doubled for it.
`FoldWorld.rescale(params, factor)` returns the scaled dials and a unit test pins the three exponents.

## Build split

Built first, up to S2: wall, grains, pair forces, barrier, insertion, grain production, company, decay, light,
diffusion, bytes copied and mutated, ledger, measures, stills. Held until S2 gives a verdict: fibers, pinch, rupture.

## Added in phase 2 (all off by default; 2026-12-15 to 16)

Each rule below was added after S5 and is off at its default. Off, it takes no draws and changes no arithmetic, so
every earlier run replays bit for bit.

- **Hair thrust** (`thrust`, default 0). Each outward root fiber bead pushes the wall bead it is rooted on with force
  `thrust` along root → wall bead, through that bead's usual move clamps; no reaction on the fiber (the medium takes it)
  and no draws. Used by S6 (0.12).
- **Self-shading** (`kShade` default 0, `shadeN0` 4, `shadeFloor` 0.1). When light runs, live particles are counted
  per food cell and each cell's light rate is multiplied by `max(shadeFloor, 1 / (1 + kShade·n / shadeN0))`, rounded
  by the same one draw. With `kShade` 0 the plain light loop runs. Scouted as S7 and dropped.
- **Wear at sharp bends** (`kdBend` default 0, `bendFree` 0.5). A wall bead's death probability per step becomes
  `kdWall + kdBend·(turn2 − bendFree)` when `turn2 = |u2 − u1|²` of its two bond directions exceeds `bendFree`,
  capped at 1, tested with the one wall-death draw the bead already takes; deaths from wear are counted in
  `events.bendDeaths`, which exists only when `kdBend > 0`. With `kdBend` 0 the plain wall-death loop runs. Scouted as
  S8 and dropped.
- **Mutation mask** (`mutMask`, default 255). Bit k set: byte k may shift on a copy. A masked byte still takes all
  three mutation draws and only drops the shift, so a masked run keeps the event stream of the unmasked one. S6, S7,
  S8 and S9 use 252 (the two growth bytes never shift).
- **Equal growth** (runner only, `tools/fold/run.ts --equal-growth`, default from the stage). In a population every
  founder gets the base wall and grain bytes (0 and 1); the standing-variation draws for all eight bytes are still
  taken first, so bytes 2 to 7 are what they would be without it. Not a kernel rule: the world is unchanged.
