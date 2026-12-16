# Round 1 · Ballast · plan

[Brief](brief.md) · [What is supplied](../../SCAFFOLD.md) · Council: [evolution](council-evolution.md) · [physics](council-physics.md) · [ecology](council-ecology.md) · [development](council-development.md) · [architecture](council-architecture.md) · [visual](council-visual.md) · [skeptic](council-skeptic.md) · [wildcard](council-wildcard.md) · [sources](council-librarian.md) · Plan review: [Opus](plan-opus.md) · [Sol](plan-sol.md) · Code review before the panel: [Sol](prepanel-sol.md)

**If this works completely, you will see** a tank that starts with one kind of small pale drifter eating falling particles and, days later, holds pale round bodies under the surface, dark heavy bodies on the sand and a middle class cropping the leaf tips, each born from the same ancestor, with the first leaf bite and the first body bite as events you can find on the timeline.

## Candidates

Nine seats answered alone. Their proposals reduce to five materially different mechanisms. Scores are 0 to 2 for simplicity, generative potential, evolutionary openness, ecological consequence, visual potential, feasibility and falsifiability, in that order.

| | Candidate | Seats | Scores | Verdict |
|---|---|---|---|---|
| A | **Matter with two physical states.** A body is made of oil (fresh, buoyant, the energy reserve) and bone (spent, dense, lets it bite). Composition decides both where a body rests for free and what it can break. | evolution, ecology | 2 2 1 2 2 2 2 | **Selected** |
| B | **Mouth geometry.** An inherited port mask, or a grown 12-tile body, seals on leaf tips or samples open water. Leakage or tile placement is the trade-off. | physics, development | 1 2 2 1 1 1 2 | Kept for round 4, where bodies get parts |
| C | **Two conserved elements and body recipes.** Leaves are rich in one element and waste in the other. A body grows only on its own ratio. | wildcard | 1 2 2 2 1 1 2 | Kept for round 3, where metabolism is the subject |
| D | **One evolvable controller, no morphology.** Every body has the same contact bite; rooted and drifting food differ only in geometry and motion. | skeptic | 2 1 2 1 1 2 1 | Runs here as the control arm `free` |
| E | **Body size alone.** Allometric costs and gape-limited biting, as in Loeuille and Loreau (2005). | librarian, own | 2 1 1 2 2 2 1 | Folded into A as the second gene |

Why A. It is the only candidate where one physical quantity has three independent consequences, so a single mutation cannot buy all three. It makes energy accounting real (see below), which every later round needs. It can be drawn honestly: a body looks like what it is made of. D is the cleanest null and costs nothing extra to run, because it is A with bone made weightless and useless.

The wildcard's objection stands on the record: everything edible descends from one sediment pool, so theory predicts one winner unless space or access splits it. A answers with access (toughness) and place (buoyancy). If the `evolve` arm ends with one lineage, the wildcard was right and round 3 starts from candidate C.

## Mechanism, as built and frozen

All state is integer. One conserved element. A unit is **fresh** (carries energy) or **spent**. Both ledgers are checked: matter never changes, and fresh matter changes only by photosynthesis, burning and lying on the sand.

