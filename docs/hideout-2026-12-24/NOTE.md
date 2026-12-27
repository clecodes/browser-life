# Hideout: skins that evolve to escape a learning eye

24 December 2026. A first look on seen seeds (1 to 4). It confirms nothing, and nobody but an agent has watched it yet.

The idea failed as the spec built it, in the way the spec said was most likely. Neither assay half failed: selection
could see a planted skin, copying could reach new skins, and every world was alive. What failed is the eye as a
judge of hiding. Three things were run at full length. Read them in this order.

- **The spec's design, on rough ground.** In all four runs the animals became plain discs of one dark grey. That
  beat the eye: it caught on about 30 of every 100 strikes, fewer than a blind eye would (39), against 89 to 95 in
  the control. But to my eye, as an agent, the discs are plain to see on two of the three grounds. That is the
  failure the spec named: the eye is beaten and the animals are not hidden.
- **The spec's one named repair, a second and coarser glance.** It did not change the answer. With it the eye
  again catches more than a blind eye (48 to 52 of every 100 strikes against 38), but the skins are still one plain
  grey on 85 to 120 of the 120 animals. In two runs many skins became see-through lace: one grey on half the
  body, the ground showing through the rest. On the gravel I can hardly find those. Half the animal is absent.
  Nothing of the ground is copied.
- **A second design that the spec did not name.** I drew a ground of stripes that repeat exactly, and raised the
  least skin an animal must have from half its body to nine tenths. Both were chosen on seeds 5 and 6. There, in
  all four runs, the animals grew a striped skin with the stripes of one of the three grounds, and on that ground
  they are much harder to see. When the ground is moved along under them they stand out again. But there the eye is
  not beaten: it still catches on 98 to 100 of every 100 strikes. The animals wear one skin on all three grounds,
  not a different skin on each, and none matched the ground under it exactly.

So no run gave both halves of the sentence below: animals the eye misses and a viewer cannot find.

**If this works completely, you will see** animals that stand out plainly on the ground fade into it over the film
until you cannot find them, pop into view when the ground is swapped, and wear different skins on different grounds
and in different runs.

## The world

One picture, 512 by 384, in four greys. The ground comes in three kinds, side by side in three bands. In the spec's
design they are rough: bark in upright streaks, gravel in fine grain, lichen in blotches. In the second design they
are upright, level and slanted stripes that repeat exactly every 4 or 5 pixels. The greys and widths come from the
seed. 120 animals sit on the ground. Each is a round body in a 24 by 24 patch and holds 64 units of flesh. An animal
inherits a table of 125 entries that says which grey, or no skin, goes next to which left, upper and upper-left
neighbours. Its skin is painted pixel by pixel from that table. One eye hunts. Each step it glances at 100 places,
takes a 5 by 5 scrap at each, scores the scrap as unlike the ground it remembers and like the prey it remembers, and
strikes the best. A strike that holds skin is a catch. Anything else is a miss, and the eye remembers that scrap as
ground. A caught animal's flesh goes to the soil, and a survivor drawn by lot has a young one close by, with one copy
error in about half of all copies. Flesh in animals plus soil is always 7,680.

Declared: the animals, their round body, their birth and death, the eye and its two memories. Also declared: a rule
that paints too little of the body's 448 pixels is not a skin and that young one is not born. The least is 226
pixels in the spec's design and 400 in the second. Not declared: any pattern, any score for hiding, any link between
a skin and a ground. The eye is not drawn.

## The two assays (seeds 5 and 6)

**Can selection see a good skin if we plant one?** Yes. Six of 120 founders were given a picture copied from another
patch of their own ground. On the rough ground the planted skin was on every animal within 2,000 strikes in 6 of 6
runs, and in the control, where a random animal dies, in 0 of 6. On the striped ground it was 4 of 4, and 2 of 2
more with copy errors switched off, and in the control it was gone within 10,000 strikes in 4 of 4. A share of 6 in
120 is lost by chance most of the time, so the control only shows that the skin does not spread without the eye.

