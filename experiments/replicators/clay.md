# Crystal genes (`clay`)

Cairns-Smith's clay hypothesis, in the concrete form of Schulman and Winfree's tile ribbons. Code:
`apps/lab/src/replicators/clay/world.ts` (rules), `observer.ts` (observer), `model.ts` (conditions, picture,
assay). Own tests: `apps/lab/test/replicators-clay.test.ts`.

## The rules

The tank is 96 x 96 cells on a torus. Loose tiles of six kinds sit in solution as counts per 8 x 8 region (144
regions, 8 of each kind per region at the start, 6912 loose tiles). Sixteen founder ribbons of six layers, each layer
the pattern `0 1 2 0` (red, amber, blue, red), are placed at random from the seed; placement draws the same numbers in
every condition. A ribbon is a stack of layers; each layer has four slots (width is fixed in every condition). A
ribbon takes up real cells, and two ribbons never overlap.

Every step, for every piece in slot order:

- **Attach (2 tries at each end).** Pick a slot. The open spot is one past the outermost tile of that slot at that
  end, and the tile there is the spot's template. A spot may run at most two layers past the last complete layer,
  and must be an empty cell. A loose tile arrives with chance `total / (total + 24)` (local region); its kind is drawn
  from the local counts by abundance. If it is the template's kind it sticks with chance `STICK[sb]/16`, where `sb` is
  the sum of its sideways bonds to tiles already in that layer (2/16 alone, 16/16 with strong neighbours on both
  sides): a new layer nucleates slowly and then zips across. A wrong kind falls off, except that with chance
  `mistake` (600 / 65536) it is let through to the same stick test. The new tile leaves the solution.
