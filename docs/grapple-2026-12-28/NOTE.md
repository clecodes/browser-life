# Grapple: soft bodies in a real physics engine

28 December 2026. A one-day probe off the ladder, with the owner's yes. Seen seeds only (1 to 4), one run each. Only an agent has watched the evolved worlds.

**If this works completely, you will see** bodies of shapes nobody drew wrestling over food, winning because of how they are built, with different winners each run.

## Verdict

Partly. Fighting evolved from limp bodies and, to an agent's eye, is good to watch. **Not shown: that build decides who wins, or that later bodies fight better than earlier ones.** In the first test they even lost to much earlier ones. A council then looked into why; its answer is [below](#why-the-fighters-lose-to-earlier-bodies).

## The world

Rapier 0.21, a physics engine written in Rust, does weight, contact, friction, elasticity and tearing. A body is squares of soft tissue grown from an inherited plan that can branch and repeat. Inherited wires connect touch, stretch and tiredness to its muscles and its jaw. The founders are three limp squares with no wires. There is no score. A piece torn off without the mouth is food for anyone.

Rules we wrote, which the results rest on:

- Bodies and births are declared. A daughter is put down on top of whatever is where her mother is.
- A mouth that grips prises two neighbouring points of its victim apart. The engine decides whether the tissue tears. Weight and friction alone were far too weak to tear anything.
- Jaw strength grows with the root of the body's size, and a mouth costs upkeep of its own. Both were added because bodies kept shrinking to one square.
- Muscles tire, and a wire can feel it.
- Food falls mostly on four spots that move. This and the food supply were tuned by eye on seeds 1, 2 and 4.

Matter is counted in whole units outside the engine and adds up exactly. Motion is floating point, so momentum is only approximately kept. It also changes when torn flesh becomes food, because the food does not weigh the same.

## What happened in 90,000 steps

| Seed | At the end |
|---|---|
| 1 | died out between 30,000 and 37,500 steps |
| 2 | small bodies, mostly 1 or 2 squares, some biting |
| 3 | small bodies, mostly 1 or 2 squares; biting and some fast travel at the end |
| 4 | bodies grew to a typical 4 squares; 51 of 81 travelling, the fastest at 2.7 units a second, by hauling on neighbours (alone, none of them gets past 0.01); 705 triangles torn off in the last 7,500 steps; 12 outlines alive |

## Does build decide a fight?

Not shown. World 4's evolved shapes met the same squares, wires and weight laid in a row, with nothing at stake but torn flesh. Of 48 plans, the evolved shape came out ahead for 13, behind for 28, level for 7. The plans are close relatives, so this is not 48 separate tests. A row may simply reach further.

An earlier version of this test said 24 to 0 for the evolved shape. It was wrong: the two weighed different amounts, were wired differently, and repeated eight setups three times. The next one (11, 31 and 6) dropped one of the two from above the other. Now both start at the same height, a quarter of a unit above the ground.

## Do they keep changing in response to each other?

They keep changing. That they get better at beating what came before was not shown. Bodies from two moments of world 4 shared a new world, 20 of each, with no copying errors. After 9,000 steps, the mean of 24 seeds ± one standard error:

| Later against earlier | Later ones' share of the living |
|---|---|
| 90,000 against 75,000 | 54% ± 4 |
| 90,000 against 45,000 | 24% ± 4 |
| 90,000 against 15,000 | 13% ± 4 |

The first row is no clear difference; the other two are losses. A sample against itself gives 45% and 50% (16 seeds each).

An earlier version of this table had three seeds a row. It called the early bodies ancestors, which most of them were not, and guessed that fighting costs more than it earns in an uncrowded world. The council's runs do not support that guess.

## Why the fighters lose to earlier bodies

The owner asked for a council on this the same day. Four models worked separately (Sol 6.2, Gemini 4 Neon, Fable 5.2, Opus 5.6); each named causes and predicted runs before they were made. A fifth that held no seat (Grok 4.7 was asked for) then tried to break the answer. "Fighters" are the 81 bodies alive in world 4 at step 90,000.

**Mostly because of how the contest starts.** It lays both sides down whole and spread out in a fresh world. The fighters almost never live like that at home: neighbours bite them down to a bare mouth, and at 90,000 only 6% are whole. Laid down whole, 79 of the 81 carry a square of their own flesh on top of the mouth, and food that lands there is out of reach. In the first 1,500 steps they eat half to two thirds of what the others eat, and pay more for their bigger bodies. Most of them (65 to 84%) never have a daughter, while the others fill the ground.

Laid down as one fresh mouth square, with the same plan, daughters and price, they come out about even with their own ancestor: 46% ± 6 of the living. **So, started alike, they show no gain over an ancestor 45,000 steps older**, though that leaves room for an advantage or a disadvantage. Share of the living after 9,000 steps, the mean of the same 12 seeds throughout ± one standard error:

| Fighters against | Both sides whole, as in the test | Both sides torn | Only the fighters torn |
|---|---|---|---|
| their own ancestor, alive at 45,000 | 28% ± 8 | 46% ± 6 | 60% ± 6 |
| everybody alive at 45,000 | 23% ± 6 | 40% ± 6 | 57% ± 6 |
| everybody alive at 15,000 | 18% ± 8 | 45% ± 6 | 43% ± 4 |
| the same without family 39 | 33% ± 7 | 52% ± 4 | 60% ± 6 |