**Can copying reach a new skin from the founder?** Yes, slowly. Of 200 single copy errors of the founder's table, 10
change the painted skin and 8 of those are still a skin. Of all 500 possible one-entry changes, 28 change it and 23
are still a skin. Most entries are never read by a plain disc. Of 200 lines of 40 births each, 82 end on a skin
unlike the founder's, 56 different skins in all. Those counts are with the least skin at 400. At the
spec's 226 the counts of "still a skin" can only be the same or higher. That was not counted again.

## What happened

Every run is 2,000,000 strikes, with its control beside it. "Unlike the ground" is read straight off the picture,
with no eye. Of 1,000 pixels of skin, how many differ from the ground they cover? It is given for the middle animal
of a band at the best of 25 small slides of up to 4 pixels, and in brackets as the animal sits. 0 means the same.
"Caught" and the fresh eye's count are means over the last tenth of a run. A blind eye striking at random would
catch about 390 of 1,000.
The "fresh eye" is an eye that knows only the bare ground, let loose on the animals as they are at that moment.

### The spec's design: rough ground

| Seed | Animals in one plain grey, of 120: run, control | Caught of 1,000 strikes: run, control | A fresh eye catches, of 1,000: run, control | Unlike the bark, the gravel, the lichen at the end: run | The same in the control |
|---|---|---|---|---|---|
| 1 | 119, 0 | 308, 894 | 57, 647 | 359 (416), 604, 760 | 682, 692, 745 |
| 2 | 115, 0 | 316, 922 | 75, 925 | 514 (529), 594, 663 | 721, 724, 752 |
| 3 | 120, 0 | 305, 916 | 64, 785 | 302 (373), 613, 761 | 710, 699, 695 |
| 4 | 120, 0 | 295, 948 | 77, 896 | 307 (318), 613, 799 | 768, 717, 732 |

The founders are pale discs and the eye catches one on nearly every strike. In seed 1 the catch rate was below the
blind rate by 120,000 strikes. In seeds 2 to 4 it sat near 650 from 80,000 strikes and fell below the blind rate
at 400,000 to 440,000. After that it stayed between 288 and 346 in every run to the end. So the short screen, which
stopped at 200,000, saw the plain discs but not how far the eye would be beaten.

All four runs ended on the same grey, the second darkest. So the runs do not differ from each other, and the animals
do not differ by ground.

Where the eye strikes was measured afterwards, by letting each run go on for 10,000 strikes from its end. In all
four, 61 to 63 of every 100 strikes land on the gravel, where a blind eye would put 33, and only about 20 of every
100 of those are catches. On the bark and the lichen about half the strikes are catches. In the control of seed 1
the strikes are spread 35, 30 and 35 and 79 to 99 of every 100 are catches. So in the runs the eye is drawn to the
gravel and away from the animals.

Why the plain grey does this is not known. What is measured: about 4 of every 10 scraps of bark and more than half
of the lichen are one grey all over, the gravel has none, and on the bark the second darkest is the commonest of
them in all four seeds. My guess was that the eye holds such scraps in its memory of ground, so the inside of a
plain disc is ground to it. The third review looked and found that at the end of seed 4 the eye's memory of ground
held no scrap of that one grey, and its memory of prey held two, which should make such a scrap look like prey. So
that guess is not supported, and I have no tested reason.

To my eye, as an agent, the discs are plain to see on the gravel and the lichen. On the bark they are the bark's
commonest grey and partly run into its streaks. The saved series also counts animals that match the ground under
them in all but 2 of 100 pixels: up to 7 at 45 of the 51 looks in seed 4 (on the bark and the lichen), a few at 10
and 4 looks in seeds 2 and 3 (on the lichen), none in seed 1. Those are plain discs lying on a plain patch of
their own grey. It is the only near match of that kind in any run, and it came again in seed 4 with the repair.
Those counts are from the first version of the readout. Only seven moments of each run were saved whole, so they
cannot all be recounted with the corrected one.

### The spec's named repair: a coarser second glance

This is the spec's design with one thing added: the eye also scores each scrap at a coarser grain. It is screen
setting 1, unchanged. "Plain" here means every pixel of skin is one grey, whether the skin is a whole disc or lace.

