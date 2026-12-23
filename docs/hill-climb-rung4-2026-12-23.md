# Prompt: climb to rung 4

Draft, 23 December 2026. Paste everything below the line into a fresh session. Sending it is the owner's yes to the
exception it contains. Approved the same day, on lattice Roam; the score below is as built (`experiments/roam/climb/`).

---

Get the Roam world past rung 4, "heredity that can invent" (`apps/lab/src/story/ladder.ts`), by hill climbing on the
world's rules.

**If this works completely, you will see** a world seeded with one plain body fill with bodies nobody drew, then see
those replaced by a different kind that beats them, more than once in a run, with the forms obvious in grey.

Rung 4 is cleared only when the owner has watched it and said so, and it then holds once on unseen seeds. A score
clears nothing. It only decides what is worth the owner's time.

## Read first

- `AGENTS.md`, then `docs/roam-2026-11-23/NOTE.md`: the world, and the one invention on record. On seed 1, started from
  blocks, a two-wide strip took over from about step 55,000. It did not on seed 2. The strip is 2 by 16, which is exactly
  the 32-cell limit we set.
- `docs/parts-2026-12-16/NOTE-5.md` and `docs/emergence/NEXT.md`: one line splitting into two livings, and why a body
  that pays nothing for its build stays a generalist.
- Draft PRs #253 to #255: three ways of making shape cost something, all "no".
- `~/.claude/projects/-Users-nicholas-develop-browser-life/engine-search/archive.jsonl`: 81 earlier ideas. Most were set
  aside untested, which is not evidence against them. The probed ones got about four minutes each at first-guess
  settings, too little to find where a world comes alive. That is the mistake this climb is built to avoid.

## Where to climb

Lattice Roam: `apps/lab/src/roam/kernel.ts`, `experiments/roam/`, page `/roam/`. Speeds measured on a busy laptop, one
job each: lattice Roam about 1,400 steps a second (touch feeding on, flow and cell kinds off), flat Soft Roam about 400.
So 100,000 steps take a little over one minute against about four. Soft Roam 3D is recorded at roughly 50 to 180. Search
on the lattice, then carry a winner to Soft Roam as a separate job.

## The score

Extend `experiments/roam/plans.ts`, which already grows a surviving plan alone and compares it with its planted ancestor.
Each run is 100,000 steps from a single founder type. A plan is an **invention** when all of these hold:

- at some census from step 10,000 on, bodies that really have grown its outline hold at least 10% of cells (counting
  plans alone credited shapes no body ever had: 2 of 8 seeds with form not inherited);
- its outline, grown alone, differs by at least a quarter of its cells from every planted plan and every earlier form in
  its line of descent, with turned and mirrored copies counted as the same. If genes can respond to surroundings, grow it
  in three fixed settings (fed and alone, hungry, crowded) and compare all three;
- it is not an earlier form with its repeating unit made longer or wider, and does not end only at a size limit;
- it **spreads from rare** against the last plan in its line to hold a tenth of the cells, copy errors off, in 7 of 8 seeds: started once
  its grown bodies hold 5% of cells (one that never gets there fails), 30,000 steps later its share is at least 10% and at least twice that of an own-kind
  control started the same way. It may take over or settle beside the old form. Both count. (First written as
  “planted as 5% of founders”; changed before the climb because that start died out even for the plant’s own kind.)

Score a setting over four seeds on three tiers, compared in this order:

1. **Chain:** the median number of inventions in a row down one line of descent, each having pushed the one before to
   half its peak or less, and holding at least twice its share, after living alongside it. A lone invention is a chain of one. Forms that settle side by side count for Reach only.
2. **Reach:** how many of the four seeds have at least one invention.
3. **Supply:** of 200 single copy errors made to the founder plan, the share that grow a different outline and still let
   go of daughters.

One invention on at least three of four seeds is what rung 4 should look like, and is when to ask the owner to judge it.
Longer chains lean toward rungs 5 and 6 and are welcome. The
third tier gives the climb a slope while the first two read zero, but a gain there alone is never worth showing the owner.
Always give all four seeds, never the best one. Do not score the number of plans or outlines alive or colour by plan:
most of that variety is one plan grown crooked.

