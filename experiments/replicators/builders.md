# Builders: von Neumann's kinematic constructor, on a grid of parts

Code: `apps/lab/src/replicators/builders/model.ts`. Own tests: `apps/lab/test/replicators-builders.test.ts`.
Final packet: `runs/replicators/builders/packet-3/` (seeds 1, 2, 3, 40,000 steps per run, made with the final code).

## The world

A 128 x 128 torus of cells, each holding at most one part. Parts are conserved exactly (`conserved()` counts cores,
body blanks and tape blanks separately) and come in three classes:

- **cores** (600): where a head can live;
- **body blanks** (2,400): stamped with a kind (grip, brace or strut) when placed;
- **tape blanks** (2,400): stamped with a symbol (grip, brace, strut, gap or END) when written.

Neighbouring parts can be bonded (four bond bits per cell). A part with no bonds is loose. Loose parts drift: each
step 1,024 random cells are probed and a loose part found there hops to a random empty cell up to three cells away
(a core with a head in it stays put). This drift is the open energy, like heat.

## The rules

The rules know parts, bonds and *heads*. A head is a small register set stored in a core cell: a state, a read
position, a write position, the cell of the core it is building, a stall counter. The tape a head reads is the
straight row of bonded tape cells running east of its core. Nothing else ties parts together. There is no machine
object; a "machine" is what the observer calls a core with a live head and an intact tape.

Each step, every live head (in an order rotated by the seeded Rng) checks that its core is still bonded to its tape
(if not, the head switches off for good) and then takes **one action**:

1. **Site.** Aim the arm at a random cell five rows up or down and up to six columns aside. If it is empty, that is
   the build site; otherwise try again next step.
2. **Core.** Search the head's reach (a square around its core) for a loose core, starting from a random cell, and
   move it to the site, where it waits (its head is "dormant"). No loose core in reach: wait. Site taken meanwhile:
   push a loose part aside, or count a stall; after 30 stalls give up and pick a new site.
3. **Build pass.** Read the next tape cell. A body symbol: fetch one loose body blank from within reach, stamp it with
   the symbol and place it in the next free body slot around the new core (22 slots in a fixed order, the tape row
   excluded), bonded to the new core and to the parts this head already placed next to it. A gap: place nothing (one
   read). END: go to the copy pass. Loose junk in a slot is pushed aside; a slot held by something bonded is
   skipped. No blank in reach: wait. If the new core is gone or no longer waiting, abandon the copy.
4. **Copy pass.** Walk the tape again from the start. For each cell, fetch one loose tape blank from within reach, write
   the symbol read and bond it to the end of the new tape (a straight row east of the new core). In `evolve` and
   `neutral`, 1 write in 40 (never END) writes one of the other three symbols instead: this copy slip is the only
   source of variation. The arm holds the growing end; if the half-written tape has come apart behind it, the copy is
   abandoned. Writing END switches the new core's head on and the parent goes back to step 1.

Every one of these actions can fail or stall, so abandoned half-bodies and half-tapes (wrecks) are common. With 11
symbols copied at a slip rate of 1/40, (39/40)^11, about 76%, of completed copies are exact; the rest differ from the
parent in one symbol, rarely two.

Only setup writes a whole tape or body at once: placing the founders, and placing the two stocks in an assay contest.
Neither happens inside `step()`.

**Wear.** Each step 1,024 random (cell, direction) probes; a probed bond breaks with probability 4/100 if a core with
a head (live or dormant) is within two cells, 1/100 if additionally a bonded brace touches either end (in `evolve`
and `nomut`), and 100/100 elsewhere. Tape is strong along its length: a tape-tape bond can only break at an end of a
chain that is neither capped by END nor held by an arm. So a live machine's tape can only be lost at its bond to the
core (which kills the head; median life about 550 steps without a brace guarding it). A dead core no longer holds
anything, so wrecks come apart fast and their parts go back to the loose pool. That is the turnover.

**What the kinds do** (in `evolve` and `nomut`): each bonded grip in the 5 x 5 around a core widens the head's search
square by one cell (radius 2 + grips, at most 8); a bonded brace cuts wear on the bonds touching it or its neighbours to
a quarter (a brace in one of the three slots next to the core guards the core-tape bond); a strut does nothing but
costs a blank and a fetch; a gap costs only a read. Body parts wear off over a machine's life, so a machine's reach
shrinks as it ages.

The tape has 12 cells in every condition (11 symbols + END); the copy slip is a substitution, never an insertion
or deletion. Length is therefore not a trait here; body size is (gaps build nothing).

## Founders and conditions

Founders: 30 copies of `strut grip strut strut brace strut grip strut strut strut strut END` placed at random with
their bodies built (setup, not dynamics), plus the loose parts scattered at random. The setup uses the seed only, so
founders are identical in all three conditions (tested). The founder works but is plainly untuned: two grips, a brace
in slot 4 (not next to the core), eight struts.

All differences between conditions are in one table (`PHYSICS` in the code):

