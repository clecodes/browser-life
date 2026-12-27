# Dance: flights learned by watching

24 December 2026. One of ten first looks. Seen seeds only, and nobody but an agent has watched it yet. It confirms
nothing.

The best case below was not met. None of the three halves failed: the eye can see a planted dance, copying can carry a
dance from flyer to flyer, and the world stayed alive. What failed comes after those. The meadow did not break into
local dances in different corners: a flyer's neighbours are no more like it than flyers far away. And by the measure
set before the runs, no dance went stale and gave way to a new one. What you do see is this. The plain circle is gone
within 40,000 steps on all four seeds. With the eye, the meadow holds tangled flights about 13 squares wide for the
whole run. With the control, flights shrink to dots and short bars 2 to 4 squares wide. Looking at the pictures, there
are two kinds of flight side by side with the eye, hollow rings and strokes through the middle, and the stroke kind
looks different on each seed. I found that by looking, and made a count for it afterwards, so it is a lead and not a
result.

**If this works completely, you will see** a dark meadow that begins with everyone flying the same plain circle break
into local dances you can tell apart at a glance, each spreading, going stale and giving way to one nobody wrote.

## The world

A dark meadow, 256 squares each way, that wraps round. 64 perches in a grid, one flyer to a perch. Every flyer is the
same body and has no genes. A dance is a round of 48 beats, and a beat is a heading (one of 16) and a push (0 to 3) held
for 4 steps. A spring ties the flyer to its perch and drag slows it, so a repeated round traces a closed figure. Everyone
starts with the same figure, a plain circle 22.7 squares wide.

Every 64 steps one perch, picked by a hash, empties and a newcomer takes it. So a flyer lasts about 4,000 steps. The
newcomer sits and watches for one round. It gets only glimpses: the places of glowing flyers within 60 squares, rounded
to a 4 square grid, one a beat, and none of a flyer hidden behind a nearer one. Its eye has 64 motion cells, 16
directions by 4 speeds. A watched flyer's pull is how much it drives cells that the others in view leave quiet. The
newcomer then follows the flyer with the strongest pull for two rounds. Each beat it picks the heading and push that
bring it nearest the last glimpse. What it did in the second round is its dance for life. Nothing else passes from one
flyer to another.

Declared: the flyer, its perch, the round of 48 beats, the eye, the rule "follow the strongest pull". Not declared: any
figure other than the first circle, any score for a figure, any list of figures to choose from.

Glow is counted in whole units. A flyer sheds one a step where it is; the unit lies there 384 steps and returns to the
dark, which newcomers draw from. Flyers, trail and dark always add up to 1,048,576. The picture is that trail and
nothing else. A flyer that outlives its 16,000 units goes dark and is not seen (about one flyer in fifty).

Choices the council's text left open, all made before any run on seeds 1 to 4:

- A beat stores a heading, not a turn. A turn that carried over from round to round would make every figure rotate a
  little each round, and no figure would hold still to be looked at.
- "Which perch empties" is a hash every 64 steps. Lifetimes therefore vary around 4,000 steps.
- The newcomer centres the figure it follows on the mean of the glimpses it had while watching. It never reads the
  teacher's beats, perch or exact place.
- A motion cell is driven by where a flyer is now against where it was two glimpses ago.
- Ties in pull are broken by a hash.
- A newcomer whose teacher leaves the meadow sits down and watches again. The meadow tells it so; it does not have to
  work it out from missed glimpses.

## The control

One setting. The newcomer watches with the same eye and follows with the same errors, but its teacher is picked by a
hash from all the flyers it saw moving. Who retires, and when, is the same in both arms.

## The two assays

Distances between two dances are in squares: the average gap between the two figures once each is centred on its own
middle. Two unrelated hand-made dances are 3.4 apart on average.

**Can copying carry a dance?** Yes, for a few hand-overs, and it wears as it goes. Sixteen hand-made dances were each
handed from flyer to flyer. After 1, 2 and 4 hand-overs the copy was 0.92, 1.17 and 1.49 squares from the original, and
16, 13 and 9 of the 16 were still nearer their own original than any other. So likeness is not gone in two hand-overs.
The copy also shrinks: after four hand-overs it is 0.80 of the original's width. The figure of eight and the triangle
kept their shape worst (2.8 and 2.7 away after four).

**Can copying reach a new dance from the circle?** Yes. In the first 16,000 steps of two control meadows (seeds 5 and
6), 421 dances were learned. 238 differ from the circle by a square or more, and 234 of those are passed on, meaning
their own pupil lands nearer to them (0.50) than a pupil of the circle does (6.56). Three move too little to be seen.
Most of the big changes are small shrunken pieces, learned from a flyer near the edge of view that was seen badly.

