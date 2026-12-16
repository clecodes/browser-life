# Round 28 (`giant`) — Council Synthesis

## Seat 1: Multi-Scale Gape Ecology (Opus 5.5)
- **Physical cube-root scaling (`mass 1..128`):** Replace linear `44 + 6m` radius with `bodyRadius(m) = 44 * cbrt(m)` (`~5.04×` linear span from `mass 1` to `mass 128`). Lift all `< 24` growth caps to `MAX_MASS = 128` (`divMass ∈ 4..128`, even steps).
- **Mass-and-jaw gape:** `predatorGape` scales with `cbrt(m_pred)` times a continuous nondecreasing jaw factor, so gigantism genuinely expands mouth capacity.
- **Scale-free 2-hop colonial projection:** Instead of a fixed 260u cutoff that breaks at `mass 128`, include live connected neighbors within **2 stolon hops** of the target zooid (at most 10 zooids since degree ≤ 3).
- **Whole engulfment vs 1-unit nip:** When `wProj <= gPred` and predator free gut capacity covers `prey.mass`, engulf the prey whole (transferring all `prey.mass` structural units into predator gut, fitting prey gut items into remaining room and expelling overflow as motes, incrementing handling cooldown by `prey.mass >> 1`, and immediately rebuilding live components). Oversized prey remain eligible for 1-unit nips.
- **Controls:** `evolve`, `gape_free` (`G = ∞`, isolates mouth geometry from gut capacity), `solitary_only` (adhesion disabled, `stickProb` neutral drift baseline), `mass_capped` (`MAX_MASS = divMass_max = 24`).

## Seat 2: Physics & Skepticism (Sol 6.1)
1. **Physical geometry:** Verify `d(m) = d1 * cbrt(m)` across every integer mass `1..128` (`d(128)/d(1) = cbrt(128)`). Compute colony width from live connected silhouettes projected perpendicular to the **full 3D** attack vector (invariant under rigid 3D rotations; distinguishes broadside, end-on, and vertical configurations).
2. **Engulfment vs nipping:** Equality `wProj === gPred` passes; `wProj > gPred` fails engulfment and falls back to 1-unit nip. Never use component-size immunity flags or approximate engulfment via higher nip probability.
3. **Exact matter & immediate gut bounds:** Zero-tolerance integer conservation across all pools after every atomic event (`1..128`); immediately expel excess gut items 1-for-1 as waste motes after every mass reduction (bites, starvation, matter sharing, division); resolve mass-zero death once.
4. **Live graph:** Death or severing immediately prunes links and rebuilds `compId`, `compSize`, `context`, degrees, and division bookkeeping before any subsequent same-tick attack or division; enforce degree ≤ 3, acyclicity, and independent union-find match.
5. **Fair controls:** Identical paired seeds, founders, resources, mutation opportunities, and handling/drag costs; report engulfments and nips separately plus realized mass distributions.

## Council Resolution
Adopt `mass 1..128` (`bodyRadius(m) = 44 * cbrt(m)`), full 3D attack-plane projected width over live 2-hop stolon neighbors, true whole-engulfment vs 1-unit nip resolution with conserved gut transfer & overflow expulsion, atomic live graph + `context` + division-bookkeeping rebuild on every death/sever, and all 4 paired arms (`evolve`, `gape_free`, `solitary_only`, `mass_capped`).