Both sides torn is the fairer test for the first two rows: at 45,000 most bodies were bitten down at home too, the ancestor among them. Bodies from 15,000 mostly lived whole, so there the last column is the fairer one. Family 39 were nearly all one-square bodies. In the first test they were about half of the founders drawn from 15,000, and 70% of all the living at the end.

A torn founder is close to how fighters live at home, not the same. Its mouth is a fresh square that weighs 0.8, where most fighters at home weigh 0.3 to 0.6, because bites take weight as well as flesh.

A torn founder leaves its missing flesh over. In the first set of runs it stayed in the sky and fell as extra food, which the fifth model spotted. In the table it is taken out of the world instead. The two sets agree: the first gave 38%, 41% and 42% with both sides torn, and 53%, 56% and 41% with only the fighters torn. Extra food alone does not help whole fighters (21%, 16%, 13%). What is left of the loss, if anything, is unexplained. Codex later reviewed this test as `times.ts` now makes it, and repeated one of the runs. `times.ts` gives the logged outcome in all 48 torn contests of rows two and three.

**Fighting costs them little.** Muscles and bites are 2 to 5% of what they pay in the opening. With biting switched off for everybody they do worse against the bodies from 15,000: 2% ± 1 after 9,000 steps, where the same 12 seeds with biting give 18% ± 8, and by 15,000 steps they have died out in all 12. That does not say whether biting pays in the opening.

**They live by company.** They get about by hauling on neighbours. Alone, none of the 81 gets past 0.01 units a second, whole or as a bare mouth. World 4 was also run on from step 90,000. Of the bodies followed for 600 steps, 49 of 71 travelled, and 1 of 68 when nobody could grip. Once the ground is full about half are on the move, and where they are still alive each eats about a third more than its rivals. Run to 30,000 steps, their share goes from 13% to 29% ± 9 against the bodies of 15,000 (24 seeds) and from 28% to 48% ± 12 against their own ancestor (12). It is no sure comeback: in 8 of the 25 contests where some were alive at 9,000, they died out later.

**"Ancestors".** Of the 55 bodies alive at 15,000 only 4 belong to the fighters' family. With every birth recorded, all 81 go back to one body alive at 15,000 and one alive at 45,000. Laid whole against the bodies they really descend from, they get 29% (alive at 15,000), 34% (30,000), 28% (45,000) and 62% (60,000).

**Why evolution let the flesh pile up.** The square over the mouth comes from one gene, which the fighters' line got at step 45,491. Laid whole in a new world it costs a great deal: in 12 contests between the two, the same body with that gene undone ends up as 81% ± 4 of the living. In the crowd of world 4 it is soon bitten off, and there is no sign that selection favoured it.

**Even at home the late bodies are not measurably better.** Twenty of the 81 fighters were made to bear daughters with plans from families 23 and 39, nearly everybody alive at 15,000. After 18,000 steps the twenty were dead in every run, and their descendants were 17% ± 8 of the living. In the control, where they bore their own daughters, it was 20% ± 4 (12 seeds each). That difference is inconclusive.

All of this is one evolved history. Only agents have watched it. The brief, the answers, the predictions (several failed), the tools and the logs are in `runs/grapple-council-2026-12-28/` on this Mac, which is not in git.

## Scale

On one core of this Mac, while it was busy: 49 bodies 1.7 ms a step, 186 bodies 7.7 ms, 373 bodies 14.7 ms. Real time allows 16.7 ms, so about 400 bodies with this setup. More cores were not tried.

## Checks

- A body adrift with no weight cannot move itself. On the ground it does not travel with its muscles cut or without friction.
- World 4 gave the same fingerprint in separate Deno processes and in Chrome after 2,000 steps, through 78 births, 12 deaths and 14 torn triangles, on the code as merged. The fingerprint leaves out how fast food is moving and which points a jaw holds.
- Codex (Sol 6.2, High) reviewed the work. First it found ten faults in the code, among them bites that were never paid for; they were fixed and every world was run again. Before this was merged it found ten smaller ones, then asked for stricter checks on settings and more careful wording here. None of the later fixes changes how a world runs: world 4 has the same fingerprint as before at 2,000 and 5,000 steps. So only the shape test was run again, and the torn contests repeated.
- Left alone: a mouth can reach past a thin body in between, and a body thrown out of the tank (one in world 4) does not pay for its last step.
- The world lays a body above anything close by. In the contests that lifted a few founders (1 to 5%, and a fifth against 45,000), about as many on each side.

## See it

`pnpm dev`, then `/grapple/`. "Follow a fight" finds one. Click a body to read what drives it.

Tools are in `experiments/grapple/`: `look.ts` (one world), `times.ts` (later against earlier; add `both` or `late` to lay founders down torn), `duel.ts` (shape), `mutants.ts`, `puppets.ts`, `still.ts`, `scale.ts`, `same.ts`, `film.mjs`, `shoot.mjs`. Rapier is a pinned copy in `apps/lab/src/vendor/rapier/`, because `pnpm-lock.yaml` is frozen by a test.