- **Detach (1 try at each end).** The outermost tile of a random slot falls back into the local solution with chance
  `DETACH[bond]/1024`, `bond` = along bond to the tile beneath (2 if same kind, 1 if a mismatch) plus its sideways
  bonds. A piece left without one complete layer falls apart and all its tiles return to solution. (This is a
  physical instability of a crystal nucleus; it has nothing to do with the observer's threshold of four layers.)
- **Snap (1 try).** A random junction between two complete layers breaks with chance `SNAP[s] x len x (len - 1)` out of
  2^24, where `len` is the number of complete layers (shear on a longer ribbon) and `s` is the junction strength:
  along bonds across it (2 per matching slot, 1 per mismatch) plus the mean sideways bonding of the two layers.
  `SNAP` halves roughly every 1.3 units of strength. The far layers become a separate piece in place; no tile moves
  or is copied.
- **Drift.** A piece of n tiles tries to move one cell in a random direction with chance 24 / (24 + n); it moves only
  if the cells it would enter are free.
- **Diffusion.** Each pair of neighbouring regions moves an eighth of their difference, per kind, toward balance.

Sideways bond strength comes from a fixed symmetric 6 x 6 table with values 1 to 3 (the tile chemistry; mean 1.89
over all pairs). Like-kind neighbours bond weakly (1); the pairs 0-3, 1-4 and 2-5 bond strongly (3). The founder's
three sideways pairs are all 2, so it sits near the table's average.

Matter is closed: `conserved()` = loose + crystal tiles, which never changes (checked every step in the own tests).
There is turnover: ends fall off and regrow, small pieces collapse, ribbons snap.

The heritable record is the cross-ways pattern. It is copied one tile at a time: each attach reads one template tile
and can fail, stick wrong, or be undone by a detach, so half-made layers are everywhere (ragged ends in the picture).

## What can vary and why it matters (evolve)

Nothing reads a pattern and rewards it. A pattern affects only rates of single-tile events:

1. **Supply.** A spot needing kind k fills at a rate set by the local count of kind k. The founder uses kinds 0, 1, 2,
   with kind 0 twice, so kind 0 runs short (in `nomut`, 471 loose kind-0 tiles are left at the end against 1152 of
   each unused kind, and the founder stalls near 50 replicators). A pattern that swaps in kinds 3 to 5 draws on an
   untouched pool. Because supply is closed and shared, a kind that becomes popular runs short in turn
   (frequency dependence).
2. **Sideways bonds.** Strong neighbours make a layer zip faster, hold end tiles on longer (lower critical
   concentration in a closed tank), and snap less (fewer new ends). Weak neighbours snap more, which makes more
   ends but more small pieces that collapse.

## Conditions

- `evolve`: mistake chance 600/65536, the chemistry table, loose tiles have kinds.
- `nomut`: identical, mistake chance 0. Copying is exact.
- `neutral`: same mistake chance, so wrong tiles still stick and are copied onward. Every sideways pair bonds with
  strength 2, and loose tiles are kind-blind: a loose tile arrives with the same chance as in `evolve` and is the
  needed kind with chance 1/6, otherwise one of the other five kinds at random (still subject to the mistake chance).
  So the kind a spot needs never changes whether or when it fills, and no pattern bonds, snaps or detaches
  differently. One thing stays the same as in `evolve` on purpose: a junction where a mistake sits (a tile on top of a
  different kind) has a weaker along bond, so it detaches and snaps a little more easily. That is not a heritable
  difference: the mismatch is a boundary between parent and mutant layers, it is never copied onward, and it applies
  equally to every mistake in every condition. This is the only way I found to remove the supply route exactly: with per-kind supply any pattern
  that uses a scarce kind fills more slowly. Neutral is not crippled: it holds 125 to 137 replicators and has more
  births than `evolve` (about 640 against 400 by step 30000).

The conditions differ only through one `Physics` object (`mistake`, `side`, `kindBlind`); there is no
`condition ===` test in the step.

## The observer

`observer.ts` reads the world and never writes to it. A **replicator** is a piece with at least 4 complete layers. A
**birth** is a snap that leaves two pieces with at least 4 complete layers each; the world calls a write-only
`onSnap(leftCore, rightCore)` log that only the observer reads. A **pattern family** is a layer's pattern read
either way round. Census columns: `replicators`, `births`, `pieces`, `loose`, `families` (effective number,
1 / sum of squared layer shares), `topShare`, `founderShare` (share of replicator layers with the founder pattern),
and three traits measured over the complete layers of replicators: `newKinds` (share of tiles of kinds 3 to 5),
`sideBond` (mean chemistry-table bond of sideways pairs, also evaluated with the real table in `neutral`), and
`kindsUsed` (distinct kinds per layer).

## The assay

`assay(seed, condition)` runs the condition for 30000 steps, then three times: cut 16 six-layer windows of complete
layers at random from the replicators (same shape and mass as the 16 founder ribbons), place them in a fresh tank
(fresh solution) beside 16 founder ribbons, one of each in turn with the half that goes first alternating, the
evolved stock tagged 1 and the founders 2, and run 8000 steps with mistakes off. A new tile inherits the tag of the tile it templated on; no rule reads tags (tested: scrambling
tags leaves the run identical). `share` = tagged-1 tiles / tagged tiles in replicators, averaged over the three tanks.
The tank uses the condition's own physics with mistakes off; for `neutral` the note also gives the share under
`evolve` physics.

## Results (final packet `runs/replicators/clay/packet-2`, 30000 steps, seeds 1, 2, 3)

Matter conserved in every run.

| | seed 1 | seed 2 | seed 3 |
|---|---|---|---|
| assay share, evolve | 0.965 | 0.982 | 0.955 |
| assay share, neutral (own physics) | 0.508 | 0.499 | 0.512 |
| neutral stock under evolve physics | 0.835 | 0.645 | 0.792 |

Null (founder stock against founder stock, 9 tanks each, `compare.ts`): 0.481 (sd per tank 0.052) under evolve
physics, 0.504 (sd 0.058) under neutral physics. Three tanks therefore carry a standard error of about 0.03.

Traits, start → step 15255 → step 30000:

| condition | sideBond | newKinds | kindsUsed | founderShare |
|---|---|---|---|---|
| evolve (3 seeds) | 2.00 → 2.66 to 2.69 → 2.77 to 2.79 | 0 → 0.49 → 0.49 to 0.50 | 3.0 → 3.5 → 3.2 to 3.3 | 1 → 0 to 0.004 → 0 |
| neutral (3 seeds) | 2.00 → 1.90 to 1.94 → 1.87 to 1.96 | 0 → 0.18 to 0.21 → 0.25 to 0.31 | 3.0 → 3.1 to 3.3 → 3.1 to 3.3 | 1 → 0.17 to 0.32 → 0.13 to 0.15 |
| nomut (3 seeds) | 2.00 throughout | 0 | 3.0 | 1 |

What happens in `evolve`, on every seed:

1. **First sweep, supply (to about step 10000).** Mutants that put kinds 3 to 5 in place of a kind-0 slot spread
   into the untouched supply; the founder pattern is gone by step 15000. `newKinds` rises to 0.5 (balanced use of
   the six kinds), `kindsUsed` peaks at 3.7. Loose tiles fall from 6900 to about 1100 because the tank can now use
   all six pools; `nomut` stays at 5500 loose.
2. **Second, slower change, bonds (to the end of the run).** Within balanced use, families with strong sideways
   pairs take over: `sideBond` keeps rising (2.66 at step 15000, 2.78 at 30000), `families` falls from about 12 to
   4 to 6, `topShare` rises, and `kindsUsed` falls back to 3.2 to 3.3 as `0 3 0 3` and `1 4 1 4` (all bonds 3, two
   kinds each) gain on `4 1 2 5` and `0 3 2 5` (bonds 3 2 3, four kinds). Seeds 1 and 2 end with the same four
   leading families (`4125`, `0303`, `0325`, `1414`): the same answer found twice from the same physics. My reading
   (not measured directly) is that the two-kind families cannot take everything because each would exhaust its two
   kinds; the leading families split the six kinds between them.

In `neutral`, variation is real (families rise to 22 to 29, the founder pattern drifts down to 13 to 15 percent),
but `sideBond` drifts slightly down toward the table mean 1.89 and `newKinds` creeps up by mutation pressure alone
(a random pattern has 0.5), at about half the evolve value at the end and much more slowly.

Extra head-to-heads (`node apps/lab/src/replicators/clay/compare.ts`, output in
`runs/replicators/clay/compare-2.txt`; same tank procedure, evolve physics, mistakes off, 3 tanks each):

| seed | evolve stock vs neutral stock | evolve @30000 vs evolve @15000 |
|---|---|---|
| 1 | 0.931 | 0.530 |
| 2 | 0.967 | 0.534 |
| 3 | 0.926 | 0.587 |

The first column answers the worry that any stock beats the founder monoculture just by using other kinds: evolved
stock also beats an equally diverse, drifted neutral stock. The second column says the late change is a real but
small improvement (each 0.53 to 0.59 against a 3-tank error of about 0.03).

## What I tried

- First tuning (detach rates 1.5 to 2.25 times higher): founders were near critical concentration and died out in
  `nomut` and `neutral`, survived only in `evolve` by mutating. Lowered detachment so the founder is viable in every
  condition and the tank fills to its matter limit.
- Assay with the evolved half always placed first in each pair (`packet-1`): the founder-vs-founder null came out
  at 0.544 under evolve physics (about 3 standard errors high; with alternation it is 0.481, so part of it was
  probably noise), so placement now alternates and the packet was rerun as `packet-2` (the dynamics and
  every census are identical between the two packets; only assay numbers moved: evolve 0.965 / 0.974 / 0.967 and
  neutral 0.539 / 0.560 / 0.526 in `packet-1`).
- `neutral` with per-kind supply kept and only the bond table flattened: rejected without running it, because a
  pattern using a scarce kind would still fill more slowly, which is selection.

## Known weaknesses

- **Founder baseline under evolve physics.** The founder is one pattern that shares one scarce kind with itself, so
  any stock that uses other kinds wins space beside it: neutral stock scores 0.65 to 0.84 against founders under
  evolve physics. The contract's assay is therefore read under each condition's own physics (neutral 0.50 to 0.51),
  and the evolve-vs-neutral head-to-head above is the stronger evidence that evolve stock is adapted, not merely
  different.
- **Mutation bias.** In `evolve` a wrong tile is drawn by abundance, so mistakes favour abundant kinds, which pushes
  `newKinds` the same way selection does. `sideBond` is not pushed this way (it rises in `evolve` while mutation
  alone pulls it toward 1.89, as `neutral` shows), and the assays carry the claim.
- **Neutral differs in its solution.** Kind-blind supply means loose tiles in `neutral` are fungible; it is the exact
  removal of the supply route, but it is a different chemistry, not just a switch on rates.
- **Width is fixed.** Width would change rates through geometry in every condition, so it cannot be made neutral; it
  is held at four slots everywhere.
- **Crowding.** By mid-run the tank is packed and pieces rarely drift; growth is then limited by free cells at the
  ends as much as by supply.
- **One kind of open-ended change.** The second phase is a slow settling toward a stable mix of strongly bonded
  families; there is no parasite or arms race, and the late-vs-mid head-to-head is only 0.53 to 0.59.
- **No tide.** Energy enters only as the thermal randomness of attach, detach and snap; there is no external cycle.
  Turnover is real (ends fall off and regrow, about 400 births per run, small pieces collapse), but the tank is
  close to a steady state once full.
- Three seeds only.