- `evolve`: kinds have their effects, copy slips on.
- `nomut`: kinds have their effects, copy slips off. Every tape in the world stays the founder tape (tested).
- `neutral`: copy slips on at the same rate, but no kind has an effect: every head has the founder's reach (radius 4),
  braces do not slow wear, and a gap places a strut, so every symbol costs the same blank and the same action. Since
  every tape has the same length, every tape costs the same parts and the same actions per copy. This is exact, not
  approximate: with copying exact, worlds founded on all-grip, all-gap and founder tapes run bit for bit the same
  (same occupancy, bonds, head states and births; only the stamps differ; tested). Under neutral physics, contests of
  all-grip against all-brace, all-grip against founder and all-gap against founder tapes give the same eight
  per-world shares to the last digit (pooled 0.506). The
  neutral world is the founder world with its effects frozen at founder values, not a crippled one: it carries 30 to 60
  machines, as `nomut` does.

## The observer

`census()`, `render()` and the births counter only read the state; the dynamics never read them. A **machine** is a
core whose head is live and whose tape runs intact from the core to an END cap. A **birth** is a head switched on at
step t on a newly built core (the head records the step it was switched on; only the observer reads that). Family key:
FNV hash of the tape symbols. Census columns: `replicators`, `births`, `bodyParts` (non-gap symbols per tape),
`grips`, `braces` (symbols per tape), `guard` (share of tapes with a brace among their first three symbols, that is
next to the core), `reach` (mean actual search radius, which falls as grips wear off), `families`, `loose` (share of
parts lying loose).

The picture: each machine's core and body blocks are tinted by the number of grips on its tape (slate for 0 or 1,
pale grey for the founder's 2, yellow for 3 and 4, orange and red for 5 and 6, magenta and violet for 7 and 8 or more);
its tape is a thin strip running east coloured by symbol (orange grip, blue brace, grey strut, dark violet gap, white
END tip). Copies under construction and wrecks are drawn in kind colours at 70% and 35% brightness, loose parts dim
grey. The takeover shows as pale grey machines giving way to yellow, orange and red ones while the world fills up; in
`neutral` the machines stay few and mixed in tint.

## The assay

`assay(seed, condition)`: run the condition for 40,000 steps from the seed; take the tapes of every machine at the end;
start 8 fresh worlds of 40 founders each, half drawn at random from those tapes and half the founder tape, interleaved
(the halves take turns at being placed first), with copy slips off and the source condition's physics. Each part
carries a hidden origin tag, stamped by a head onto every part it places from the tag of its own core; no rule reads
it (tested: swapping the tags leaves the run identical). After 6,000 steps, `share` = parts in live machines carrying
the end-of-run tag / all tagged parts in live machines, pooled over the 8 worlds. Calibration: founder-against-founder
contests of this shape gave per-contest shares with mean 0.52 and SD 0.11 (16 contests, measured before the halves
took turns at being placed first), so the pooled noise floor is about 0.04. Because neutral physics is blind to the
tapes, the three neutral assays below and the neutral contests further down are themselves draws from the noise floor
under the final code: 0.458, 0.435, 0.504 and 0.506.

## Results (packet-2)

Head-to-head assay:

| condition | seed 1 | seed 2 | seed 3 |
|---|---|---|---|
| evolve | 0.989 | 0.979 | 0.979 |
| neutral | 0.458 | 0.435 | 0.504 |

Traits at step 0 and step 40,000 (founder: bodyParts 11, grips 2, braces 1, guard 0; machines 30):

| condition, seed | machines | grips | braces | guard | bodyParts |
|---|---|---|---|---|---|
| evolve 1 | 117 | 3.79 | 2.72 | 0.34 | 9.04 |
| evolve 2 | 121 | 4.48 | 3.01 | 0.74 | 9.50 |
| evolve 3 | 116 | 3.29 | 2.94 | 0.92 | 8.73 |
| nomut 1 to 3 | 48, 53, 49 | 2 | 1 | 0 | 11 |
| neutral 1 | 28 | 2.11 | 3.21 | 0.79 | 8.18 |
| neutral 2 | 49 | 1.78 | 3.47 | 0.25 | 9.00 |
| neutral 3 | 40 | 1.48 | 3.25 | 0.68 | 7.98 |

Six more neutral seeds (4 to 9, same code, outside the packet) end with grips 1.92, 2.22, 2.77, 2.07, 1.93, 2.67 and
braces 2.36, 2.53, 2.43, 2.16, 3.96, 2.67.

What this says:

- **Grips are selected.** In `evolve`, grips per tape rise on all three seeds (2 to 3.3, 3.8, 4.5) and are still rising
  in the last quarter (seed 1: 3.52 to 3.79, seed 2: 3.40 to 4.48, seed 3: 3.07 to 3.29). Across nine neutral seeds
  they end between 1.5 and 2.8. The world's mean actual reach goes from 4 to 4.9 to 5.8.
- **The world fills up.** Evolved populations reach about 115 to 120 machines against about 50 for the founder
  (`nomut`) and 30 to 60 in `neutral`; loose parts fall to about 20% (65% in `nomut`). As the evolved machines drain
  the loose pool, reach matters more, which is why grips keep climbing: the arms race is against everyone else's
  reach in a closed supply of parts.