1. **Energy enters only through plants.** A plant in light turns spent sediment into fresh matter at a rate proportional to its own mass, stem included, so a plant cropped to its stem still makes half what a full one does. Half of what it makes stays as leaf. The other half, and everything a full plant makes, leaves the tip as a buoyant particle that rises for 94 ticks and then sinks. Half of every plant is stem that cannot be bitten off (S15, S16, S18 kept, with these two changes to S15).
2. **A body is oil plus bone.** Oil is fresh, bone is spent. The founder builds no bone.
3. **One swim rule for everybody.** A body steers toward the nearest fresh thing it is able to bite within one water cell, otherwise toward the neighbouring cell that smells most of food it could bite, otherwise it wanders. There are no species, lanes, floors, ceilings, schools or fears (S1 to S10 removed).
4. **One bite rule.** Loose particles can be taken by any mouth. A leaf tip needs two units of bone. Another body can be bitten only by a body with more bone and at least twice its mass. A bite on a body takes oil.
5. **Buoyancy is a force, not a height.** Each tick a body drifts vertically by `16 * (oil - 3 * bone) / mass`. There is no depth gene and no rule reads absolute height.
6. **Living spends oil.** Each tick a body burns one unit of oil with a chance set by its mass (three-quarter power) plus the cube of its thrust times its surface. The burnt unit becomes bone while the body holds less bone than its inherited share of its flesh, and is otherwise shed as a sinking spent particle (S13, S14 removed).
7. **Length does the reaching and flesh does the pushing.** Mouth reach grows with the cube root of mass. Stride grows with the cube root of oil times the inherited pace. Bone is carried.
8. **Digestion leaks.** One fresh unit in four passes through uneaten and sinks as a scrap that anyone may eat after 12 ticks.
9. **Birth and death conserve matter.** A body whose oil reaches its inherited adult size splits: oil and bone are halved between parent and child, odd units stay with the parent. A body whose oil falls below a quarter of its adult size dies. Its flesh becomes scraps and its bone becomes spent particles where it died. Particles that lie on the sand for 150 ticks return to the sediment as spent units (S11, S12 removed).
10. **What is inherited.** Four small integers: `frame` (bone built, in sixteenths of flesh, 0 to 16), `adult` (flesh at division, 8 to 120), `pace` (1 to 8) and `mark` (read by nothing, the drift baseline). A child copies them. Each gene moves one step with chance 1 in 16.
11. **Anatomy is computed from state** (S17 removed): length from mass, girth from oil share, armour and darkness from bone share, tint from the origin of the matter the body has eaten, mouth angle from where its bites have been, tail from distance swum. Only the stripe pattern reads the genome, and it shows kinship alone.

Nothing above names a depth, a diet or a species. Diet and feeding depth are measured from committed bites only.

**Known ways this supplies the answer, stated before the run.**

- Bone makes a body sink because rule 5 says so. Resting depth will track `frame` by construction, and depth separation alone is not a finding.
- What a body can bite is a step function of its bone (rule 4), and bone follows `frame` (rule 6). So access is nested by construction: a bonier, bigger body can eat everything a softer one can. A ladder of nested diets is not differentiation, however high the guild score. We report whether diets differ in both directions.
- Founders cannot bite leaves or bodies, so `evolve` beats `clone` on diet breadth by construction. `standing` is the stricter null.

## What changed between the first plan and the freeze

**After plan review.** The trade-off switches are crossed (`weightless`, `ungated`, `free`) instead of bundled. A `standing` arm separates sorting of existing variation from new variation. Reciprocal diet difference is reported alongside the guild score. The common-garden diet correlation was dropped as evidence of heredity, because with no food preference a garden diet only restates bite capability. `stirred` now keeps particle lifetimes and changes only where particles are. The ledger checks fresh matter as well as total matter. Eligibility, cluster bins and scoring of extinct seeds are fixed in `run.ts` before the panel.

**After development seeds 1 to 3.** Development was allowed to change rules for viability and physical coherence, and was not allowed to choose constants by guild score. Each step below was one run, and each ended in a uniform tank for a different reason. They are findings in their own right and are logged in the journal.

