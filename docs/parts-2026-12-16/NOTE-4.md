# Parts: thinned in its own world, each build comes back. And the motor build lives on the dead

16 December 2026. Exploratory, on seen worlds: seeds 21, 22 and 25 and the pairs of programs they ended with in
[NOTE-3.md](NOTE-3.md). Scored against bars written beforehand ([BARS-4.md](BARS-4.md)). Four of five bars passed;
the one that failed was forecast to fail. No fresh seeds here.

## The question

NOTE-3 found one wall line split into a sessile build and a motor build in 3 of 8 worlds, lasting, but the motor
build did not return when started as 6 founders among 54 walls. Is the pair two ways of living that each hold
their own place, or an arrangement that only survives undisturbed?

## What was run

No rule changed. Code: commit 66a0de95 plus tools (`tools/parts/duel.ts` with `place=` and a neutral mode,
`tools/parts/cull.ts`, `tools/parts/score-cull.ts`, `tools/parts/food-source.ts`). Raw output in the main checkout
under `runs/parts-2026-12-16/rare-repeat/`.

- **Part A, scattered starts.** Six of the motor program among 54 of the wall program on an empty world, at 8
  placements of the same founders. Control: six walls marked among 54 walls of the same program.
- **Part B, thinned in place.** Each world replayed to step 90,000, then, from copies of that world, all but 6
  bodies of one build removed with their matter sent to the reservoir, so the dead leave no food. Three draws of
  which 6 stay, each build, 20,000 steps on. Control: nothing removed, 6 bodies of the build marked.

## Result

| # | Question | Forecast | Result | Numbers |
|---|---|---|---|---|
| A1 | Is a rare motor start worse off than a rare start of the walls' own kind? | fail | **fail** | Alive at step 20,000, of 8 placements: motor program 3, 2, 2; marked walls 0, 2, 1 |
| B1 | Does the motor build come back when thinned in place? | pass | **pass** | 3 of 3 worlds. From 6 back to 62, 56, 40 (58 before); 35, 39, 58 (29 before); 38, 26, 0 (29 before) |
| B2 | Does the sessile build come back? | pass | **pass** | 3 of 3 worlds. 64, 78, 62 (67 before); 50, 38, 46 (53 before); 60, 65, 62 (59 before) |
| B3 | Does the other build stay out of the room that opens? | pass | **pass** | Within one and a half times its number in 6, 6 and 5 of 6 cuts |
| B4 | Is coming back more than chance? | uncertain | **pass** | The cut build ended above the marked group in 2 or 3 of 3 draws, for both builds, in 3 of 3 worlds |

**The controls are one history per world, not three.** Marking changes nothing, so the three draws look at the
same run. In it, each build 20,000 steps on descends from very few of the bodies alive at the cut: the marked six
ended with no descendants in 14 of 18 draws and with the whole build in the other 4 (in seed 21 the marked motor
group and the motor build are both 56). So B4 passed mostly against zeros.

One cut failed: in seed 25, third draw, the six motor bodies left had no descendants 5,000 steps later.

The cuts were refilled fast: all 17 that came back were already at half their old number or more 5,000 steps
later, the first readout.

## Checked after the run (not bars)

