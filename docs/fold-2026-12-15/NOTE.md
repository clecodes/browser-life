# Fold: what was tried and what it showed (15 to 16 December 2026)

Fold is a new world built to test one idea: that shape should come from growth pressing against material, not from
rules about bodies. This note is the short version. The full trail is in [DECISIONS.md](DECISIONS.md) (D1 to D41),
the bars in [BARS.md](BARS.md) with ten dated amendments, the rules in [SPEC.md](SPEC.md), the frozen settings in
`DIALS.json`, and the scored bar files beside this note.

How to read the numbers: bars were written before runs; settings were tuned on calibration seeds (11 to 13) and
frozen; each gate ran once on seeds 1 to 4 (1 to 3 for the shape stages). "Confirmed" means the same bars passed
again on seeds never used before (21 and up). Anything found after the fact says so. One machine, rules we wrote.

Two departures from that routine, both recorded when they happened: the hair-thrust calibration was read at step
90,000 of 100,000 because the job was cut off (D35), and the stiffness gate, which had no setting to tune, was
started before its calibration seeds finished (D34). The registered bars for the later stages are applied by
`tools/fold/verdict.ts`, `kb.ts` and `fingers.ts` to the saved files. The mixing index is taken over bodies that
hold grains; empty rings are left out (D40).

## The world in five lines

- A closed dish of particles: **wall beads** linked in closed loops, two kinds of **grain** (A and B) that stick to
  their own kind, and **fiber beads** in chains rooted on the wall. Food and waste live on a grid.
- Matter is counted exactly: every birth takes one food, every death gives one waste, light turns waste to food.
- All growth happens at the wall: a wall bead with enough A grains against its inner face can add a wall bead,
  make a grain, or start a hair.
- Each wall bead carries eight bytes that set how fast it does each of those, how much of its grain is B, and how
  stiff it is. A new bead copies the bytes of the bead that made it, with small errors.
- Nothing says "body", "divide" or "organ". A body is a closed loop found by looking.

## What it showed

**1. A growing wall on a bed of grains folds. Confirmed.** Grow the wall 1.6 times with the inside held fixed and it
buckles into fingers that last; with no growth nothing folds. Both held on seeds 1 to 3 and again on 21 to 23. The
grains need not be sticky.

**2. The balance of wall growth against filling growth picks the body's shape. Confirmed.** From one founder:
filling-led stays a smooth round body with islands of B inside and a fringe of hairs; in between it grows lobes,
then branches; wall-led ends as a packed labyrinth. The two grains sort into patches, and stop when their
affinities are made equal; hairs appear only when the hair byte is on. Ten bars on seeds 1 to 3, the same ten again
on 21 to 23. (The sweep trades one rate against the other, so it moves their ratio and their sizes together.)

![Five growth balances, filling-led at the top to wall-led at the bottom, three seeds](img/s3-gate.jpg)

**3. Bodies divide where their own folding brings the wall against itself, and daughters carry the parent's bytes.
Confirmed.** The only rule is that a wall touching itself may reconnect into two rings. One folding founder becomes
70 to 77 bodies on seeds 1 to 4 and 66 to 71 on seeds 21 to 24; on the fresh seeds parent and daughter bytes
correlate at 0.62 to 0.79, against 0.10 to 0.16 for shuffled pairs. Four bars on seeds 1 to 4, again on 21 to 24.

**4. Wall stiffness sets how often a body divides and how large bodies end up.** Two founders differing only in the stiffness byte, from
the same amount of wall: the soft one ends as 140 to 162 small bodies, the stiff one as 38 to 48 large, heavily
folded ones. All four seeds (1 to 4); not run on fresh seeds.

![Soft founders above, stiff below, four seeds](img/s4-gate-kb.jpg)

**5. Give hairs a push and bodies swim apart.** With each outward hair pushing the wall bead it grows from, lines
spread across the dish (44 to 61 units from where their founder sat, against 28 to 30) and 8 to 12 of 16 lines send
a body far from home, against 0 or 1. Mixing rose on all of seeds 1 to 4 and cleared its bar on the average (0.12 against 0.10); on one seed the rise was only 0.02. Most
neighbours are still kin: lines meet, the dish is not stirred. Not run on fresh seeds.

![Thrust off above, on below, four seeds](img/s6-gate.jpg)

**6. Selection. Two results, one of them confirmed.**

- *Left alone, what gets selected is growth rate.* In a population of sixteen founders, lines with a higher
  wall-growth byte left more descendants (rank correlation 0.69 across 64 founders, against a twin whose rules
  ignore the bytes). That was found after the runs, and growth rate is the byte the bars set aside beforehand as
  the trivial case.
- *With the growth bytes held equal and frozen, what gets selected is what a body is made of.* Lines that make
  less of the B grain, which has no job, leave more descendants: correlation −0.46 on seeds 1 to 4 (found after
  the fact there), then registered and **confirmed on fresh seeds 21 to 24: −0.56**, negative on every seed,
  nothing in the twin (−0.08) or in the two unused marker bytes. Eleven seeds of eleven have the same sign. (Seeds
  21 to 24 were new to this sixteen-founder setup; the single-founder division runs of result 3 had used the
  same seed numbers in a different setup.)
- *How far the route is shown:* a low-B founder on its own turns more of its food into wall (all four seeds). It
  also divides *less*, not more, on its own, so why it ends with more bodies in a crowd was not shown; the bar for
  the route needed both halves and got one.

## What it did not show

- **We found no selection on shape.** The stiffness byte changes bodies a great deal (result 4) and was not
  selected in its one gate (correlation −0.01 on seeds 1 to 4, not rerun): the same matter cut into more pieces is
  not more of the dish. An early hint that it was selected came from one seed with no twin and is withdrawn. The
  hair byte was only looked at on the three calibration seeds, with thrust on: pooled +0.02, one seed at +0.47. The
  prediction was dropped before a gate, so it is untested, not ruled out. What is selected (less waste, more wall) is close kin to "grow more".
- **A stiffer wall does not reliably give fewer folds.** It did on seeds 1 to 3 and tied on one of the fresh seeds,
  so it is not claimed.
- **The fold spacing follows the bead size.** On one calibration seed, bead spacing 1, 2 and 4 gave 9, 7 and 5
  fingers. In this world a bead is a unit of matter, so this is a property of the world, but the folds are not a
  continuum result.
- **Lobes and clefts, not chambers.** No closed inner chamber formed in any run. No layering either: B sits in
  islands, never as a core or a rind.
- **Hairs are all about the same length**, set by breakage at the frozen settings and not by the bytes; inward
  struts are rare.
- **Without thrust, dividing bodies stay packed in one clump** where their founder sat.
- **Heredity here is bookkeeping working.** Bytes are copied at insertion, so daughters resembling parents is the
  expected result, not a discovery.
- **Two more mechanisms were scouted on one seed and dropped:** light that crowded bodies shade, and faster wear at
  sharp bends. Neither showed anything clear.
- **Known measurement limits** (D19, D23): bodies are followed by bead slots, so a rare false division is possible;
  the neutral twin is a matched control, not a step-for-step replica.

## What would come next

A job for the B grain, so that composition can be selected *for* something. Selection in the swimming dish, where
lines actually meet. Fibers that block grains, for chambers. The slips worth knowing about are in the log: three
job launches that had to be stopped and restarted (D31, D34, D35), each before anything was read.