| Seed | Animals in one plain grey, of 120: run, control | Caught of 1,000 strikes: run, control | A fresh eye catches, of 1,000: run, control | Middle skin area on the bark, the gravel, the lichen, of 448 | Unlike the bark, the gravel, the lichen at the end: run | The same in the control |
|---|---|---|---|---|---|---|
| 1 | 115, 2 | 504, 943 | 180, 908 | 437, 437, 437 | 380 (423), 602, 772 | 730, 715, 713 |
| 2 | 85, 0 | 485, 942 | 279, 911 | 236, 236, 435 | 538 (589), 585, 554 | 717, 697, 717 |
| 3 | 120, 0 | 514, 965 | 159, 944 | 236, 324, 426 | 244 (275), 606, 670 | 716, 711, 748 |
| 4 | 87, 0 | 517, 934 | 368, 903 | 426, 426, 369 | 270 (312), 648, 704 | 734, 714, 738 |

With the repair the eye caught more. At none of the 50 looks in any of these runs was the catch rate below that
run's own blind rate (373 to 385 as a mean over the last tenth, and 394 in the controls). But it sits near 500,
far under the control, and the skins are the same plain grey as before. The runs do not say why the eye caught
more: the coarse glance also changes where a glance can land and adds to both of the eye's memories. At the end of
seeds 1 and 2 the gravel still took 47 and 43 of every 100 strikes.

Two things are new, and both are my reading of pictures as an agent.

- **Lace.** In seeds 2 and 3 the middle animal on the bark has 236 pixels of skin, just above the least allowed
  (226). The skin is one grey on about every other pixel and the ground shows through the rest. Counting skins of
  under 300 pixels among the animals that lie inside one band, seed 2 ends with 22 on the bark, 39 of the 44 on the
  gravel and 5 on the lichen. Seed 3 has 24 on the bark. Seed 4 has 7 on the lichen, and those are of several
  greys. Seed 1 has none, and nor does any run without the repair, though the rough control of seed 2 ended with
  5. On the gravel I can hardly find the lace even enlarged four times. The "unlike" readout does not see this,
  because it counts only pixels that have skin. About half the body shows the ground. No pattern of the ground is
  copied, and the runs do not say how much the lace helps against the eye.
- **Two greys in one run.** In seed 2, 30 of the 35 animals on the lichen wear a skin that is not plain, and 84 of
  every 100 skin pixels on that band are the lichen's commonest grey. On the bark and the gravel 92 and 96 of every
  100 are the darker grey that is commonest there. In that run's control each band has all four greys, each on 19 to 31
  of every 100 skin pixels. That is a difference between bands in one run of four. The shares are pooled over
  the band, so they do not show that each skin suits the ground it sits on. In seed
  4, 13 and 16 animals on the gravel and the lichen are not plain, but they are still mostly the same dark grey.

