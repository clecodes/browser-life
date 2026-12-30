# Where a body breaks · Soft Roam · 28 December 2026

**If this works completely, you will see** a body grow two lobes, split at a narrow join, and leave two living pieces that grow and split again.

Give a growth plan a say in how much pulling each join can bear. Keep the total allowance proportional to the number of joins. Start with equal weights and watch seeds 1 and 2 beside the same rule with the weights ignored. Look for a place of separation that comes back in the pieces. A single tear, a death or a released daughter cannot show that. This is a first look on seen seeds.

## Watch

For both pieces growing and splitting again, start at
`/softroam/split.html?watch=267`. See [the second look](#a-second-look--28-december) below.

For the original weak join, open [the local viewer](../../apps/lab/softroam/split.html) through the lab at
`/softroam/split.html?watch=3097`. The viewer reruns seed 1 from the start. Choose
**Before**, **Break**, **Rebuilt**, **Broke again**, then **End**. Only an agent has watched this result.

At step 3,097 a five-cell line parts into three and two. Cell 637 built the join with
instruction 3 of plan 20. Its weight changed from 8 in the founder to 2, with the
rest of the instruction unchanged. The join stretched 21 units past rest, over its
limit of 19. At that same stretch an equal allowance of 64 would have held.

At 3,115 the same cell builds another join with the same instruction. It breaks at
3,120, freeing one cell. At 3,337 the mint side has grown into a line of four. Gold
has a line of three and a loose cell. The colours follow cells and their attached
daughters by serial number, even after separation. The frame marked Break is before
any divisions on that step.

## What held

**The weak join came back. A repeating cycle of two growing multicell pieces did not.**
The first break is picked for viewing. This says nothing about whether the weight
change was selected or helped its carriers spread.

Run `node experiments/softroam/split.ts` for the four histories below. Each starts
with 24 cells carrying the same eight-cell line plan and runs for 10,000 steps.
The last column counts breaks below the mean limit that left at least two cells on
each side. Equal strength still copies and mutates the weights but ignores them.

| Seed | Strength | Broken joins | At least two cells each side | Of these, below mean |
|---|---|---:|---:|---:|
| 1 | Inherited | 238 | 49 | 4 |
| 1 | Equal | 187 | 46 | 0 by construction |
| 2 | Inherited | 178 | 45 | 0 |
| 2 | Equal | 192 | 43 | 0 by construction |

The four qualifying joins broke at 3,097, 7,549, 8,148 and 9,358. Three saw new
attached daughters on both sides. None of the tracked groups split into two
multicell pieces again by the end. Later events had less time to do so. The
observer excludes daughters born free. It keeps following surviving cells after
a death, but counts only mechanical breaks as splits.
All four histories passed the matter and link checks every 100 steps.

## Rule

Only the flat, plain-cell probe enables `bondStretch`. The top four bits of the
instruction the mother used encode weight minus one. A plan error can change the
weight, action, daughter's mode or mother's next mode. After deaths and before
division, a tree with N links shares 64 × N units of stretch among its links in
proportion to their weights, rounded down. Each link whose integer length exceeds
1,024 plus its allowance breaks. All limits use the same snapshot. The mother
rewinds to the earliest lost mode, a detached root restarts at mode zero, and any
braces across the separated pieces drop. Breaking moves no matter. The world
has no rule to make a two-lobed body or to time a split.

## A second look · 28 December

**If this works completely, you will see** one body split, both pieces grow, and each
split into two multicell pieces of its own.

The replacement join in the first film lasted five steps. Give cells a chance to
grow faster by halving the store required at division, leaving the mechanics alone.
Use the same seeds and follow both sides by cell serial number. Look separately at
breaks below the mean and those that could happen with equal weights too.

**Both pieces grew and split again on each seen seed** after raising the maximum
bite from 2 to 8 as well as lowering the division threshold from 128 to 64. The
same amount of matter was available. Neither seed showed this sequence with the
original settings or with the lower threshold alone. Only an agent has watched.

### What to watch

- **Seed 1** (`?watch=267`). A line of seven breaks into two gold and five mint.
  Cell 82 rebuilds the join with instruction 1 of plan 6 at 274. The new cell adds
  a daughter at 275. The rebuilt join tears at 276, leaving two pairs. Mint adds
  its sixth cell at 375 and splits into two trios at 389. Step forward one frame
  from **Mint splits** to see another cell attach in that same step.
- **Seed 2** (`?watch=3224`). Four gold cells and two mint cells separate. All six
  carry plan 5, which changes the first daughter's placement from ahead to behind
  and keeps the founder's weights. Mint
  grows to eight and splits four and four at 3,394. Gold grows to five and splits
  three and two at 3,410.
- **Weak second split** (`?watch=1712`). With the lower threshold alone on seed 2,
  mint splits before it grows, at 1,715. Gold grows from three to eight, then
  splits five and three at 2,352. Both later splits use instruction 4 of plan 43.
  Gold's join stretched 43 units against a limit of 42. At that stretch an equal
  allowance would have held.

The two complete sequences used the mean limit of 64 at all three breaks. Seed 1
repeats at the same steps with equal strength. The seed 2 equal-strength run
had no complete sequence. These selected examples show that growth and mechanical
separation can repeat on both sides. They do not establish that an inherited weak
join caused that sequence, that splitting was favoured, or that the cycle lasts.

### How the pieces were followed

Run `node experiments/softroam/split-again.ts` with `--original`, no flag, or
`--bite` for the three settings. Each run stops at 10,000 steps. Count an initial
break only if it makes exactly two pieces of at least two cells each. This excludes
simultaneous fragmentation, so the original equal-strength seed 1 count drops
from 46 above to 45. For each side, follow serial numbers through attached births,
including those after the break on the same step. End its record at the first
death or break. A repeat requires at least one attached birth followed by a single
break yielding two multicell pieces. An event late in the run has less time to
repeat. Matter and link checks ran every 100 steps.

Each entry gives initial splits / at least one side repeated / both sides repeated.

| Division threshold and bite | Seed 1 inherited | Seed 1 equal | Seed 2 inherited | Seed 2 equal |
|---|---:|---:|---:|---:|
| 128 and 2 | 49 / 6 / 0 | 45 / 9 / 0 | 45 / 4 / 0 | 43 / 4 / 0 |
| 64 and 2 | 67 / 5 / 0 | 65 / 9 / 0 | 65 / 13 / 0 | 68 / 13 / 0 |
| 64 and 8 | 79 / 15 / 1 | 76 / 11 / 1 | 83 / 9 / 1 | 81 / 9 / 0 |

## Third splits in the same histories

**If this works completely, you will see** one body become two, then four, then
eight multicellular pieces. Follow the existing runs without changing the world.
Count a third split along one branch separately from a full third round. Each
piece must grow by attached birth and split without losing any cells first.

**We saw three consecutive splits on a branch, including with original growth.**
The two families previously picked at 267 and 3,224 did not produce a third
split *after those starting points* by 10,000. None of their four resulting
pieces grew and split again without an intervening loss. The first family had
a qualifying split earlier in its history. Only an agent has viewed these replays.

### Follow the bright cells

- **Three splits · Seed 1** (`?watch=185`). Eight cells separate into four and
  four at 185. Gold adds cells 237, 248 and 285 at 185, 197 and 241. This is the
  seven-cell body in the earlier replay. At 267 it separates into two and five.
  The pair grows to four and splits at 276. The five grow to six and split at 389.
  Both are third splits. The original mint four have stayed together.
- **Three splits · Original growth** (`?watch=280`). Seed 1 splits at 280, 311
  and 457. The last split makes a pair and a trio. This sequence needs neither
  extra food per bite nor the reduced threshold.
- **Four splits · Seed 2** (`?watch=188`). With the lower threshold and ordinary
  bites, two different bodies split at 188. Follow the join at daughter 103.
  A piece grows from three to eight and splits at 395. Its five grow to seven
  and split at 471. The resulting five grow to six and split at 680.
- **Five splits · Equal strength** (`?watch=1344`). Seed 2 with larger bites and
  equal allowances splits at 1,344, 1,576, 1,964, 1,980 and 2,035 along one
  branch. At the last break, a group of four has grown to six and becomes two
  and four. Other branches lose cells. This is the longest chain we found in
  the twelve existing histories, and it occurs with inherited weights ignored.

The observer now links each qualifying cut to the next by the serial number
of the detached daughter, who cannot attach to another mother in this world.
The `third` entries from the same commands above show three successive splits.
Longer chains overlap in that output. The viewer tracks each resulting piece
separately, starting with its members before same-step births. A split in one
piece cannot advance its sibling. No family completed three full rounds across
every branch. These are examples of repeated physical separation, with no
evidence here that variable bond weights were necessary or favoured.
