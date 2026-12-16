# Sets that make each other (`sets`)

Code: `apps/lab/src/replicators/sets/` (`chem.ts` the chemistry, `world.ts` the physics, `model.ts` the observer,
picture, census and assay, `survey.ts` the helper that chose the chemistry and the founder). Own tests:
`apps/lab/test/replicators-sets.test.ts`.

The theme is collectively autocatalytic sets (Kauffman; Farmer and Bagley; Vasas, Fernando, Santos, Kauffman and
Szathmary 2012, "Evolution before genes"). No molecule copies itself and there is no template. A group of polymer
kinds that catalyse each other's formation from food is the replicator. It spreads through a lattice of wells as a
patch, and its heritable record is which self-sustaining set of kinds a patch runs. There are no walls, no genomes
and no division rule.

## Rules

**Parts.** Binary polymers of length 1 to 5: 62 kinds. Monomers `0`, `1` and the four dimers are the food. Every
well holds integer counts of every kind. The total number of monomer units is conserved exactly. `conserved()`
counts them, and it never changes in any run.

**Lattice.** 24 x 24 wells on a torus. Each well starts with 640 monomer units of food.

**Chemistry.** The chemistry is a fixed sparse table, drawn once from `CHEM_SEED = 104` with the knobs in
`CHEM_KNOBS`. It is the same in every run, seed and condition.
- For every join `a + b -> ab` that makes a kind of length 3 to 5, three draws each have chance 0.25 of adding a
  catalyst. The catalyst is a uniformly chosen kind of length 3 to 5, with rate constant `k = 2^u`, u uniform in
  0..7.
- Every cut point of every polymer gets the same three draws, at chance 0.1.
- No kind catalyses its own formation or its own cutting, so nothing in the table makes itself.
- The table has 206 edges.

**Each step, in every well:**
1. **Catalysed reactions.** Each join edge `c: a + b -> ab` fires `k * n_c * n_a * n_b / 2^17` times, and each cut
   edge `c: x -> a + b` fires `k * n_c * n_x / 2^14` times.
   - Stochastic rounding: the fractional part fires with that chance.
   - Firing is capped by what is in the well.
   - Catalysts are visited from a random starting kind.
2. **Food chemistry.** Monomers pair into dimers at `n_m * n_m' / 2^13`, and each dimer splits with chance 1/16. It
   is blind to everything else.
3. **Decay.** Every bond of a polymer of length 3 or more breaks with chance 1/256 per step, and the polymer falls
   back to monomers. This is the entropy drain that keeps food cycling. Energy is open (it is implicitly supplied to
   every join, as by activated monomers); matter is closed.
4. **Novelty** (`evolve` only).
   - About one well in 32768 per step gets an uncatalysed join of two randomly picked molecules, and as many get an
     uncatalysed cut of a random polymer at a random point.
   - This is the only way a kind can appear that the catalysts present do not make.
   - A new kind matters only if it closes a loop with what is there, or feeds on it.
5. **Diffusion**, molecule by molecule to the four neighbours, from a snapshot so the order of wells does not matter.
   - Food: half of each food kind leaves every step.
   - Polymers: one twelfth leaves every fourth step.

No rule reads the observer, a mark, or anything about "sets". A set exists only as counts that happen to keep each
other up. A copy of a set into a neighbouring well happens like this:
- Single molecules drift over a few at a time.
- They start catalysing there.
- Their products build up.
- Each event can fail: molecules decay, drift back, or arrive without the partners they need.
- The picture shows wells half taken over.

**Founder.**
- **The set.** `0101` catalyses `0101 + 0 -> 01010` (k 8), and `01010` catalyses `01 + 01 -> 0101` (k 32): a
  two-member loop fed by food.
- **How it was found.** `survey.settleFounder` adds each kind in turn to a 4 x 4 sea of food with novelty off. Of
  the sets that light, this one holds the most free food (432 of 640 units per well), so it is the weakest.
  Re-run on the final code, it returns exactly `0101 01010` with settled counts of 8 and 35 per well.
- **Planting.** Its settled composition (8 of `0101`, 35 of `01010`) is planted in 4 wells chosen by the run seed,
  paid for out of the well's own monomers.