| Step | Rule as first written | What the tank did | Change |
|---|---|---|---|
| 1 | Reach had a fixed part, speed ignored size, a body lived until its last unit | About 860 starving bodies of mass 3 pressed against the surface. Bone could not reach one whole unit. | Reach and stride scale with body length |
| 2 | The same, with scaling | Unchanged | A body dies when its flesh falls below a quarter of adult size, leaving carrion |
| 3 | Swimming cost grew with thrust squared; any bonier body could bite any softer one | A light surface layer and a heavy floor layer appeared around day 17, then collapsed into about 30 armoured cannibals | Swimming cost grows with thrust cubed, as drag power does. A biter must be twice its prey's mass |
| 4 | Plants grew at a fixed rate and shed only when large; a quarter of each plant was unbitable | Grazers held every plant at its root, particle food stopped and the tank became 150 floor grazers | Growth proportional to leaf, half of production shed |
| 5 | The same | Plants pinned at the root with almost no production, 30 to 45 bodies | Half of each plant is stem; light capture doubled |
| 6 | Stride used total mass, so bone made a body faster | 130 to 260 bodies, all four foods eaten | Stride uses flesh only. Frozen here. |

**After the code review, before any panel seed was run.** Every arm now starts with the same fresh matter: each founder starts six units above starving and founders are placed until 1,600 units of oil are spent, so `standing` has about 70 founders, not 96. Where bone is weightless a body rises like a boneless one; before, it lost all lift. In stirred water a particle keeps its usual time to the sand. A shuffled newborn too small for the adult size it was handed dies at birth, and the genes always come from a living body. The shuffled baseline now moves units of matter, which keeps food totals fixed. Distinct diets now need a food of their own on each side; the first rule (20 points more of something each way) was true of any two different diets. Bite depth is taken where the food was before the bite. A population that dies out scores zero. Invasion into fewer than 20 residents does not count.

**Added while the panel was running, after a second code review of the fixes ([Sol](prepanel-sol-2.md)).** No criterion changes. Two corrections to how the frozen rules are applied, and the limits we know about:

- *Shuffle is rerun.* When the drawn donor had died that tick, the draw walked to the next living body, which favoured whichever body came next in the list. Few bodies die in any one tick, so few draws were affected, but the bias was real. The draw is now repeated instead. Only the `shuffle` arm uses that code. Its 16 jobs are rerun from the corrected commit and the other arms are checked to hash identically.
- *An invasion with fewer than four invaders placed is not counted.* The plan already says at least four; the runner could place fewer when the sand was nearly empty.
- The arm table above said 96 founders for `standing`. It is about 70, as the paragraph before this one says, and what the founders do not carry starts as drifting bloom.
- Limits, stated and not fixed: in stirred water a particle's hidden height uses the current of the cell it was thrown to; a first biter's line misses grandchildren born through a child that was born before the bite; the largest-cluster share is rounded to three places before the 90% test; the sand and the surface are walls at fixed heights; the looser diet count is not quite true of every pair of different diets.

## Arms

Same matter, same seeds, 200,000 ticks (208 tank days).

| Arm | Change | Question it answers |
|---|---|---|
| `evolve` | The mechanism as written | |
| `clone` | Mutation off | How much structure do identical bodies produce by spreading out? |
| `standing` | Mutation off; about 70 founders with every gene drawn across its range | Is this sorting of variation that was put there, or does it need new variation? |
| `shuffle` | A newborn takes the genes of a random living body, then mutates. It still takes half its parent's bone and oil, so this breaks more than descent. | Does differentiation need parent to child inheritance? |
| `weightless` | Bone gates biting but every body rises as a boneless one does | Does buoyancy carry any of the result? |
| `ungated` | Bone weighs; any body may bite a leaf; no body may bite another | Does the bite gate carry any of the result? |
| `free` | Both. Bone is still mass, so it still lengthens reach, widens the bite and costs oil to carry. | Would any mutable population do this? |
| `stirred` | Suspended particles are thrown to a random place every 32 ticks and reach the sand at a typical age | Does it need a structured water column? |

Seeds 1 to 4 are development seeds. The panel uses seeds 101 to 116, untouched until this file is committed.

## Measurements

From committed bites in the last 28 tank days (four seasons), per seed. An eater counts if it took at least 20 units in the window, alive or dead at the end. Genotype clusters are fixed bins of `frame` (pairs) and `adult` (seven size classes), defined in `run.ts`. A seed whose population dies out scores zero on every excess and is counted as extinct.