- **Braces and the guard position are not clearly selected in the final runs.** `braces` and `guard` end in the same
  range in `evolve` and `neutral`. In isolation a brace next to the core beats the founder (0.96, below), and in an
  earlier version with a lower copy-slip rate (1/60, packet-1) `guard` separated cleanly (evolve 0.68 to 0.98, neutral
  0 to 0.35) while grips separated on one seed of three. With three seeds per rate I can only report that, not explain
  it; faster drift at 1/40 is one candidate.
- **Bodies do not shrink to a minimum.** `bodyParts` falls a little in both `evolve` and `neutral` (mutation pressure
  towards a quarter of each symbol). Struts are replaced by grips more than by gaps, because a grip costs the same blank
  as a strut and pays for it.
- **The assay agrees**: evolved stock takes 98% of the material against the founder on every seed; neutral stock sits
  within the noise floor of 0.5 (0.435 is about 1.6 noise-floor SDs low).

Pairwise contests (evolve physics, copying exact, 8 worlds of 6,000 steps, share of the first tape):

| first tape | against | share |
|---|---|---|
| founder with two struts made grips | founder | 0.897 |
| founder with its brace moved from slot 4 to slot 0 (next to the core) | founder | 0.960 |
| founder with 7 of its 8 struts made gaps | founder | 0.958 |
| all gaps (a bare core, reach 2) | founder | 0.041 |
| brace, five grips, five gaps | brace, ten grips | 0.418 |

So the bare minimum loses: a core with nothing built around it cannot reach enough parts. A body of grips beats a
smaller body of grips and gaps.

## What I tried

1. **Starting design** (cores heavy and non-drifting, 300 cores, reach 1 + grips, uniform wear): went extinct by step
   3,000. Heads waited for a core within reach that never came.
2. Build sites only straight up or down: parents boxed in by their own parent and child. Now the site is aimed at a
   random cell up to six columns aside.
3. Uniform wear left wrecks holding most of the matter (only 50% loose). Added the "held" rule: a head keeps bonds within
   two cells of its core in repair; elsewhere bonds break fast. Then the growing end of a copy tape frayed off; the arm
   now holds the end it is writing.
4. **Insertions and deletions in the copy, with neutral paced by tape length** (a tape of length L got L/12 actions per
   step). Not neutral: in `neutral` tapes shrank from 12 to under 3 cells, because a short tape needs fewer parts from
   a depleted neighbourhood and fits into smaller gaps. I dropped length change: tapes keep their length, the slip is a
   substitution, and the gap symbol makes body size heritable in a way that can be made exactly neutral.
5. Wear at 6/100 near a head: the founder died out in `nomut` and `neutral`, and `evolve` survived only by
   evolutionary rescue. Back to 4/100, where the founder holds about 50 machines.
6. Copy slip 1/60 (packet-1): guard selected, grips only on one seed. 1/40 (final): grips selected on all seeds, guard
   lost in drift.

## Known weaknesses

- **One trait carries the result.** Grips are clearly selected; braces, the guard position and body size are not
  distinguishable from drift in the final runs.
- **Short runs**: about 2,200 births per run among about 115 machines, with a machine living some hundreds to a few
  thousand steps, so only a few tens of generations at most. The grip
  race is still going at the end, but whether it turns into anything beyond "more grips, up to the reach cap of 8"
  is not shown. There is no second replacement of a different kind, no parasites, no frequency-dependent cycling.
- **No stealing from wrecks.** A head can only take loose parts; wrecks come apart by wear (fast, because no head
  holds them) and their parts then become available to whoever is nearest. That is a fixed rule, not something that
  evolved.
- **No sterile tapes**: every tape builds a core and a head (the core is placed before the tape is read), so "a tape
  that stops making a working machine" cannot happen here. A tape can only make a poor one (an all-gap tape loses
  0.04 against the founder).
- **The head is a given.** Heads are registers in a core cell, and a core with a head always runs the same
  build-then-copy program. Only what is built varies. Von Neumann's constructor builds its own constructor from the
  tape; this one does not.
- **Tape length is fixed.** The theme's "longer tapes take longer" is not a live trade-off here, because I could not
  make length variation neutral in the `neutral` condition (see try 4).
- **Neutral composition drifts unevenly.** Across nine neutral seeds braces end higher (mean 2.9) than grips (mean
  2.1), although the founder starts with more grips and the slip is symmetric. Neutral physics is proven blind to the
  tapes with slips on as well as off (worlds founded on all-grip and all-brace tapes, slips on, run identically in
  everything but the symbols; tested), and the slip's choice among the other three symbols is uniform (2 x 10^7 draws
  per seed, shares 0.333 +- 0.001). So the asymmetry is sampling: each neutral world's tapes descend from a few recent
  ancestors (30 to 60 machines, about 20 families).
- **Shares near 1 in evolve** say the evolved stock wins, not by how much per generation.