- **Across conditions.** Founders are identical in all three conditions for a given seed.
- **Without variation.** With variation off it fills the lattice within about 1500 steps and then never changes.
  `foreign` stays 0 and there is one core on every seed.

## The chemistry: viable sets, a ladder, parasites

`survey.ts` perturbs settled sets: it adds 8 molecules of one absent kind to every well of a 4 x 4 world, settles
with novelty off for 3000 steps, and keeps results whose composition moved and whose free food dropped. Free food
per well is the strength measure: a set that holds food lower starves weaker sets, an R* rule.

On this chemistry, re-run on the final code, starting from the founder:

| from | kind added | resulting set (kinds >= 10% of polymer) | free food per well |
|---|---|---|---|
| (founder) | none | `0101 01010` | 432 |
| founder | `1100` | `110 0101 01010` | 375 |
| founder | `1001` | `110 01010` | 310 |
| founder | `11001` | `101 110 01010` | 270 |
| founder | `10010` | `101 110` | 256 |
| founder | `0010` | `101 110 1110 10000` | 244 |
| founder | `011` | `101 110 1110` | 232 |
| `110 0101 01010` | `10101` | `101 1110 01010` | 213 |
| `110 01010` | `10011` | `101 1110 10000` | 200 |
| `110 01010` | `00111` | `101 110 1110 01010 10000` | 201 |
| `101 110 01010` | `00001` | `101 1110 01010 10000` | 202 |

So there are many distinct viable sets of different strength (free food from 432 down to 200), reachable by single
additions: a ladder about two rungs deep below the founder.

**The stronger sets are the founder core plus new loops.** `survey.roles`, counting kinds down to 0.3% of polymer,
puts `0101` and `01010` in the core of every stronger set, together with new members such as `101`, `10000`,
`11010`, `1110` and `01011`.
- I stripped `0101` and `01010` from each settled stronger set (the six L1 rows) and let it settle again. Two died
  out entirely, three fell back to the founder set (they still make the founder's kinds and the founder loop
  regrows), and one fell back to a weaker extension, `101 110 01010`.
- So these sets depend on the founder's loop. This is Vasas et al.'s picture: a core with attached loops, where the
  attached loop is the heritable variant.

**Parasites.** `roles` also finds kinds that the set makes and that catalyse nothing it needs: `110`, `10110`, `000`,
`0000`, `1000`, `01100`, `10100` and `00101` in various sets. `110` is among the most abundant kinds in every evolved
world. The founder alone has none.

**How the chemistry seed was chosen.** I ran this screen on 200 chemistry seeds at join chance 0.2, and on 150 each
at 0.25 and 0.3. In most chemistries nothing ignited from food, or a set ignited and nothing one step away beat it.

| join chance | seeds | ignited | had a stronger set one step away |
|---|---|---|---|
| 0.2 | 200 | 17 | 4 |
| 0.25 | 150 | 26 | 10 |
| 0.3 | 150 | 49 | 11 |

Seed 104 at 0.25 was picked because it had the deepest ladder in that screen (three levels; two on the final code) and because its founder is a clean
fixed point (composition drift 0.02 between 3000 and 4500 steps).

Provenance: these screens were scratch scripts outside the repo, built on the same `World` and the ideas now in
`survey.ts`.
- They ran with a 16 times higher novelty rate (one event per 2048 wells per step), and the "ignited" column counts
  sets lit by novelty from bare food at that rate.
- They used an earlier catalyst visiting order.
- Only the ladder table above was re-run on the final code.

**A false ladder, before this.**
- Chemistry 6, at join chance 0.2 and a quarter of the units per well, showed a clean three-step succession in
  `evolve`.
- `nomut` reproduced it exactly: the founder I had planted then, the richest well caught mid-succession in a
  novelty run, was simply unfolding its own catalytic closure.
- After that I required the founder to be a nomut fixed point and screened by perturbing it.
- Denser tables (1.5 catalysts per reaction) gave one giant network that everything fell into. Sparser tables at
  length 6 gave no viable sets at all.

## Conditions