The same repair with the least skin at 400 (screen setting 12, which is not the spec's) gave plain grey on 117, 78,
79 and 117 of 120 animals, caught 543, 648, 593 and 524 of 1,000 against 974 to 1,000 in its control, and no lace.

### The second design: striped ground

| Seed | Ground the skins came to match | Unlike that ground: founders | At the end | Same band in the control, end | Unlike the other two grounds, end | Caught of 1,000 strikes: run, control |
|---|---|---|---|---|---|---|
| 1 | level stripes | 1,000 (1,000) | 107 (473) | 779 (805) | 828 and 784 | 997, 1,000 |
| 2 | level stripes | 790 (804) | 160 (160) | 727 (770) | 683 and 758 | 997, 1,000 |
| 3 | upright stripes | 580 (594) | 72 (72) | 600 (618) | 649 and 826 | 984, 1,000 |
| 4 | level stripes | 1,000 (1,000) | 137 (597) | 695 (725) | 753 and 819 | 999, 1,000 |

On this ground a skin of random greys scores about 725 after sliding and the best plain disc 482. In the series
saved every 40,000 strikes, the matching band is first recorded below 300 at 240,000 to 400,000 strikes. In seed 3
the animals also gathered where they match: 55 on the matching band and 20 on the band where they show most,
against 40 and 40 in its control. The other three runs lean the same way by less (45, 48 and 43 of 120 on the
matching band).

In seeds 2 and 3 the middle animal of the matching band sits in step with the ground: 16 and 7 of every 100 pixels
of its skin differ from what it covers. In seeds 1 and 4 it has the right stripes but sits out of step, so about
half its pixels differ as it sits. In the pictures at their own scale, the animals on the matching band show as an
outline with stripes that run on through it, some of them shifted. On the other two bands the same striped discs
are plain to see. Move the ground one band along and the animals that were hard to see stand out, while those now
on the matching stripes become the hard ones. That is my reading of pictures as an agent. It is not a test of what
a person can find.

What did not happen on the stripes:

- **One skin, not three.** Every run ended with one kind of stripe on all three grounds. On seeds 5 and 6, at
  200,000 strikes, the one skin was slanted (unlike the slanted ground: 308 and 101). So different runs matched
  different grounds, but no run had two.
- **No animal is truly hidden.** At none of the 51 looks in any striped run did an animal match the ground under it
  in all but 2 of 100 pixels.
- **The eye still catches.** A fresh eye still caught on 953 to 993 of 1,000 strikes at home, and 974 to 996 with
  the ground moved. The outline, and the animals on the wrong ground, always give it something. So on the stripes
  the spec's own test, that the eye's search misses, was not met.
- **Skins stay about as thin as they are allowed.** The middle animal ended with 402 to 424 pixels of skin, just
  above the floor of 400.

## Is it real?

In the control the eye looks, scores and learns in the same way, but the animal that dies is drawn by lot.

On the rough ground the control had 60 to 67 different skins alive at the end, none of them plain, and the eye
went on catching on 894 to 948 of 1,000 strikes. The runs ended with 2 to 5 skins. So the plain grey comes from
who the eye catches. The control did not turn over at the same rate: it had about 1,870,000 births, and the runs
650,000 to 770,000, because a death needs a catch. The third review checked the controls at the moment they had as
many births as the runs had at their end, and found 56 to 61 different skins there, so the difference is not only
one of time.

With the repair the control looked the same as that: 63 to 66 different skins alive at the end, at most 2 animals
plain, caught on 934 to 965 of 1,000 strikes, and about 1,910,000 births against 1,020,000 to 1,100,000 in the
runs. At as many births as the runs, the review found 60 to 73 different skins in these controls. One of them
ended with 119 animals.

On the striped ground the control turned over as often as the runs (1,990,000 to 2,000,000 births in each). It had
40 to 59 different skins alive at the end, against 4 to 18 in the runs, and its skins stayed unlike every ground:
600 to 779 on every band at the end, in all four runs. So the match comes from who the eye catches.

The "unlike the ground" readout was written after I had seen seed 5 at 50,000 strikes on the stripes and before the
full runs, and it was corrected after the second review, so it is a readout fitted to what was seen. Two blind
sheets of end pictures are in the run folder for a viewer to sort without it, one for each design.

## What was wrong on the way

- **Two changes the spec did not name:** the striped ground, and the least skin raised from 226 to 400 pixels. The
  spec's design is still in the kernel as `ground: 'rough'` with `minSkin: 226`. The kernel's defaults are the
  second design.
- **Settings tried: 13**, in two screens on seeds 5 and 6 at 200,000 strikes each. All 13 were alive. The first
  screen (eight settings on rough ground) showed plain grey discs, and lace under the coarse glance. I then drew the
  stripes, looked at seed 5 for 50,000 strikes, and put five more settings in a second screen. I picked number 9
  (striped ground, skin fills nine tenths, the eye as specified) as soon as that screen called it alive, because it
  is the nearest to the spec among the striped ones.
- **Order of the full runs.** The striped design ran first on seeds 1 to 4. The spec's design ran at full length
  after that, and the named repair after that, so both were sent when seeds 1 to 4 had been seen. Their settings
  were fixed before: they are screen settings 0, 1 and 12, unchanged. Nothing was chosen from seeds 1 to 4.
- **Was the rough ground still the same world?** The rough ground's assays and first screen ran before the stripes
  and the new defaults went into the kernel, and its full runs after. I replayed one run from the first job (the
  planting assay, seed 5, 40,000 strikes) on the kernel as it is now with the rough settings given by name. It ended
  on the same digest, dadc28479f931f7d. So the rough world did not change. The steps were not run again.
- **The first review** (Codex Sol 6.2, High, read-only, on the first design) found no leak of flesh at ordinary
  settings. Its ten findings, all fixed or answered before any run in the tables:
  1. A fresh eye scores home and away differently even with plain founders. The series now starts with the founders,
     and the pair is read against the start and the control.
  2. A falling catch rate could come from fewer or thinner animals. Animals, the blind rate and skin area are
     reported beside it, and the eye-free readout was added.
  3. Very large settings could break the count. Settings now have limits.
  4. With extreme weights the eye could strike a stale place, and a test by a fresh eye could change the next step.
     The first glance now always sets the place, and a test covers it.
  5. A young one could skip the least-skin check when its copy had no error. The check now runs at every birth.
  6. `plant()` and `restore()` trusted what they were given. Both now check it, and restore refuses a saved world
     whose flesh does not add up.
  7. The screen could call a live run dead. It now counts new skins at birth.
  8. The plant assay could copy the ground the animal sat on, and could mislabel a control. Fixed.
  9. Two draws could share a hash key if more than 256 places were tried. Capped. A remainder bias of a few parts
     in a billion in the control's draw was left as it is.
  10. The copying assay forced an error at every birth. It now uses the world's own chance.
- **The second review** (the same reviewer, on what was written after the first: the striped ground, the eye-free
  readout and the striped table) reproduced the four striped rows from the saved files. Its findings:
  1. An empty band scored 0, which reads as a perfect match. It now gives no number. No band was empty in any run.
  2. A slide could carry an animal across the edge between two bands, or off the picture, and score too low. One
     animal in striped seed 4 scored 207 that way and 653 without. The readout now counts only animals that lie
     inside one band and only slides that stay there. All three tables above are recomputed that way from the saved
     runs. At the last saved moment the four striped rows come out the same under both versions (107, 160, 72,
     137).
  3. My words "only thin rims" claimed more than the pixels show. The striped table now gives the number as the
     animal sits, and the text says which runs are in step.
  4. Several sentences went beyond the samples ("never", "changed just as much", "only the floor stops it"). They
     are reworded.
  5. The striped ground and the table's pairing of runs and controls were found clean.
- **The third review** (the same reviewer, on the rough ground's and the repair's full-length results, the tools
  added for them and this note's words about them) reproduced the tables and the skin counts, and found the
  settings, lengths and zero residual of all 24 run files as stated. Its findings:
  1. My reason for the plain grey went beyond the files, and the eye's memories at the end of seed 4 speak
     against it. The reason is now given as a guess that is not supported, and where the eye strikes was measured
     (`strikes.ts`). "You are not fooled" is now said as an agent's look.
  2. "The repair helps the eye" did not say why, and the blind rate I quoted was a mean. Reworded, with both blind
     rates. It also noted that a death needs a catch in the control too, and checked the controls at equal births.
  3. The near-match counts were pooled across grounds and called exact. They are now given by ground and called
     near matches, with the version of the readout that counted them.
  4. The lace and the two greys of seed 2 are descriptions and not shown to be fitted to the ground. A rough
     control also ended with five thin skins, and seed 4's thin skins are of several greys. All now said.
  5. My counts of skins alive in the controls were means over the last tenth, not the end. Now the end.
  6. "Nothing was run twice" left out the parent's replay. Now said.
- **Not reviewed:** `strikes.ts` and the paragraph that uses it, written after the third review. It steps the
  kernel on from a saved end for 10,000 strikes and writes nothing.
- **Jobs.** Six went to the Work Mac: assays, screen, a second screen with the plant assay again on the striped
  ground, one job that ran striped seeds 1 to 4 and then their controls, the spec's design at full length, and the
  named repair at full length (with setting 12 in the same job; it took 77 of its 80 minutes). The brief planned
  four. The kernel did not change after the first full runs started, so I ran nothing twice. The parent's own
  recheck job later replayed striped seed 1, rough seed 1 and both their controls, and each matched all seven
  saved moments. The series saved in the striped and rough run files were made with the first version of
  the readout, so the "unlike" numbers in the tables are recomputed from the saved snapshots and not read from the
  series. Until 09:40 the queue could put back an older copy of a file a job had written. The tables are rebuilt
  here from the raw run files, and the copying assay was run again here after that time.
- **Looks at seeds 1 to 4 before the full runs.** The brief's gate command ran seed 1 for 3,000 steps, and my first
  check of the page showed seed 1 at 20,000 strikes on the rough ground. No setting was chosen from either.

## Not shown

- Fresh seeds.
- Whether a person can find the animals on the matching stripes, or the plain discs on the bark. Only an agent has
  looked.
- Why the plain grey beats the eye. My guess was not supported and nothing else was tested.
- Why the stripes give one skin and not three. The eye has one memory for all three grounds, so a skin that matches
  any one of them is ground to it everywhere but at its outline. That is a guess, not a test.
- Whether more time would give a second skin, or a striped animal the eye cannot find.
- An arms race. Nothing I measured shows the eye's memory of its catches turning skins over. On the rough ground 2
  to 5 skins were alive at the end, and one of them was on 69 to 119 of the 120 animals.
- Whether the striped skins would stay whole without the floor of 400.
- Whether the lace, or the two greys of seed 2 under the repair, would come again on fresh seeds.

## See it

- Page: `/hideout/` on the lab dev server (`cd apps/lab && npx vite --port 5301 --strictPort`). It has the seed, pause,
  who dies (the control), a button that moves the ground along, and a choice between the striped and the rough ground.
  It opens on the striped ground. The page check logs one 404, for a file the page does not use (most likely the
  site icon; I did not chase it).
- Stills, of seed 1 but for the last. Striped: [the founders](1-start.png), [the end](2-end.png),
  [the end with the ground moved one band along](3-end-ground-moved.png), [the control's end](4-control-end.png).
  Rough: [the end](5-first-design-end.png), [the control's end](6-first-design-control-end.png).
  Rough with the repair: [the end of seed 2](7-repair-seed-2-end.png), the run with lace on the gravel and a
  lighter grey on the lichen.
- Film: `runs/ideas-2026-12-24/hideout/film-seed-1.mp4`, 54 seconds, of striped seed 1 because it is the first seed.
  Seed 3 matched more closely. The film visits seven saved moments from the founders to the end, letting the world
  run on at each. Then the world is held still while the ground moves one band along and back, and turns plain and
  back. There is no film of the rough ground.
- Blind sheets: `runs/ideas-2026-12-24/hideout/blind/` is the striped design and `blind-rough/` the spec's design.
  Each holds `run-1.png` to `run-4.png` and `control-1.png` to `control-4.png`, 1,024 by 768.
- Tools, in `experiments/hideout/`: `mutants.ts`, `plant.ts`, `screen.ts`, `look.ts`, `table.ts` (the striped table,
  or with `rough-` the rough one), `plain.ts` (one-grey skins, lace and plain scraps of ground), `strikes.ts` (where
  the eye strikes), `still.ts`, `sheet.ts` (the
  blind sheets) and `film.mjs`. `look.ts <seed> <steps>` with no `--out` writes over `seed-<n>.json`, so give `--out`
  for anything that is not the run of record.
- Raw runs, in `runs/ideas-2026-12-24/hideout/`: striped `seed-<n>.json` and `control-seed-<n>.json`; rough
  `rough-seed-<n>.json` and `rough-control-seed-<n>.json`; the repair `coarse-seed-<n>.json` and
  `coarse-control-seed-<n>.json`, and with the least skin at 400 `coarse400-seed-<n>.json` and
  `coarse400-control-seed-<n>.json`; with `screen-<n>.json`, `plant-seed-*.json`, `mutants.json` and the reviews in
  `review.txt` and `review2.txt`.
