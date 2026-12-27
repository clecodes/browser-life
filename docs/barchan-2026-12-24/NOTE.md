# Barchan: herds of sand dunes

24 December 2026. A first look on seen seeds. It confirms nothing, and nobody but an agent has watched it.

**It failed.** Two halves failed, at two settings. With the setting that makes real crescent dunes, the world never
holds enough of them: the dunes merge faster than they calve, and after 1,200 to 4,800 sweeps of the desert one ridge
or two or three giant dunes are left, with crust or without. That is too few for a herd. With the setting that keeps
hundreds of heaps for good, the heaps are low bumps four grains high, not dunes, and selection never saw a heap: the
variant named beforehand died out, and the one that spread did so grain by grain, faster when contact was taken away.
The end pictures of the runs and of the knock-out cannot be told apart.

**If this works completely, you will see** a desert of ordinary crescents sort itself into herds of visibly different
dunes, with calves shaped like the dune they came from, and one build of dune run down and replace another.

## The world

A torus of 384 by 192 squares of bare rock with sand on it, seen from above. Each square holds a stack of grains. One
step picks one square. If it has sand and does not lie in the wind shadow of higher sand upwind, its top grain hops
downwind. Where it lands it stays for certain in a wind shadow, and otherwise with a better chance on sand than on rock.
If it does not stay it hops again. A stack that stands too steep above a neighbour slides. This is the usual slab model
of dunes, and nothing in it says "dune". A sweep is 73,728 steps, one for every square.

Every grain carries a crust of 12 bits, or none. Four bits of a grain are matched against four bits of the grain it
springs off: the better they fit, the shorter it hops (1 to 5 squares in these runs; plain sand hops 3). Two bits of
the top grain of a stack are matched against two bits of the grain under it: the better they fit, the steeper the stack
may stand (1 to 3 grains above a neighbour; plain sand 2). The first crust is chosen so that a desert of it behaves
exactly as plain sand. A grain that has a grain above it looks, about twice in every sweep, at one grain it touches,
and if that grain has a crust it takes a copy, with one bit slipped about once in 4,000 copies. A grain that hops or
slides is rubbed bare one time in eight. The number of grains never changes. A "build" below means how a crust behaves
among its own kind: its hop length and its steepness.

What is declared: grains, their crusts, the wind. What is not: dunes, their births and deaths, kinds of crust. Dunes are
found afterwards by an observer that calls a patch of squares with three or more grains a heap and follows heaps by
overlap. That is the observer's choice.

The knock-out: a buried grain takes a crust on exactly the same occasions, but copied from a crusted grain drawn evenly
from the whole desert, not from the grain it touches. It cannot leave out the grain's own dune.

## Two settings

The liveness screen ran 32 settings on seeds 5 and 6 with no crust, 2,712 sweeps each. The rule written before the
screen (most heaps among settings that move, calve and meet) chose deeper sand with a short wind shadow. A picture showed
that this is a level sheet of sand with about 300 low bumps, not dunes
([first-setting-seed-1-end.png](first-setting-seed-1-end.png)). So I wrote a second rule, before any result on seeds 1
to 4 existed: at least half the heaps are crescents on both seeds, they move, calve and meet late in the run, and then
most heaps. It chose shallower sand with a long shadow: real crescents on bare rock
([crescents-seed-1-early.png](crescents-seed-1-early.png)), but only 5 of them at the end of the screen. Everything was
run at both settings. I had looked at seed 5 at the second setting before writing the second rule.

- Bumps setting (first rule): 2.0 grains a square, hop 3, a wind shadow that falls 1.6 grains for every square.
- Crescent setting (second rule): 1.5 grains a square, hop 3, a wind shadow that falls 0.8 grains for every square.

## The two assays

Both on seeds 5 and 6, no slips in the planting assay.

**What does one slip do?** A crust has 12 neighbours one bit away. They make four builds: sticky (hops shorter), loose
(hops longer), steep, flat. A desert of each was run against a desert of the first crust.
- Bumps setting: all 4 change what can be measured and all 4 still make moving heaps. Sticky gives 41 and 50 wide heaps
  where the first crust gives 296 and 274. Steep gives taller, faster heaps. The differences are in counts and speeds.
  The heaps stay about 4 grains high.
- Crescent setting: with 3 to 9 dunes in a desert the builds cannot be told apart from seed to seed. By the tool's rule
  0 of 4 change what can be seen and 2 of 4 still work.

**Does a planted crust spread, and do the herds stay distinct?** A second crust was put into some heaps at sweep 200.
Before the run I named sticky as the one that should win.
- Bumps setting (planted in 13 and 6 of 289 heaps, only 1.9% and 1.7% of crusted grains, which was my planting rule's
  fault): sticky was gone by sweep 1,400 on both seeds, and the same in the knock-out. Loose and flat died out. Steep
  took over: 15% at sweep 500, about 50% at 800, over 99% by 2,300. In the knock-out steep was over 99% by sweep 500.
