# What a Roam body can turn into

24 December 2026. The wall is [wall.html](wall.html). No evolution runs here: every plan is grown alone, fed everywhere,
never moving. It uses the lattice Roam growth rules as they stand at the end of the rung 4 climb.

**Asked:** did the climb stall because the growth plans cannot make many shapes?

**Answer:** no sign of it. There are many shapes close by, and evolution took up few of them.

## What was grown

A copy error changes one field of one of a plan's 16 entries: 608 possible errors. A test checks that list against what
the world's own copying makes. Every plan one and two errors from the founder brick was grown, 129 and 5,912 different
working plans. The same was done from the ladder, the strip that once took over on seed 1.

| From the founder | One error | Two errors |
|---|---|---|
| Different results | 37 | 607 |
| Of these, can breed | 28 | 492 |
| Can breed and stop growing by themselves | 23 | 221 |
| Kinds among those (over three quarters of cells shared) | 14 | 76 |
| Chance of the founder's outline again | 71% | 51% |
| Chance of a body that cannot breed | 11% | 19% |
| Chance of a new outline that can breed | 18% | 30% |

"Different results" counts an outline twice if one plan for it breeds and another does not.

- **Evolution uses the near, small part of the map.** The climb's best world (`c3t02`, seeds 1 to 8, 300,000 steps) had 9
  distinct outlines marked as inventions. 3 are exactly one error from the founder and 7 are within two. All 9 have 14
  cells or fewer. Rings, crosses and hollow squares are within two errors and are not among the 9.
- **The ladder is a narrower place to be.** Of its 24 one-error outlines that breed, only 7 stop by themselves, against 23
  of 28 for the founder.
- **Wandering does not lead anywhere richer.** In 60 random lines where every step had only to stay able to breed, the
  middle body size fell from 8 cells to 3 by 40 errors.

## What this suggests

The limit is more likely what a shape is good for than which shapes can be made. That agrees with the climb's own report
("shape does too little"). It is not proof: nothing here was tested in a living world.

**Tested the same day.** Six bodies drawn by lot were let into the living world ([RELEASE.md](RELEASE.md)). The two that did
well are close kin of forms evolution had already found. The four unlike any of those failed.

## Not shown

- That any grey body on the wall would do well or badly in a world. Forms counted as used are only those that held a tenth
  of the cells and passed the climb's spreading test.
- That a body grows this way in a crowd. Blocked and hungry bodies come out differently.
- One fixed outline per plan, for large bodies. Of the 492 two-error outlines that breed, 291 stayed the same under two
  other orders of cell division. Of the 221 that stop by themselves, 207 did.
- That all 9 inventions are "near" in a looser sense. All 9 share a kind with a one-error outline, but so do 89 of 118
  other two-error outlines of 14 cells or fewer, so that match says little.
- Fresh seeds. The 9 inventions come from seeds the climb had already seen.

## Run it again

About a minute each, and they can run side by side:

    deno run -A --no-lock experiments/roam/outlines/map.ts --root founder --out runs/roam-outlines --evolved <hill-climb-rung4>/v5-long.out.json
    deno run -A --no-lock experiments/roam/outlines/map.ts --root ladder --out runs/roam-outlines
    deno run -A --no-lock experiments/roam/outlines/wall.ts --in runs/roam-outlines --out docs/roam-outlines-2026-12-24/wall.html