- **Guilds**: exp of the information between an eater and the food type and depth band of its meals, minus the mean of 200 draws in which the labels are shuffled among units of matter. A five-unit bite is five units, so the shuffled value is a slight underestimate.
- **Diet guilds**: the same with depth ignored.
- **Heritable diet guilds**: the same with eaters grouped by genotype cluster.
- **Distinct clusters**: the largest set of clusters (each with at least 5% of units eaten by counted eaters) in which every pair each has a food of its own: at least 20% of its diet and at most 5% of the other's. A ladder scores 1. The looser count (20 points more of some food each way) is reported beside it and is not a criterion.
- **Coexistence**: clusters holding at least 10% of bodies at each of four censuses a season apart, the last at the final tick. Largest cluster share at the end.
- **Selection against drift**: variance of `frame`, `adult` and `pace` among living bodies, each in units of its mutational step, against `mark`. The tick at which `frame` first rose three steps against the tick at which `mark` first moved three steps either way.
- **Firsts**: tick of the first leaf bite and first body bite, and how many of that biter's line (itself and descendants born after the bite) were alive one season later.
- **Scramble**: at the end of `evolve`, every body is moved to a random position, keeping its velocity. Information between cluster and feeding depth in the two days before, against days two and three after.
- **Mutual invasion** (seeds 101 to 104): the commonest genome of each of the two largest clusters is introduced at 5% (at least four bodies) into a 30-day-old clone population of the other. Counted as growing if it has more bodies after 20 days than were introduced. A direction with fewer than 20 residents is not counted.
- **The view**: frames at days 1, 30, 100 and 208 on one panel seed, a recording of an early body bite, and the same anatomy measures in `clone`.

## What will count

Paired differences across the 16 seeds, 10,000 whole-seed bootstrap draws, percentile 95% interval.

- **Differentiation**: mean diet guild excess in `evolve` is at least 0.5 (1.5 guilds after the null), and exceeds `clone`, `standing` and `free` with each interval above zero.
- **Heredity**: heritable diet guild excess in `evolve` exceeds `shuffle` with the interval above zero, and at least two distinct clusters in at least 10 of 16 seeds.
- **Coexistence**: at least two clusters coexist in at least 10 of 16 seeds, and both directions grow from rare in at least 3 of 4 tested seeds.
- **Selection exists**: `frame` rises three steps earlier than `mark` drifts three steps in at least 13 of 16 seeds.
- **Failure**, any of: the paired `evolve` minus `clone` interval for diet guild excess lies inside plus or minus 0.15; one cluster above 90% of bodies in more than 8 seeds; no leaf bite or no body bite in any seed; extinction in more than 4 seeds.

**Prediction, written before the panel.** Selection will be plain: bone and both new diets will appear within the first three days in every seed. Differentiation will fail: development seeds showed one broad armoured omnivore living near the sand, eating all four foods in the same proportions, with `adult` still climbing at the end. I expect heritable diet guild excess below 0.05, one distinct cluster, `weightless` barely different from `evolve`, and `standing` sorting to a single giant. If so, the wildcard seat was right that one resource chain gives one winner, and the bone cost is too small to matter.

A depth-only split, with diet guilds no higher than the controls, will be reported as the dial failure, not as specialization.

## Build

- `apps/lab/src/emergence/r01/model.ts`: the world. Spatial bins on the 546 water cells. A hash of canonical state for replay.
- `apps/lab/src/emergence/kit/`: anatomy from state and the front-glass scene (reusing Shallows' habitat drawing).
- `apps/lab/ballast/`: the page. Lineage colouring and gene readouts are optional overlays.
- `apps/lab/test/emergence-r01.test.ts`: exact conservation of matter and energy every tick in every arm, replay, birth accounting, the bite gate, buoyancy, interventions, a pinned hash.
- `docs/emergence/rounds/01/run.ts` and `analyze.ts`: the panel and its statistics.