**Where ground food comes from** (`tools/parts/food-source.ts`, steps 30,000 to 90,000; it tags food from outside
the kernel and the run's digest is unchanged):

| Seed | Ground food that arrived | What the motor build ate from the ground |
|---|---|---|
| 21 | patches 5%, dead motor bodies 40%, dead sessile bodies 55% | patches 3%, dead motor 46%, dead sessile 51% |
| 22 | patches 4%, dead motor 42%, dead sessile 54% | patches 2%, dead motor 47%, dead sessile 50% |
| 25 | patches 4%, dead motor 48%, dead sessile 48% | patches 2%, dead motor 55%, dead sessile 42% |
| 24 (one build) | patches 7%, dead motor 92% | patches 7%, dead motor 92% |

"Dead" includes cells a starving body sheds. So at this drift share **ground food is almost all dead bodies**. The
motor build is a scavenger: about half of what it eats from the ground is dead walls and about half its own dead.
The motor build ate four to five times as much ground food as the sessile build did.

## How to read it

1. **The NOTE-3 "from rare" failure was mostly a founding bottleneck.** Six founders scattered on an empty world
   usually leave no descendants whatever they are: marked walls among identical walls died out in 21 of 24
   starts. The motor program did no worse (17 of 24). That bar could not have told us what we asked.
2. **In its own world each build refills its own place.** Cut to 6, with no food left by the dead, the motor build
   came back in 8 of 9 cuts and the sessile build in 9 of 9, and the build that was not cut did not spread into
   the gap. That is what two ways of living that each refill their own place look like, and it is the first time
   this probe has shown it with bars written first. It is on seen worlds. **One caution:** these worlds are short
   of matter. The reservoir holds about 80 units of 24,576 and food can only enter from it, so a cut hands 3,400
   to 7,000 units back and the world re-issues them as food, mostly drift. The cut build regrew on a pulse of
   food, not at the old supply. That the other build did not take the pulse (B3) is the informative part.
3. **Inside a build, very few bodies leave descendants.** In each world's one undisturbed history, six marked
   bodies ended with no descendants or with the whole build. So "came back" is a statement about the build's
   number, not about any line within it, and six build-worlds is all the control amounts to.
4. **The two ways of living are a feeder and a scavenger, not two foods from outside.** The sessile build takes
   what enters the world, drift. The motor build mostly eats what has died, half of it walls. That is a food
   chain of two links, and it explains several earlier results: the motor build needs something dying nearby,
   and the hand-drawn mover lasted longer among walls.
5. **The scavenger does not need the walls.** In seed 24, and in the motor-only duels of BARS-3, a motor build
   lives alone: in seed 24 about half on drift it sips while sitting, and half on ground food that is 92% its own
   dead. So the generalist and the scavenger are the same
   kind of body in different company, as NOTE-3's seed 25 check suggested.
6. **Against the map's goal:** two ways of living from one founder, each holding its place when thinned, in the 3
   worlds where they arose (3 of 8). Still owed: the same on worlds nothing has seen, and whether heredity has any
   reach beyond these two builds. No third way of living has appeared, and grip-living never has.

## Limits

- Two of the three trial results listed in BARS-4 under "looked at first" (seed 5, thinned in place, and the
  marked groups there) came from a run that still had copy errors on: the tool only turned them off when the
  replay ran past step 30,000, and that trial stopped at it. The tool is fixed. The scored run replayed to step
  90,000 and had them off.
- One Part A cell (seed 21, placement 1, control) had been seen before the bars were written.
- "Dead bodies" includes daughters that never grew. The motor build may be eating mostly the walls' failed
  young; the tally does not separate them.
- Both builds draw on one closed pool of matter that is nearly all in use, so neither build has a number of its
  own in any strict sense.
- File hashes recorded before the run (`rare-repeat/frozen.sha256`) no longer match for `measure.ts` (a review fix
  made afterwards, used by neither tool in this run) and `cull.ts` (the copy-error fix above).
- Seen worlds and seen programs. The cut test was new to them, but the worlds were chosen because they split.
- Three worlds, three draws each. One of 18 cuts failed.
- The cut leaves 6 bodies wherever they happen to be, grown or not. Smaller remnants were not tried.
- Bodies are counted by program, grown or not, so a number can be mostly seeds.
- The source tally shares each bite among a tile's sources in proportion; it is a bookkeeping rule, not a
  measurement of which crumb was eaten.
- Part A's starts lost one or two founders to taken tiles, as before.
- The known limits of the two rules in [BARS-3.md](BARS-3.md) stand.

## What would be worth trying next

- **The cut test on fresh seeds**, bars as here, in whichever new worlds split. This is the confirmation owed.
- **Take the dead away.** Send dead bodies to the reservoir for the whole run. If the motor build then never
  arises, the split is a food chain made by the walls; if a mover on patches arises, it is something else.
- **Give ground food from outside a real share** (drift share 224 or 200 with rules that still protect the wall),
  to see whether a third way of living, on patches, can sit beside these two.
- **A sharper trade between moving and sipping**, as before; it needs its own tuning and fresh seeds.

## Reproduce

```bash
export PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH NODE_NO_WARNINGS=1
node tools/parts/cull.ts seed=21 json=cull.jsonl                 # about 15 minutes
node tools/parts/duel.ts seed=21 "a=<)MPPP)P" "b=<P.)PP)PP" na=6 nb=54 place=1 steps=20000 every=5000 drift=240 nosweep still=12 json=scattered.jsonl
node tools/parts/duel.ts seed=21 "a=<P.)PP)PP" "b=<P.)PP)PP" na=6 nb=54 place=1 steps=20000 every=5000 drift=240 nosweep still=12 json=neutral.jsonl
node tools/parts/score-cull.ts .
node tools/parts/food-source.ts seed=21
```