**Can the eye see a planted dance?** Yes. Three of 64 flyers were given a hand-made dance, a dash or a figure of eight,
in 12 meadows (seeds 5 and 6, three placements each). In the first 8,000 steps, newcomers that could see a planted
flyer chose it 151 times of 368, where picking at random would give 35. In the control it was 35 of 380, against 39 by
chance.

**Does the planted dance then spread?** Only half way, and this needs care. With the eye, the planted flyers' pupils
and their pupils held more than half the meadow after 60,000 steps in at least 6 of 12 meadows, and in 0 of 12 with the
control. All six were figure of eight meadows, where they held all of it. But by then the dance they flew was 5.0 to
5.7 squares from the figure of eight and 3.5 to 4.0 from the circle. So the line of descent spread and the figure did
not. The dash kept its shape (0.7 to 1.3 from the plant) in the pupils that were counted, at least 4 to 22 of about 55.
"At least" matters here: a pupil whose teacher was itself still following when the pupil finished gets no recorded
line, and counts as not planted. In one full run 47 of 57 flyers had no recorded line by 40,000 steps. So these counts
can be far too low, never too high, and the dash may have spread further than they say.

## What happened

Seeds 1 to 4, 2,000,000 steps each, about 27,000 dances learned a run. The settings are the defaults. Each number is
the mean over the second half of the run, from 50 looks. "Copy" is how far a newly learned dance is from its teacher's,
and "stranger" how far the same dance is from that of a dancer who is not the teacher, the teacher's teacher or
another pupil of that teacher. A group is a set of three or more
dancers linked by pairs less than 1.3 squares apart (a line set from the copying assay before these runs).

| run | width | from circle | to neighbours | to far flyers | groups | largest group | new since last look | copy | stranger |
|---|---|---|---|---|---|---|---|---|---|
| eye 1 | 12.7 | 4.3 | 1.16 | 1.11 | 1.6 | 45 | 0.00 | 0.51 | 1.10 |
| eye 2 | 12.3 | 4.4 | 1.12 | 1.10 | 1.3 | 52 | 0.00 | 0.64 | 1.09 |
| eye 3 | 12.8 | 4.0 | 0.85 | 0.88 | 1.0 | 56 | 0.00 | 0.70 | 0.88 |
| eye 4 | 13.0 | 4.1 | 1.00 | 0.97 | 1.0 | 55 | 0.00 | 0.52 | 0.97 |
| control 1 | 2.5 | 9.2 | 0.34 | 0.41 | 1.0 | 56 | 0.00 | 0.17 | 0.40 |
| control 2 | 3.9 | 8.6 | 0.13 | 0.15 | 1.0 | 56 | 0.00 | 0.08 | 0.15 |
| control 3 | 4.0 | 8.7 | 0.14 | 0.18 | 1.0 | 56 | 0.00 | 0.05 | 0.17 |
| control 4 | 2.0 | 9.7 | 0.10 | 0.13 | 1.0 | 56 | 0.00 | 0.05 | 0.13 |

Final digests, eye 1 to 4: `3ebc06f3af0348a5`, `4a2aee51816a7f6b`, `4a5abd8e5d9cb7ca`, `984b0ed951e1a848`. Control 1 to
4: `f6a1697cf2e739d0`, `52f8f282e3d2a514`, `032e42c400e55472`, `8809bf5e1a02d6c0`.

Read against the best case:

- **Local dances in different corners: no.** With the eye, a flyer's neighbours are as far from it (0.85 to 1.16) as
  flyers across the meadow (0.88 to 1.11). A flyer sees 60 squares each way, about a sixth of the meadow. Whether a
  shorter view would make corners was not tried: a view of 40 was screened for liveness only.
- **Dances you can tell apart: not by this measure.** Almost every dancer falls in one group. Two groups showed in 21,
  9, 0 and 1 of the 50 looks on seeds 1 to 4.