- Crescent setting (planted in 5 of 16 and 2 of 20 dunes, 7.2% and 6.6%): sticky was gone by sweep 2,500, and by 1,900
  in the knock-out. Steep reached 95% and 92% by sweep 3,180. In the knock-out it reached 99% and 98% by sweep 400.
  Loose drifted from 7% to 22% and 11%.
- The planted herds did not stay distinct. The share of crust variety that lies between heaps, not inside them, starts
  at 1. For steep at the bumps setting it was 0.15 and 0.13 by sweep 500, while steep still held only 15% of the crusted
  grains.
  For sticky at the crescent setting it was 0.13 on seed 5 and 0.59 on seed 6 at sweep 300, and under 0.1 by sweep 900.

So selection is there, but it works on grains. The crust that wins spreads through every heap at once. It takes about
200 sweeps when a grain copies from anywhere and 2,000 or more when it copies from the grain it touches. Contact slows
it down. It does not carry it.

## What happened

Crescent setting, seeds 1 to 4, 5,000 sweeps (368,640,000 steps), with slips. "Dunes" are the observer's heaps. A herd
is a build that at least two dunes are mostly made of.

| Seed | Dunes at sweep 100, 1,000, 2,500, end | Two dunes or fewer from sweep | Herds at end | Calvings, meetings | Knock-out: dunes at the same sweeps | Knock-out: two or fewer from | Knock-out: herds at end |
|---|---|---|---|---|---|---|---|
| 1 | 53, 4, 1, 1 | 2,100 | 0 | 63, 117 | 62, 5, 2, 1 | 2,200 | 0 |
| 2 | 58, 5, 1, 1 | 1,200 | 0 | 41, 87 | 44, 6, 3, 1 | 3,900 | 0 |
| 3 | 37, 2, 1, 1 | 1,700 | 0 | 38, 91 | 61, 2, 1, 1 | 1,500 | 0 |
| 4 | 42, 4, 1, 2 | 4,200 | 0 | 62, 114 | 45, 5, 2, 2 | 4,800 | 0 |

On seeds 1 to 3 the end is one ridge 30 grains high that spans the whole desert
([crescents-seed-1-end.png](crescents-seed-1-end.png)). On seed 4 it is two giant crescents that feed each other
([crescents-seed-4-end.png](crescents-seed-4-end.png)). The knock-out ends the same way on the same seeds. There were
never more than two herds, and none at the end. Plain sand with no crust does much the same: on seeds 5 to 8 at this
length it ended with 2, 3, 1 and 1 dunes. On seeds 5 and 6 the last dunes still calved and met now and then. On seeds 7
and 8 one ridge was left from sweep 1,300 and 2,600 and nothing happened after. The fault lies in my second rule: it
asked for crescents that calve and meet, and set no lowest number of dunes. Five dunes was never enough for a herd.

Bumps setting, seeds 1 to 4, 10,000 sweeps (737,280,000 steps), with slips. Variety between heaps runs from 0 (every
heap holds the same mix of crusts) to 1 (every heap has its own crust).

| Seed | Heaps at end | Heaps mostly of one build, by build | Mixed heaps | Variety between heaps | Knock-out: heaps | Knock-out: mostly one build | Knock-out: mixed | Knock-out: variety between heaps |
|---|---|---|---|---|---|---|---|---|
| 1 | 334 | 100, 95, 49 and two smaller | 85 | 0.20 | 345 | 0 | 345 | 0.01 |
| 2 | 337 | 175, 41, 5, 3 | 113 | 0.17 | 324 | 0 | 324 | 0.01 |
| 3 | 353 | 189, 89, 10 | 62 | 0.21 | 372 | 0 | 372 | 0.01 |
| 4 | 351 | 75, 46, 35 and four smaller | 173 | 0.18 | 334 | 22 | 312 | 0.01 |

Here copying by contact does sort crust into patches of heaps, and the knock-out does not. But this is a number, not
something to see. Heaps of the two commonest builds have the same shape (3.8 grains high, 9 to 10 squares long, 10 to 12 wide,
in every seed). Speed by build changes order from seed to seed. The end pictures of the eight runs cannot be told apart by
eye (`runs/ideas-2026-12-24/barchan/blind-first/`). The lead also swaps back and forth between two builds for the
whole run (9, 6, 13 and 13 changes that held 200 sweeps or more), so no build replaced another for good.

The two arms did settle on different sand. With contact the desert went over to flat builds. In the knock-out it kept
builds of normal steepness. Over the late half of the runs the heaps drifted at 0.04 squares a sweep with contact and
at 0.05 to 0.06 in the knock-out, and stood 3.85 against 3.95 grains high. That is a difference across the whole
desert, not between herds, and it does not show in the still pictures. I have not put films of the two arms side by
side.

## Is it real?

No. The best-case sentence asks for three things to see, and none is there.

- Herds of visibly different dunes: at the crescent setting there are too few dunes for a herd and they end as one
  ridge. At the bumps setting there are patches of crust, but the heaps in them look alike.