- **`evolve`**: chemical novelty on, as above.
- **`nomut`**: no novelty. The founder fills the lattice and nothing new can ever arise.
- **`neutral`**: no chemical novelty. Instead the same number of novelty events per step give one randomly chosen
  polymer molecule a different **mark** (8 values).
  - Marks are inherited: a product built on a polymer keeps that polymer's mark, a product built from food alone
    takes a mark drawn from its catalyst's molecules, and cut pieces keep the cut molecule's mark.
  - No rate reads a mark. Marks are kept with their own Rng, so the counts in `neutral` are bit for bit the counts
    of `nomut` on the same seed; a test checks this.
  - So variation arises and is inherited at the same event rate as in `evolve`, and it cannot change any rate. It is
    a neutral-marker control.
  - Marks show in the picture (each mark turns a kind's hue) and in the census (`remarked`, `cores`).

**What I tried first for `neutral`, and why I dropped it.** First I followed the brief's example: every edge runs at
one shared rate constant (the table's mean, later its median), wiring unchanged.
- On chemistry 6 that made a different, more fertile world: occupancy 0.60 against 1.00.
- On this chemistry it gave a lattice where almost every well had its own many-kind mixture.
- Lifting the weak edges to the mean lights loops that are dead in the real table, so structure still picks winners.
  It was neither neutral nor the same world.
- The marker control is stricter. Its weakness is that its variation is not chemical: a neutral mark is not a new
  kind.

## Observer

`model.ts`, read-only, updated inside `step()` every 25 steps; it draws no random numbers.
- **Core of a well.** The observer keeps a moving average of polymer units per kind. The core is the set of non-food
  kinds that hold at least a tenth of the well's polymer units, in wells with at least 64 polymer units. In
  `neutral` the commonest mark on those molecules is added to the identity.
- **Held core.** A core becomes the well's held core once it is seen 3 observations running.
- **`replicators`.** Connected patches (4-neighbour, size >= 2) of wells holding the same core.
- **`births`.** A well taking up a held core it did not hold before: a set spreading into a well, or a new set
  arising there.
- **`novel`.** Core identities never seen before in the run.
- **`cores`.** Identities held by at least 3 wells; this is the diversity number.
- **`topShare`.** The commonest identity's share of occupied wells.

Traits in the census:
- `food`: free food units per well. This is the R* phenotype of the resident sets: lower means stronger.
- `tableK`: mass-weighted mean table rate constant of the polymer kinds present.
- `foreign`: share of polymer units in kinds that are not the founder's.
- `meanLen`: mass-weighted polymer length.
- `remarked`: share of polymer units carrying a non-founder mark (`neutral` only).
- `coreSize`: kinds in a held core.

**Picture.** 24 x 24 wells at 16 px. Each kind has a fixed hue (golden-angle steps), and a well is the mass-weighted
mix of its polymers' hues.
- The founder is green (`#4ecc0a`).
- The stronger sets grown on it are pale cyan and green mixes (`#9ff5ee`).
- Other sets have other hues, for example pink (`#ff78e0`) for one rich in `100` and `00100`.
- A different set is a different colour; a mixed well is paler.
- Brightness is polymer mass.
- Dark blue is food with little polymer.

## Assay

`assayWorlds(seed, condition)`:
1. **Stocks.** Run `condition` for the movie length (6000 steps). Run `nomut` on the same seed for as long; that is
   the founder stock, mature and fully spread.
2. **Planting.** Build a fresh 24 x 24 world.
   - Left half: the polymers of the end-of-run world's left-half wells, with hidden mark 1.
   - Right half: the founder stock's right-half polymers, with mark 0.
   - Each well's food is refreshed to a sea of monomers (topped up to 640 units).
3. **Run.** 3000 steps with variation off and the real table.
4. **Share.** Mark-1 polymer units over all polymer units.

The note gives the share at planting, which is above 0.5 in `evolve` because the evolved sets hold more polymer per
well. It also gives the founder kinds' share of polymer at the end, a type-based check that reads no marks.

**How marks pass on, and a change I made after seeing results.** In the first packet (`packet-1`) a product took its
catalyst's mark. That gave evolve assay shares of 0.889, 0.325 and 0.143.
- Tracing seed 3 showed what happened. The evolved type won outright: founder kinds fell from 51% of polymer to 12%
  everywhere, and the right half filled with evolved kinds.
- The marks said the opposite, because the stronger sets contain the founder's own kinds (`0101`, `01010`) as
  members.
- An invading set is built in the invaded well by the residents' founder-marked catalysts, so catalyst lineage
  credited the takeover to the founder.

I changed the rule to material lineage: a product descends from the polymer it was built on, and from its catalyst
only when it was built from food alone. Under the new rule the same seeds give 0.924, 0.868 and 0.972. Controls,
none of which can favour either half:

| control | share |
|---|---|
| founder stock against founder stock (`nomut` end against `nomut` end), seed 1 | 0.492 |
| evolved stock planted on the right instead of the left, seed 2 | 0.927 (against 0.868 on the left) |

The `neutral` assay is the same computation as founder against founder. A `neutral` run's counts equal `nomut`'s,
and the assay re-marks everything, so `neutral` seed 1 also gives exactly 0.492. It is one control, not two.

Judges should weigh that this rule was chosen after seeing the first numbers. The reason is above. The type-based
founder-kinds number in the note does not depend on it.

## Results (final packet: `runs/replicators/sets/packet-3`)

Matter conserved in every run. Wall time 4 min 6 s on a shared, loaded machine (127 s of CPU). `packet-3` was made
with the final code. It is byte-identical to `packet-2` in every census and assay: only the legend text changed
between them.

| seed | evolve assay share | neutral assay share | evolve share at planting |
|---|---|---|---|
| 1 | 0.924 | 0.492 | 0.711 |
| 2 | 0.868 | 0.504 | 0.661 |
| 3 | 0.972 | 0.504 | 0.556 |

In `evolve`, founder kinds make up 0.094, 0.099 and 0.126 of polymer at the end of the assay; in `neutral`, 1.000.

Traits. Values at step 0 are the planted founder; "sweep" is the first census row where `foreign` > 0.5.

| condition | seed | sweep | food start, end | tableK start, end | foreign end | meanLen start, end | cores end |
|---|---|---|---|---|---|---|---|
| evolve | 1 | step 1933 | 639, 236 | 18.2, 42.4 | 0.888 | 4.85, 4.09 | 19 |
| evolve | 2 | step 407 | 639, 220 | 18.2, 42.4 | 0.899 | 4.85, 4.15 | 22 |
| evolve | 3 | step 509 | 639, 221 | 18.2, 41.8 | 0.909 | 4.85, 4.13 | 22 |
| nomut | 1, 2, 3 | none | 639, 432 to 433 | 18.2, 18.3 | 0 | 4.85, 4.84 | 1 |
| neutral | 1, 2, 3 | none | 639, 432 to 433 | 18.2, 18.3 | 0 | 4.85, 4.84 | 1 |

- **Food.** Free food is 639 at step 0 only because the founder has not spread yet. Once it fills the lattice it
  holds about 432; the evolved sets hold 220 to 236.
- **`neutral`.** It reaches `remarked` 0.008 to 0.009 by the end: marks arise and persist as a small minority
  carried by descent, but none drifts to a patch-level majority in 6000 steps.
- **After the sweep in `evolve`.** Food and `tableK` wobble within a few percent (for example seed 1: food 248 at
  step 3051, 221 at 4475, 236 at 6000). There is no clear second rung.

Pictures (`sheet.png`):
- `nomut` and `neutral` stay the founder's green throughout.
- In `evolve` the founder fills the lattice green, then a paler cyan and blue mix of new sets takes over from one or
  two spots.
- Later a pink patch (a set rich in `100` and `00100`) grows inside a cyan ring (seed 1 centre, seed 3 top right).
  Dark starved areas open at the edges, and on seed 3 they are partly recolonised in the last frame.

## What this shows, and its limits

- **Selection on heritable variation, through the physics only.**
  - In `evolve`, rare uncatalysed events make new kinds. Some close loops onto the founder core that hold free food
    lower (432 down to about 220 units per well); those extended sets spread as patches and replace the plain founder
    everywhere.
  - Founder kinds drop from 100% of polymer to about 10%, and `tableK` rises from 18 to about 42.
  - Nothing reads a trait. The stronger set wins only because it draws food below the founder's break-even level.
  - In `nomut` nothing changes. In `neutral` the counts are exactly `nomut`'s, and marks only diffuse.
- **Heredity is attractor heredity, and it is short.** What a well inherits from its neighbours is which set it runs.
  - The chemistry has only a few viable sets reachable from the founder, so the ladder is about two rungs. On the
    lattice the climb happens in effectively one sweep (`foreign` passes 0.5 at step 1933, 407 and 509).
  - After that the evolved world settles into a shifting mosaic of related sets (`101 110 1110 01010 10000` and
    subsets). In a longer look at seed 1, `01010` faded slowly (from about 19% of polymer to under 8%). There is no
    clear second sweep.
  - This is the limit the literature describes (Vasas et al. 2012): a fixed chemistry has a fixed small menu of
    attractors, and once the best reachable one is in place, change stops being cumulative.
  - Free food is not a clean fitness measure here. Parasite kinds also lock up units as polymer, so part of the lower
    free food is parasite mass. What the assay and the founder-kind collapse show directly is that the extended sets
    displace the plain founder.
- **Late change is ecological, not a new rung.**
  - Strong sets pull matter toward themselves: slow polymers hold units that fast food brings in.
  - At the end of seed 1, a centre well holds 785 polymer units (26 kinds, mostly `1110`, `10111`, `0000` and
    `01011`). Dark edge wells are down to about 260 units in total, almost all free food.
  - Starved areas open and are partly recolonised (seed 3), and a pink patch grows on seed 1.
  - That is frequency dependence through the closed matter supply, but I did not show it is heritable change rather
    than spatial ecology.
- **Descent, and how the first variant arises.**
  - **Founder background.** From a founder-filled lattice (the `nomut` state at step 1500, then novelty on), the
    stronger sets pass half of polymer within 300, 800 and 900 steps on seeds 1 to 3, and hold 0.87 to 0.90 at the
    end.
  - **Where the variant appears in the packet runs.**
    - Seed 1: the first well with at least 100 polymer units of non-founder kinds appears at step 1675 on a full
      founder lattice, in a well holding 150 founder units.
    - Seed 3: at step 300, in a founder well (247 founder units, 508 of 576 wells occupied).
    - Seed 2: at step 125, in a well holding only 9 founder units, while the founder occupied 166 of 576 wells.
    - So on seeds 1 and 3 the variant arose inside founder patches. On seed 2 it arose at the edge of the founder's
      spread, from a trace of founder molecules.
  - **Bare food** (five runs, no founder, novelty on). Three lit; two (seeds 1 and 4) lit nothing that lasted in 6000
    steps. In every run that lit, the founder's own set lit first (founder kinds 0.92 and 0.38 of polymer on seeds 5
    and 3 at first light), and the stronger extension followed.
  - Together with the stripping test above, the evolved sets are modifications of the founder core, not independent
    origins. I have not ruled out that rare de novo origins also feed in.
- **Neutral inheritance, checked by arithmetic.**
  - About 211 re-mark events per run (2 x 576 / 32768 per step x 6000), over about 24,800 polymer molecules, is
    0.85%. `remarked` ends at 0.8 to 0.9%.
  - If a mark died with its molecule (a lifetime of roughly 64 steps), the standing share would be about 0.01%. The
    roughly hundredfold excess is inheritance through descent.
  - No mark reaches a patch majority in about 90 molecular turnovers, which is what neutral drift predicts.

## Known weaknesses

- The chemistry seed was chosen by a screen for chemistries with a ladder; most random chemistries have none. The
  screen's numbers come from scratch scripts, at 16 times the final novelty rate.
- Observer identity flickers in mixed wells, so `births` and `novel` are inflated. Patches of the same set split
  into many near-identical identities, which is why `cores` sits around 20 and `topShare` around 0.2 in `evolve`.
  The picture uses a continuous colour mix to avoid this, and the type-level traits (`food`, `foreign`, `tableK`)
  are the reliable numbers.
- The `neutral` control varies marks, not kinds: it shows drift without rate effects, but not "new kinds that happen
  to be neutral".
- The assay's marking rule was changed after the first packet (see above).
- The evolved half starts with more polymer than the founder half (share at planting 0.56 to 0.71). The rise from
  there to about 0.9, together with the collapse of founder kinds, is the evidence of advantage, not the share
  alone.
- Runs take about 8 s of CPU each (6000 steps); the packet's wall time depends on machine load.