- **Going stale and giving way: not by this measure.** The share of dancers unlike anything flying at the last look is
  0.00 on average and never above 0.04 with the eye. (The control's highest was 0.18, at one look on seed 1.)
- **Heredity: yes, weakly.** A new dance is nearer its teacher (0.51 to 0.70) than a stranger (0.88 to 1.10).

What the pictures show, and the measure above missed. With the eye, every seed ends with two kinds of flight mixed
across the meadow. One is a hollow ring about 13 squares wide. The other passes through its own middle again and again,
and it looks different on each seed: strokes leaning one way on seed 1, upright strokes with a loop on seed 2,
starbursts on seed 3, strokes leaning the other way on seed 4. The two kinds are less than 1.3 squares apart by the
distance above, which is why it put them in one group.

After seeing that, I made a second count: a flyer is a "ring" if it spends less than a twentieth of its round within 3
squares of its own middle. This count was made after seeing seeds 1 to 4, so it proves nothing yet. Rings against the
rest, from the six saved states of each run (at 4,000 steps, then every 400,000):

| seed | 4,000 | 400,000 | 800,000 | 1,200,000 | 1,600,000 | 2,000,000 |
|---|---|---|---|---|---|---|
| eye 1 | 51 / 3 | 21 / 35 | 32 / 25 | 37 / 19 | 41 / 15 | 32 / 25 |
| eye 2 | 54 / 0 | 28 / 28 | 41 / 15 | 34 / 22 | 40 / 16 | 30 / 26 |
| eye 3 | 55 / 0 | 1 / 54 | 29 / 26 | 5 / 52 | 1 / 55 | 35 / 21 |
| eye 4 | 42 / 14 | 37 / 20 | 13 / 43 | 38 / 18 | 35 / 21 | 35 / 22 |

Six states a run is too few, so a last job repeated the same eight runs with a look every 10,000 steps (200 looks).
All eight final digests came out the same as the first time. So did width, distance from the founder, near and far
distance and the group counts at every shared look. Freshness and the copy, stranger and top-teacher shares did not
(corrected after the skeptic's pass): each is counted since the look before, which is now nearer. Eye seed 4 at step
40,000, for one, went from no freshness value to 0.018. The table above keeps the first job's values.
What the finer count shows, with the eye:

- The founder circle does not simply survive as the ring. On every seed the count of rings reaches exactly 0 early on
  (at 15, 6, 42 and 5 of the 200 looks on seeds 1 to 4), and stays at 2 or fewer for 50,000 steps on seed 2, for three
  stretches before 310,000 steps on seed 1, and from 60,000 to 490,000 steps on seed 3. Then rings about 13 squares
  wide are counted again and grow. A caution: the count has a hard line, so a figure that drifts across it changes
  kind without anything new being learned.
- After that the ring share swings. Its highest is 43 to 46 of about 56 on each seed. It went from under a quarter to
  over three quarters, or back, 2, 1, 2 and 3 times on seeds 1 to 4, counting from 100,000 steps on. On seed 3 it falls
  to 0 twice more (near 1,160,000 and 1,590,000 steps), and on seed 4 once (near 870,000). The share is near a half
  much of the time, so the many small crossings of a half (31, 19, 23 and 13) are mostly wobble.
- The kinds are not in corners. A flyer's nearest neighbours are of its own kind 0.54 to 0.68 of the time, and far
  flyers 0.56 to 0.68 of the time.
- On seed 4 the strokes' average lean is within 12 degrees of 55 at 130 of the 160 looks from 410,000 steps to the end.
  On seed 1 it is within 12 degrees of 122 at 72 of the 97 looks from 490,000 to 1,450,000 steps. From the six saved
  states: on seed 1 the strokes at 1,600,000 steps are 0.10 squares from the strokes at the end, so one form lasted at
  least 400,000 steps, about a hundred lifetimes. On seed 3 the strokes at each saved state are about 1.0 from those at
  the end, which is no nearer than two dances in one meadow at one time.

All of this is one count made after looking. It says the two kinds rise and fall against each other and that a stroke
form can last a long time. It does not say why.

In the control the last ring is gone by 140,000 steps on every seed and none comes back.

Stills: [seed 3 at 400,000 steps](seed-3-at-400000.png), all tangles; [seed 3 at 800,000](seed-3-at-800000.png), half
clean rings; [seed 4 at the end](seed-4-end.png), rings among leaning strokes;
[control seed 1 at the end](control-seed-1-end.png), dots and short bars.

## Is it real?

The control differs plainly, and a blind viewer will probably sort the eight end pictures at a glance: flights 13
squares wide against dots. That is a real effect of the eye, but it is not the best case, and part of it has a dull
cause. In the control a newcomer often follows a flyer near the edge of its view, which it sees badly, and learns a
shrunken piece. Copies of copies then shrink to nothing. The eye favours flyers that move a lot in view, so it avoids
those teachers. So "the eye keeps flights large" may mostly be "the eye avoids badly seen teachers". This look does not
separate the two.

By the distance measure, dances at the end of different seeds are as alike (1.00 to 1.25) as dances within one meadow
(0.95 to 1.23). So that measure does not show seeds going different ways either. The eye says the stroke kinds differ
between seeds; no pre-set number here backs that.

## What was wrong on the way

The Codex review (Sol 6.2, High) came before any run on seeds 1 to 4. Its findings, all fixed before those runs:

- Trail counts on one spot could wrap at 65,536 under extreme settings. Now 32 bit, with a test.
- `restore` accepted a broken trail record or a wrong total. It now checks both, with a test.
- Callbacks fired in the middle of a beat, so a state saved inside one replayed differently. They now fire after the
  step, with a test.
- The recorded line of descent depended on the order flyers were visited. Fixed. Flight never depended on it.
- Range and hiding were decided after rounding, and the hiding flyer was not checked to be nearer. Both now use true
  places.
- "Copy" and "stranger" were not matched pairs and a stranger could be close kin. Now matched, and the nearest kin
  are kept out.
- Empty comparisons counted as zero. They are now "not available", and the screen treats that as not alive.
- The plant assay counted the wrong events as "at once" and counted the plants themselves as spread. Rewritten with a
  chance baseline.
- Eight of the nine scribble dances in the copying assay held an illegal push. Fixed, with a check.
- Small ones: bounds on three settings, a step guard, and the label "groups" in place of "styles", since a chain of
  near pairs can join two unlike dances.

The kernel changed in that review, so the assays were run again after it. The numbers above are the second run. The
kernel has not changed since, so the runs on seeds 1 to 4 did not need repeating.

The screen tried 16 settings on seeds 5 and 6, each one change from the defaults. 14 were alive. The two that were not:
a stronger drag, which takes a quarter of the speed each step in place of an eighth (flights shrank to nothing), and a
coarser 8 square glimpse grid (the meadow froze). The rule written in the screen before it ran was "use the defaults if
they are alive", so the defaults were used. No repair was used and no rule was added.

Three things went wrong that are not fixed:

- The record of which founder a flyer descends from is lost whenever a pupil finishes while its teacher is still
  following someone. That loss spreads, so over a long run the count of lines means nothing. It is not used above,
  except in the plant assay, where it can only make the counts too low.
- The pre-set distance cannot tell a ring from a stroke of the same size. The two kinds the eye sees fall in one group.
- The jobs did not follow the plan of four exactly. Mine were: the assays; the assays again with the screen, after the
  review; the full runs and the control together; and a last job that repeated the eight runs with more looks for the
  ring count.

The film's seed, 3, was chosen after seeing the results, because its swings are the largest.

## Not shown

- Fresh seeds. Everything here is seeds 1 to 6, all seen.
- That anyone but an agent finds the two kinds readable. Nobody else has watched.
- That the rings and strokes trading places is more than chance drift between two forms that both copy well. No cause
  is shown, and the ring count was made after looking.
- That the stroke kinds really differ between seeds. That is my eye on four pictures.
- That the eye's effect is more than avoiding badly seen teachers (see above).
- Any dance "going stale". The eye rewards being unlike the others in view, which should make a common dance lose its
  pull. This look has no test of that.
- Local dances. They did not appear with a view of 60 squares. The screen ran a view of 40 for liveness only and did
  not look for corners.
- Whether the planted dash figure spread, counted without the faulty line record.

## See it

- Page (dev only): `/dance/` in the lab. `cd apps/lab && npx vite --port 5303 --strictPort`, then
  `http://localhost:5303/dance/`. Seed box, pause, skip ahead, control toggle.
- Film: `runs/ideas-2026-12-24/dance/dance-seed-3.mp4`, 54 seconds, seed 3 with the eye, six saved states in order, 9
  seconds each. No captions.
- Blind sheet: `runs/ideas-2026-12-24/dance/blind/`, `run-1.png` to `run-4.png` and `control-1.png` to
  `control-4.png`. Two of the stills in this folder are copies of blind pictures with their names on, so sort before
  reading this note.
- Run files: `runs/ideas-2026-12-24/dance/seed-1.json` to `seed-4.json`, `control-seed-1.json` to
  `control-seed-4.json`, the same eight with 200 looks in `fine/`, `assay-mutants.txt`, `assay-plant.txt`,
  `screen.txt`, `review.txt`.
- Tools, in `experiments/dance/`: `look.ts` (one run), `mutants.ts` and `plant.ts` (the assays), `screen.ts`,
  `table.ts` (the table above), `across.ts` (seed against seed), `kinds.ts` (the ring count), `film.mjs`.
- Rules: `apps/lab/src/dance/kernel.ts`. Tests: `apps/lab/test/dance.test.ts`, 24 passing.