- Calves like their parent: the readout cannot be used. At the crescent setting 5 of 28 calves had their parent's
  commonest crust when they were 150 sweeps old, and 0 of 29 in the knock-out. Both are below what luck would give.
  The likely reason is that the commonest crust of the whole desert changes while a calf grows, so the calf is compared
  with a crust that is already gone. I did not check this. At
  the bumps setting 4 to 8 calves in a run lasted 150 sweeps, out of about 6,500 calvings: the bumps are not lasting
  bodies. The readout also cannot tell copied crust from sand the calf carried away.
- One build of dune replacing another: crusts do replace each other, over and over, but through all heaps at once. In
  the planting assay the knock-out did it about ten times faster. A crust's fate depends on how it fits the grains
  around it, not on the dune it sits in: at the bumps setting the planted flat crust died in 100 sweeps, while another
  crust of the same build arose by a slip and took the lead by sweep 150 in all four runs.

The knock-out did what it claims. At the bumps setting copies and slips match between the arms within 1% (about a
billion copies and 247,000 slips a run). At the crescent setting they match within 7%, because the count follows how
the dunes happen to stand. The knock-out never failed to find a donor (0 misses in all runs).

## What was wrong on the way

- The review (Codex Sol 6.2, High, read-only, before any long run) found no way to lose or make a grain and no draw
  that cannot be repeated. It found nine other things, all fixed before the first job:
  - High: the knock-out skipped a copy when 64 draws failed, and favoured grains in thin stacks. Now the donor is drawn
    evenly over grains, and a miss falls back to the touching grain and is counted.
  - Medium: a burial copy could leave a stack too steep. It is settled again now.
  - Medium: sorting and calf resemblance could register with one crusted grain in a heap. Heaps now need 20.
  - Medium: a square flickering across the height threshold counted as meetings and calvings. A heap must now have
    lasted three looks.
  - Medium: tools reported intervals they had not measured. They now run whole looks and record the steps done.
  - Medium: the planted share could count crust that was already there. The tool now refuses that.
  - Low: a very long flight could reuse a rub draw. Fixed.
  - Low: restore accepted a broken snapshot. It checks now.
  - Low: two tests passed only because settings are in the digest. They compare the sand now.
- The fixes were not sent back for a second review.
- A stronger slope test written after the review found one more fault: after a lift, the square the grain left could
  stand too steep. Fixed before the first job. The kernel has not changed since, so no full run had to be repeated for
  that reason.
- The screen ran before the assays, in one job, because the parent's guidance for this idea says to show first that
  dunes live with no crust.
- 32 settings were tried in the screen. The first rule's choice was replaced once, by a second written rule, as told
  above. That cost a third job: assays, full runs and knock-out again at the crescent setting. A fourth short job ran
  plain sand on seeds 5 to 8 at full length, so seeds 7 and 8 are seen now too. The brief asks for one setting and I
  ran two.
- Before the screen I looked at seed 1 with no crust at three sand depths to set the page's default depth. The run
  settings were still chosen by rule on seeds 5 and 6.
- No repair was used and no rule was added.

## Not shown

- Fresh seeds. Everything here is on seeds 1 to 8, all seen.
- A setting with many real dunes that last. The 32 settings gave either many low bumps or a few real dunes that merge.
  A much larger desert, or sand blown in at the upwind edge, might hold a field of crescents. Neither was tried, and
  the second would be a new rule.
- Whether crust speeds up or slows the merging. The runs with crust and the runs without are on different seeds. That
  is not a comparison.
- A knock-out for the loose and flat plants.
- Anything about what the many crusts in the knock-out desert do to each other. No build holds half of any heap there.

## See it

- Page (dev only): `apps/lab/barchan/`, at `/barchan/` on the lab's dev server. The crescent setting is
  `/barchan/?set={"hop":3}` and the bumps setting is `/barchan/?set={"depth100":200,"hop":3,"shadowNum":8}`. The
  checkbox switches to the knock-out.
- Film: `runs/ideas-2026-12-24/barchan/film.mp4`, 54 seconds, seed 4 at the crescent setting. Six moments from sweep
  833 to sweep 5,000, each 59 sweeps long. Dunes march and merge. It shows no crust.
- Blind sheet: `runs/ideas-2026-12-24/barchan/blind/` (crescent setting, ends of the runs and of the knock-out) and
  `blind-first/` (the same for the bumps setting).
- Tools in `experiments/barchan/`: `look.ts` (one run), `screen.ts` (the liveness screen and both rules), `mutants.ts`
  and `plant.ts` (the assays), `table.ts` (the tables above), `film.mjs` (film and stills).
- Raw run files in `runs/ideas-2026-12-24/barchan/`: `c-seed-1..4.json` and `c-control-seed-1..4.json` (crescent
  setting), `seed-1..4.json` and `control-seed-1..4.json` (bumps setting), `c-bare-seed-5..8.json` (no crust),
  `plant2-*.json` (planting, crescent setting), `plant-*.json` (planting, bumps setting), `mutants-seed-*.json` and
  `c-mutants.log` (one slip, crescent setting), `first-setting/` and `mutants.log` (one slip, bumps setting),
  `screen.json`, `c-table.log` and `table.log` (the two tables), `review.txt`.