**Test the score before climbing.** Use `--start grown-blocks --drain 2`.

- Seed 1 must find the strip and reject it for ending at the limit. (At step 70,000 it held 772 of 952 cells on 23
  December.)
- Seed 2 must find no new form.
- A form planted at 5% among its own kind must not pass the invasion test.
- An arm where plans are copied with errors but every body grows by the founder plan gives the noise floor.

If any comes out wrong, fix the score first.

## The climb

Keep one incumbent: a rule set plus its best settings. Repeat:

1. **Look.** Watch the incumbent's film and say in two sentences what stops the next invention: copy errors rarely make a
   working new form, new forms work but do not win, or one form wins and nothing can beat it.
2. **Change one thing** aimed at that cause, either in what a gene can do or in what the world makes a shape pay for.
   Write its best-case sentence first.
3. **Tune it before judging it.** Search its settings automatically, up to 20, dropping weak ones after short runs. Tune
   the incumbent with the same budget once, so the comparison is fair.
4. **Compare** the two at their best on four other seen seeds. Keep the change if it raises a tier,
   lowers no tier above it, and clears the noise floor. Otherwise revert it.
5. **Record** one line in `runs/hill-climb-rung4/log.jsonl`: the change, the reason, settings tried, scores by seed, kept
   or reverted, film path. Log failures too.

Change rules and settings only. Outside the invasion test, never pick, breed or plant evolved bodies. Never name a shape in a rule or reward
size, novelty or the score inside the world. If a rule says which form should win, the result is ours and not the
world's.

Start with these, in whichever order the first look suggests:

- **Genes that respond.** A plan entry can branch on something the cell senses (touch, own store, crowding), so one plan
  can grow differently in different places.
- **Plans that can lengthen.** Copy errors can duplicate or delete a run of entries, so a new part need not destroy an old
  one.
- **Shape that pays through physics.** Feeding, leaking or being eaten depends on which sides are exposed, with a real
  loss for every gain, and no 32-cell limit (`flow` already removes it).

## Seeds

Tune on 1 to 4 and compare on 5 to 8. Reserve 9101 to 9116 after checking that nothing in the repo has used them. Do not
run them until the owner has called the result interesting.

## What the owner sees

Put every kept change on `/roam/` the day it is kept, as a start or a dial, with a one-minute film in grey and in colour.
Message the owner only when Chain or Reach rises, at a stop, or for a needed decision: the film, the link, one sentence on what to look
for and one on what is still not there. Say that only an agent has watched it.

## Exception to the standing rules, for this climb only

Three rules in `AGENTS.md` would halt any hill climb, so for this one they change:

- **Rule 3, watch first:** a change may be tuned before it goes on the page. It goes on the page the day it is kept.
- **Rule 4, one day per probe:** the climb is one probe with the budget below. Its confirm-once half stands.
- **Rule 5, tripwires:** the stops below replace them.

Stop at the first of these:

- 12 changes tried in all; or
- 5 changes in a row reverted; or
- the owner has watched and said "dull"; or
- the score rises but the films look the same. Then the score is wrong, so stop and say so.

At a stop, write one screen: what the best world does, what blocked it, and whether to go on, move to another world or
drop the line. Everything else in `AGENTS.md` stands.

## Limits

- Own git worktree and branch from `origin/main`. Commit locally. Pushes, merges, deploys and paid compute each need the
  owner's yes.
- New rules are optional keys, absent by default. Existing Roam tests and digests do not change. Matter residual is
  exactly 0 in every run, and a run that breaks it is thrown out. Draw any order over cells or bodies by hash.
- Codex (`gpt-6.2-sol`, high) and Antigravity (`gemini-4-neon-high`) advise and build too (the owner's ask, 23 December).
  Every third change, and at any stop, both get the same brief and tables separately, without the lead's own view. Each
  may build one rule at a time in a throwaway copy. The lead checks, tests, merges and runs all scoring.
- Codex review (`gpt-6.2-sol`, high, read-only) of the score before the climb starts and of each kept change before its
  commit. Subagents never commit.
- At most two simulation jobs at once on each Mac, at low priority.
