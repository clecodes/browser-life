> **Dated record, kept under this name since 2026-12-27.** This is the brief of the first cells inside cells on `main` (PR #261), which was `PROMPT.md` here until then. Commit `bd1719e4` reproduces it. On 2026-12-27 its kernel code was replaced by the version of PR #262, by the owner's decision, so nothing below reproduces from `main` after that date: the keys share names (`jobs`, `room`) but not rules or numbers, and `eukaryote-score.ts`, `eukaryote-strip.ts` and `softroam-cells.test.ts` as named below are the ones at `bd1719e4`. [NOTE.md](NOTE.md) and [PROMPT.md](PROMPT.md) are now PR #262's.

# Hill-climb goal: from prokaryotes to eukaryotes

Start it in Claude Code at the root of this repository, in auto mode if it should run unattended:

```text
/goal Follow docs/eukaryote-2026-12-25/PROMPT.md (read it and AGENTS.md first) to hill-climb the physics of Soft Roam 2D until identical free one-cell bodies evolve into compound cells holding two kinds of inherited inner cell with different jobs. Keep looping until the SUMMIT is reached: it is the only ending. It is met when command output in this conversation, not assertion, shows:

SUMMIT. `eukaryote-score.ts`, in full runs of at least 120,000 steps, prints level 5 or higher as the lower level of seeds 1 and 2, and again of seeds 3 and 4, with each level's control arm printed as failing.

These are checkpoints, not endings. At each, print one screen (where we are against the destination, what was tried, what stops it), log it, then go on with a different approach from the brief's list:
- NO HILL: the summit test fails after 3 different mechanisms.
- STALLED: 3 mechanisms rejected in a row on full runs since the last kept change.
- LONG: every 40 turns, every 24 hours, or an AGENTS.md tripwire, named.

The summit also needs, printed in the final turn:
1. the last STATUS block and `wc -l` of runs/softroam/eukaryote/log.jsonl;
2. if a score was ever run, `sha256sum` of experiments/softroam/eukaryote-score.ts equal to the baseline hash in the log;
3. `pnpm typecheck` exiting 0 and `pnpm vitest run apps/lab/test/softroam` with 0 failures, and `git diff` showing no edit to an existing pinned digest;
4. the contents of docs/eukaryote-2026-12-25/NOTE.md, saying what evolved and what we wrote, and the path of a picture of the best world.

Constraints throughout: no rule rewards, protects or names a cell for holding or being a guest; scored worlds start only from identical founders with digest 15, leak 0, share 0; only seeds 1 to 4 are run; matter residual is 0 in every printed run; no push, merge, deploy or paid compute. Never weaken a test, a control, a threshold or the score to reach the summit: an unreached summit reported plainly is right, a faked one is not. Only the owner stops the loop early.
```

`/goal` takes at most 4,000 characters, and the model that checks it sees only the conversation: it cannot open files or
run anything. So the command above holds the finish line, and the brief below holds the work. This file must be in the
checkout the session uses. `/goal` alone shows progress; `/goal clear` stops it.

The owner starting it is the owner's yes for this side line off the ladder. It is not permission to push, merge, deploy or
pay for compute.

---

# The brief

You are hill-climbing the rules of a small artificial world until simple cells turn into compound cells by themselves.

**If this works completely, you will see** a dish of plain one-cell bodies, all alike. Some start swallowing others. At first
the swallowed are digested. Later some stay alive inside, divide there, and pass into both daughters when their host
divides. By the end there are large cells carrying two differently coloured kinds of inner cell, one catching light and one
recovering waste, while the outer cell moves and feeds. Click any inner cell and its family tree runs back to a
free-swimming ancestor.

You climb the **physics**: costs, rates, and which exchanges are possible. Evolution inside the world does the rest. You
never reward, place or name an organelle. If you find yourself writing a rule that says what a compound cell gets, you have
written the answer in; take it out.

## Read first

1. `AGENTS.md`. All of it applies, above all watch first, seen seeds only, one day, and the tripwires.
2. The header of `apps/lab/src/softroam/kernel.ts` (the rules) and `apps/lab/src/softroam/view.ts` (starts and options).
3. `docs/ecology/rounds/22/RESULTS.md`. The nearest earlier try, `/endo/`: bodies could carry smaller ones and trade with
   them. Carrying was not selected. Its best guess at why: hosts could reach the light themselves, so they needed nobody.
4. `docs/vesicle-thread-2026-11-19/stage-2.md`. Cells given two jobs ended as one generalist in 8 of 8 worlds.
5. `docs/oligomer-organelles-2026-11-21/RUNG0-RESULTS.md`. Organelles as separating fluids failed; do not go back to it.

Points 3 and 4 above are the hill's two known dead ends: **a host that can do everything has no use for a guest, and a cell that
can do two jobs at no loss never gives one up.**

Optional: the notes and report in pull request #259, "how evolution emerges, applied to the ladder". Room, run length,
guests that can leave, and loss of jobs below lean on it. Its papers were read only as abstracts and search summaries, so
treat them as hints and not as evidence.

## The world

Build on Soft Roam 2D (`apps/lab/src/softroam/`). Every new rule is an optional config key, absent by default, so every
existing pin stays as it is. Integer arithmetic, hashed draws and residual exactly 0, as in the rest of the kernel.

**Start setting.** The `grown-specks` start is already a prokaryote world: every body is one cell. At its
defaults it is far too slow to evolve (about 1.6 population turnovers in 12,000 steps). Use
`overrides: { life: 500, birthStore: 60, minStore: 15, bite: 8 }`. On seeds 1 and 2, before any new rule, it lived for
120,000 steps with 685 to 1,034 cells after step 3,000, about 239 turnovers and residual 0, in just under five minutes a run
on one cloud CPU core. Plan copy errors now and then make a body of two cells; set `planMut: 0` to rule that out, and check
that it does. `life: 500`
without the lower stores nearly empties or kills the dish.

**Jobs.** Each cell inherits a split of 16 points over four jobs. Founders are identical: 4 points each.

| Job | What it does | What limits it |
|---|---|---|
| Feed | takes ground food | food on the tile |
| Light | draws from the reservoir in light (`day`, `softRoamLight`) | light on the tile, shared |
| Recover | takes back part of the upkeep being paid inside the same outer cell, before it reaches the reservoir | upkeep paid there |
| Swim | thrust | what it can pay |

Recover is the stand-in for respiration: alone, a cell can recover only its own waste; inside another, it has the whole
cell's.

**Interference.** Jobs sharing one compartment get in each other's way. With `b` points in a job, its yield is
`b * (16 * (Q - I) + I * b) / (16 * Q)`. At `I = 0` a point is worth the same anywhere. At `I = Q` half the points give a
quarter of the yield. An inner cell is its own compartment. This is the main dial, and the answer to dead end two.

**Swallowing.** Four more inherited numbers, 0 to 15, each mutating by one step:

- `gulp`: the chance of swallowing a touched cell whose store is at most half its own. It costs upkeep.
- `digest`: matter per step the outer cell takes from each cell inside it.
- `leak`: matter per step an inner cell lets out to its host.
- `share`: matter per step a host lets in to each cell inside it.

Founders start as poor predators: `gulp` 1, `digest` 15, `leak` 0, `share` 0. So a guest dies unless digestion evolves
down, and nothing is traded unless trading evolves.

**Inside.** A swallowed cell is an ordinary cell with one more field: the `cid` of the cell it is in. It keeps its genes,
store, wear and mutations. It rides with its host, touches nothing outside, gets no ground food, sees its host's light, and
divides by the ordinary rule, its daughter staying inside. No nesting. A host has limited room and pays to carry each
guest. When a host divides, each guest goes to one side by its own hashed draw. When a host dies, its guests are set free
where it stood.

**Room is a main dial, next to `I`.** Start it at 2 guests and try 1, 2, 4 and 8 early. A host and its guests are a group,
and a group is selected as one only when it starts from few members that share one fate. With many guests aboard, the one
that divides fastest and leaks least wins inside the host, whatever that does to the host. Expect small room to work
better, and say so if it does not. Two kinds of organelle need room for at least 2.

## Every turn

A separate model decides after each turn whether the goal is met, from what is printed in the conversation alone.

- First turn: print `date` as the start time. On resuming or after a summary, read the log before anything else.
- End every turn with a STATUS block, printed by a command and not typed by hand:

  ```text
  STATUS turn=<n> started=<time> now=<time> phase=<setup|summit|slope|climb|handback> steps=<n> turnovers=<n>
  best: level=<lower of seeds> s1=<score> s2=<score> s3=<score|-> s4=<score|-> controls=<arm:failed|held, ...>
  scorer sha256=<hash> baseline=<hash> same=<yes|no>
  kept=<n> rejected in a row: dials=<n> mechanisms=<n>   summit test=<passed|failed, mechanisms tried n>
  stuck on: <one sentence>
  next: <one change>
  ```

- One pass of the loop per turn is a good size. Run scores in the foreground, split over the cores: while a background job
  is running the goal is not checked. A command stops at 10 minutes, so if a full run comes near that, run it in the
  background and read its output when it ends.
- Never describe a run you did not print.

## Before climbing: is there a hill?

Do these in order. They cost an hour and can save the day.

1. **Page and pictures, first.** Add the start to `/softroam/`: inner cells drawn inside their host, coloured by job split,
   with a click that shows the line of descent. Teach `experiments/softroam/look.ts` the same start.
2. **Tests.** Residual 0 at every step with swallowing, release and host division; same seed, same digest; all old Soft
   Roam pins unmoved; a hand-placed guest divides, is shared out at division, and is freed at death.
3. **The summit test.** Place by hand a dish of half founders and half finished compound cells (a feed-and-swim host, a
   light guest, a recover guest, `digest` 0, some `leak` and `share`), mutation off. If the compound cells cannot hold
   their numbers for 10,000 steps, evolution cannot reach them either. Climb on this first: change the physics until they
   can, and also until founders alone still live. Never score a dish that had compound cells placed in it.
4. **The slope test.** Do the same for each halfway cell: a guest that is digested slowly, one that leaks and gets nothing
   back, one guest instead of two. The first halfway cell that loses to its predecessor marks the gap to work on.

## The score

Write `experiments/softroam/eukaryote-score.ts`, commit it, and record its SHA-256 in the log. After the baseline run it
does not change. If it proves wrong, stop, say so, start a new baseline, and do not compare across the two.

Start from identical founders on seeds 1 and 2. Two lengths, never compared with each other:

- **Screen:** 30,000 steps, read over the last 10,000. About 60 population turnovers. Digestion alone has to fall from 15
  one step at a time, so a screen that shows nothing says almost nothing. Use it to drop a dial setting that kills the
  dish or to see that a rule works.
- **Full:** 120,000 steps, read over the last 40,000. About 240 turnovers and five minutes a run at the start setting,
  before guests slow it down. Only a full run gives a score, keeps a change or rejects a mechanism.

Print the turnovers with every score. If a full run has fewer than 200, lengthen it before the baseline, not after.

A level counts only when the world has it **and the arm that should lack it does lack it**, on the same seed.

| Level | It holds when | The arm that must fail |
|---|---|---|
| 0 Prokaryotes | at least 200 cells, residual 0 | none |
| 1 Guests survive | at least 5% of outer cells hold a guest that has been inside for 1,000 steps or was born there | `digest` held at 15 |
| 2 Guests are inherited | at least 5% of outer cells hold a guest line passed down unbroken through 5 host divisions | at each division, guests are swapped for free cells drawn at random |
| 3 Work is divided | in those cells, guest and host splits differ by at least 6 points moved, and both differ from the founders | `I = 0` and no running cost for a job point |
| 4 They need each other | freed guests and emptied hosts, copied into a side dish, leave under half the descendants that intact cells do | the same test on level 1 cells from before the split |
| 5 Two kinds of organelle | at least 5% of outer cells hold two guest lines whose main jobs differ, both inherited as in level 2 | only one guest allowed |
| 6 Both ways of life last | compound cells and free one-cell bodies each hold 10% of matter to step 240,000 | nothing crosses between host and guest |

`score = the lower level of the two seeds + progress`, where progress (0 to 0.99) is how far the lower seed is toward the
next level's threshold. Run only the arms for the level reached and the one above. Use the machine's cores: two seeds with
two arms each fit four cores, but measure the time, since guests cost some.

Taking the lower seed is deliberate. One lucky dish is not a hill.

**Print these with every score.** They explain a result and never change it:

- **Born inside or swallowed lately:** the share of guests born in their host's line, the share swallowed in the last 1,000
  steps, and how many cells left a host and lived on. If a line can also live alone, selection out there can undo what
  helps inside. Guests that are mostly newcomers are a full stomach, not an organelle.
- **Jobs lost:** for guests, hosts and free cells, how many have dropped each job to 0 or 1 point, and when.
- **Who wins inside:** in hosts with more than one guest line, whether the line that gains leaks less than the one it
  replaces.

## The loop

Repeat:

1. **Look** at the current best: film, strip, and the numbers for the level it is stuck on. Write one sentence on what
   stops it, naming what you saw.
2. **Propose one change** aimed at that sentence. Write down what you expect before running.
3. **Run** it: a screen if you like, then the full score. A dial dropped on a screen alone is logged as dropped, not as
   rejected.
4. **Keep it** if the level rises, or if progress rises by at least 0.10 and seeds 3 and 4 also rise. Otherwise put the
   code and settings back.
5. **Log** one line in `runs/softroam/eukaryote/log.jsonl`: number, stuck-on sentence, change, expectation, score on each
   seed and arm, kept or not, picture path. Rejected changes are logged too.

You may change: rates, costs, room, `I`, light and food supply, mutation rates, and how an exchange works.
Prefer a dial.

There are two roads to divided work, so try both before calling levels 3 and 4 stuck. One is interference: two jobs in one
compartment spoil each other. The other is loss: give each job point a running cost and let a cell leave points unspent (16
becomes the most it can hold), so a cell whose partner already supplies something through `leak` or `share` gains by
dropping that job. The cost is the same for every cell, free, host or guest.

After **three rejected changes in a row**, stop turning dials: run the slope test again at the current best
and change a mechanism. After **three rejected mechanisms** in a row, print the checkpoint and change approach: go back to the
last world that climbed and try a road not yet in the log (another way matter or light is supplied, another cost, another way
guests are shared out or exchange), or start again from the summit and slope tests with a different economy.

You may not:

- pay, protect or favour a cell because it holds or is a guest, or read guest status anywhere but in the rules above;
- give founders different genes, or start `digest` low or `leak` and `share` above 0;
- tie guest division to host division by rule. If guests overrun their hosts, that is a finding, and evolution's to fix;
- change the score, its thresholds, its seeds or its window;
- run seeds above 4. They are kept for a confirmation the owner may ask for;
- quote a number from the summit or slope tests as if it had evolved.

When a score jumps, distrust it first. Trace three compound cells back to the founders by hand, watch the film, and check
the failing arm really ran with its rule off.

## Stop when

Only at the **summit**: level 5 or higher on seeds 1 to 4, controls failing. The owner set this on 2026-12-25 in place of the
earlier four endings. **No hill**, **stalled** and **long** (every 40 turns, every day, or a tripwire in `AGENTS.md`) are
checkpoints: print the one-screen report the tripwires ask for, log it, and carry on with a different approach. The owner can
stop the loop at any time, and no push, merge, deploy or paid compute follows from it. If a scorer fault is found, say so and
start a new baseline; never adjust it because it is hard to pass.

## Hand back

One screen in `docs/eukaryote-2026-12-25/NOTE.md`:

- the highest level on each seed, and a film or strip of it;
- the three changes that mattered most, and what each did when switched off;
- what evolved, against what we wrote. We wrote the four jobs, interference, swallowing and the exchanges. What may evolve
  is who lives in whom, whether digestion stops, which job each side keeps, and whether they come to need each other;
- the limits: seen seeds only; watched only by an agent until the owner has looked; a nucleus was not attempted, since it
  is not thought to have come from a swallowed cell in the way mitochondria and chloroplasts did;
- one recommendation.

Print the note and the proofs the goal asks for in the last turn. Do not claim "eukaryotes evolved". Say which level held, on which seeds. Have the change reviewed as `AGENTS.md` asks
before any commit, and ask the owner before pushing.
