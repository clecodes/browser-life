# Climb 5 goal: ways of making a living that are not a list we wrote

Start it in Claude Code at the root of this checkout, in auto mode if it should run unattended:

```text
/goal Follow docs/eukaryote-2026-12-25/PROMPT-5.md (read it, AGENTS.md and CLIMB-4.md first) to give Soft Roam 2D ways of making a living that are not a list we wrote (ladder rung 4): what a cell does is no longer a split over four named jobs but inherited steps that turn one form of matter into another, and what counts is chains of such steps between cells that nobody drew, arriving and replacing each other. The goal is met when ONE ending is shown in this conversation by command output, not by assertion:

A. BAR. In the kept world, from identical founders on seeds 1 to 4 over 360,000 steps, `experiments/softroam/rung4-reading.ts --judge` prints RUNG 4 READING with all of: (1) on 3 seeds or more a chain not on the LIST holds 5% or more of cells at the end and still does in `--errors-off`; (2) on 2 seeds or more a chain that held 5% was pushed under 5% by a later one, twice or more; (3) the four seeds do not all end with the same set of chains; (4) in the `armRecipe` runs (inherited steps cannot change) 1 and 2 both fail; and every dish printed ALIVE.
B. PARTLY. The dish is ALIVE on 4 seeds and an unlisted chain holds with errors off on 1 seed or more, but A is missed, after 2 or more mechanisms aimed at the missing part, each with its printed reading, and the reason stated.
C. STALLED. The log shows 3 mechanisms rejected in a row since the last kept change, each by a printed run from founders on seeds 1 to 4 of 240,000 steps or more, or by a hand test whose control lived, and only once stage 2 (the full set of forms) has had its printed run from founders on seeds 1 to 4; or step 2 of the brief refuted the core idea and one replacement, with their output.
D. OUT OF BUDGET. 80 turns used, or `date` shows 72 hours since the start time printed in the first turn.

Every ending also needs, printed in the final turn in one foreground block, with no commit after it:
1. the last STATUS block and `wc -l` of runs/softroam/eukaryote/climb5/log.jsonl;
2. `shasum` of experiments/softroam/rung4-reading.ts and of the yield table file, each equal to the hash logged before the first scored run, and the LIST as logged before that run;
3. `pnpm typecheck` exiting 0, `pnpm vitest run apps/lab/test/softroam` and `npx playwright test softroam.spec` with 0 failures, and `git diff d6b897e2 -- apps/lab/test packages tests | grep -cE '^-.*toBe\([0-9]{6,}\)'` printing 0;
4. the RUNG 4 READING table for every seed and arm, with each seed's ONE CELL DOES IT ALL line, or the one line saying why there is none;
5. the contents of docs/eukaryote-2026-12-25/CLIMB-5.md: which ending, on which seeds, which chains arose and in what order, what we wrote and what we did not, the path of a picture, and the lab address that opens on the best world.

Constraints throughout: no rule names, rewards or switches on a chain, a partner, or a cell for holding, being held, being joined or being unlike its neighbours, beyond climb 2's shelter rule, which stays; a rule may read where a cell is only to find what surrounds it; the forms, their reaches and the yield table are the same for every seed and frozen by hash before any scored run; scored worlds start only from identical founders with one stated recipe, both copies equal and no plan bit set; seeds 1 to 4 only (5 to 12 to look, 13 and on untouched); matter residual 0 in every printed run; existing pins unmoved and, with the new keys absent, a `jobs` world equal to HEAD step for step; each kept mechanism on the lab page the same day with chains named and coloured; Codex review before each screen and each commit; rules taken out are kept in git; no push, merge, deploy or paid compute. B, C and D are honest results: do not weaken the reading, the LIST, an arm or a guard to reach A.
```

`/goal` takes at most 4,000 characters, and the model that checks it sees only the conversation. So the command holds the
finish line and this file holds the work. If the two ever differ, this file is right: say so in one line in the first turn.

**What starting it means.** `LADDER_WORLD` in `apps/lab/src/story/ladder.ts` is "Roam and Soft Roam" and the lowest missing
rung is 4, so this is on the ladder. It is also a fifth climb in a row and longer than a day, which AGENTS.md calls a
follow-up of a follow-up. The owner starting the goal is the owner's yes to both, for this climb only. Inside it the other
rules stand: each mechanism gets one day, goes on the lab page the same day, and a tripwire hit inside a mechanism stops
that mechanism and counts as one rejection. It is not permission to push, merge, deploy or pay for compute. PR #262 holds
climbs 1 to 4 on branch `t3/hillclimb-eukaryote-physics`. Run this climb on a branch of its own cut from that head
(`git switch -c t3/climb5-metabolism`) and commit this file there first, so that a later push to the PR cannot carry
climb 5 with it. Commits of this climb stay local unless the owner says otherwise. Do not edit
`apps/lab/src/story/ladder.ts` or the ledger.

---

# The brief

**If this works completely, you will see** a dish that starts as identical cells of one colour. A second colour appears,
living on what the first lets out. Then a third arrives and one of the first two fades. A strip under the dish names each
chain as it passes 5% ("takes light-made, lets out spent; inside a cell that takes spent") and draws it rising and falling,
so the order of arrivals can be read without a film. Click a cell and the page says what it takes up and what it lets out.
Run another seed and the chains are different ones, and some are chains we did not think of.

The owner's words on the last rung 4 film were "there was a LOT going on ... hard to tell", and what they want is "repeated
replacement of forms nobody drew, not single inventions". So the page must name and colour the chains, and the bar asks
for replacement, not for one arrival.

## 1. Where this stands

Climbs 1 to 4 ([NOTE.md](NOTE.md), [CLIMB-2.md](CLIMB-2.md), [CLIMB-3.md](CLIMB-3.md), [CLIMB-4.md](CLIMB-4.md)) got, on
seen seeds 1 to 4, cells holding inherited cells, joined bodies of them, and bodies that divide the work, but not all at
once on more than one seed. All of it is new splits over four jobs we named (feed, light, recover, swim). Rung 4 was never
started: [PROMPT-4.md](PROMPT-4.md) sections 6 (stage 2) and 8 planned it and the climb stalled before reaching them.

**Level 6 is not the finish line here.** The frozen scorers (`eukaryote-bodies-score.ts`, `eukaryote-level6-score.ts`)
read four jobs and cannot read this world. Do not edit them. Report, as a side reading only, how many cells are joined and
how many hold an inherited inner cell.

**Build on `COPY_WORLD`**: climb 2's world (swallowing, cells inside cells, joined bodies) plus `roles` and `rolesCopy`,
the one change climb 4 kept. The reason is what a body is. Its cells are grown from one cell and share one recipe, so in
climb 2's world a chain could never run along a bond, only through a host or over open ground. With `roles` a cell carries
two recipes and a plan entry says which one a kept daughter works by. With `rolesCopy` the second is a copy of the first
until a plan uses it, so identical founders start exactly as one-recipe cells and nothing is added until evolution uses it.
The role bit is ours (section 2). It is a way to differ, not a living: it names no form and no step. From founders
`COPY_WORLD` kept what climb 2 had (an inherited inner cell in 11 to 14% of outer cells, seeds 1 to 4). Its lower level 6
score does not bear on this, since that scorer cannot read this world. Only an agent has watched `COPY_WORLD`; the owner
watched climb 2's. If two recipes get in the way, say so before the first scored run and fall back to `BODIES_WORLD`,
writing beside every result that chains along bonds were then not possible.

## 2. What stays ours, said up front

A table of forms and conversions is still a list we wrote. It only moves the line. So:

- **Ours:** the forms, the law that says what each conversion yields, each form's reach, the role bit, light, the ground, movement, bonds, swallowing, the
  shelter rule. Every single step a cell can inherit is ours: the tool can print them all and none counts as new.
- **Not ours:** which steps a line of cells ends up with, who takes up what whom lets out, and how they sit (free, joined,
  one inside the other). Only **chains** can count as new, and only those not on the LIST (section 7).
- Say this wherever a result is told. Never write that rung 4 "is solved" or "evolved": say which bar held on which seeds.

## 3. What the idea must explain

If the core idea cannot say why each of these happened, it is not the core idea yet.

- `sugar` (climb 4: two forms, both needed to divide) shrank the dish from about 500 outer cells to 89 to 173 single light
  catchers, two dishes empty. A cell that fills up with one form and cannot divide is not selected against quickly, and a
  dish in which nobody divides makes no copy errors and so searches nothing.
- `shade` (near cells share light) doubled the dish and joined nine cells in ten, yet bodies stayed of one main job.
- `wasteReach` 0.5 on seed 3 held both divided work and inherited inner cells at both readings; no setting did on three
  seeds. "One trade fills one place" is the reading of climb 4, not a result.
- `bodyWaste` (climb 3: waste shared through a body) gave bodies of two kinds of cell, 58 to 77% of outer cells, and the
  cells inside cells all but vanished. A joined recoverer did what an inner one had done, and cheaper.
- Level 6 placed by hand held on two of four seeds and was lost on two: with one kind of matter, a mixed body is no better
  than a plain one.
- Earlier lines: oligomer phase A (`docs/oligomer-2026-11-20/PHASE-A.md`): given a by-product to feed on, in 3 of 4 seeds
  one cell took the second step itself. Ecology round 31 (`docs/ecology/rounds/31/RESULTS.md`): a conserved four-form
  chemistry raised carrying capacity. Parts (`docs/parts-2026-12-16/`): a feeder and a scavenger split in 4 of 16 worlds.
  The rung 4 hill climb on lattice Roam (23 Dec): chains of three forms on 1 of 8 seeds, stopped after five reverts.

## 4. The core idea to test: matter with grades, and inherited steps

Stated as physics true of every cell, held or not. It is the leading idea, not an order.

- **Matter has forms, and a form has a grade**: how much work is left in it. The count of matter stays exact. Light is the
  only thing that lifts matter to a higher grade; everything a cell does moves matter down.
- **A cell inherits steps, not jobs.** A step names a form the cell takes up and the form it leaves it as. Taking a unit
  down pays the cell store by one fixed law of the two forms, the same in every cell and every seed. The cell lets the
  lower form out. Its 16 points are split over its steps with the interference `jobMix` gives now, so a cell that does
  everything does each thing badly. Copy errors change which forms a step names, and can add or drop a step. A cell carries two such
  recipes and works by one (the base world's `roles`); the other is a copy until a plan uses it.
- **What a cell lets out goes into what surrounds it**: for a cell inside another, its host; otherwise its bonds and the
  ground under it. That is the only use a rule may make of where a cell is.
- **Each form has a reach**: one number, how fast it fades to the lowest grade (back to the reservoir, count exact) once
  it has left the inside it was made in. A form that fades fast can be caught only with nothing in between: by a cell
  inside the one that made it, or by its host. A slower one survives a bond. The slowest lie on the ground for anyone.
  Without this a partner inside and a partner joined sell the same thing and the cheaper drives the other out, which is
  where climbs 3 and 4 stopped. The reaches are ours, fixed and hashed with the yield law.
- **Enough forms that nobody would list the chains by hand**, and few enough to colour. Say how many and why.
- Feeding off the ground is a step like any other (what lies on the ground has a form). Movement stays a thing a cell does
  with points, named as ours.

Why it might work where `sugar` did not: no form is *needed* to divide. Store is store; forms differ only in what can still
be got out of them. A cell alone can always live on the founders' recipe, so the dish cannot freeze. What a chain adds is
that somebody's leavings are somebody else's living.

## 5. Step 1: read (an hour)

`AGENTS.md`; [CLIMB-4.md](CLIMB-4.md) and the corrections at the end of [PRINCIPLES.md](PRINCIPLES.md); the kernel header
from "Cells inside cells (2026-12-24" to its end; [PROMPT-4.md](PROMPT-4.md) sections 3, 6 and 8; the four earlier lines
named in section 3; `runs/softroam/eukaryote/climb4/sugar.patch` if it is still there (how forms were tagged on store, and
what its review found).

## 6. Step 2: try to break the idea before building it (half a day)

Write `docs/eukaryote-2026-12-25/PRINCIPLES-5.md`, one page: the idea in your own words, what it predicts, the result of
each test, each prediction written before its run.

- **On paper first.** With your forms and your law, work out by hand what one cell alone earns on the founders' recipe,
  what the best single cell earns, and what the best pair earns when one lives on the other's leavings. If the best single
  cell beats every pair, the law cannot hold a chain: change the law, not the reading. Name that case **one cell does it
  all**: oligomer phase A ended there on 3 of 4 seeds. A law in which one step can take a form all the way down, or in
  which a cell loses nothing by holding every step, ends there too; a limit on how far one step can drop, and the
  `jobMix` interference, are the obvious remedies. Work the pair three times, with reach in: one inside the other,
  joined, and apart on open ground.
- **Does the dish live?** The smallest build (section 8, stage 1) from founders, seeds 1 to 4, 60,000 steps: outer cells
  beside the about 500 of `COPY_WORLD`. Under 150 on any seed is not ALIVE.
- **Is there a hill?** In a dish grown under the rule, copy errors off, give a marked half of the cells a step that lives on
  what the other half lets out; the unmarked half differs in nothing. Print the control's outer count first. The test
  counts only if the control lives.
- **One test of your own**, aimed at the part you trust least.

If the idea fails, replace it once, say why, and test the replacement the same way. Ending C covers the case where both
fail.

## 7. The reading, written before any run from founders

`experiments/softroam/rung4-reading.ts`. Commit it, log its `shasum`, and only then make the first scored run.

- A **way of living** is what a cell mainly takes up and what it mainly lets out, counted from matter that in fact moved
  over a window, never from its genes.
- A **link** is two cells where one's main output is the other's main intake and matter in fact crossed between them, with
  how they sit: on open ground, joined, or one inside the other. A **chain** is two or more links found together. A chain
  through open ground counts, but say so beside it.
- **The LIST.** Before the first run from founders write into the log every chain you expect. Then have Codex read the
  settings and add what it would expect. Both lists count. That is what we would have drawn.
- **Check the tool on a dish built by hand** before it reads anything grown: it must count the chains placed there and
  nothing else.
- For each seed and arm it prints: ALIVE or not (150 outer cells or more at the end); every chain that held 5% or more of
  all cells over some 10,000-step window; the step it first passed 5%; which earlier chain it pushed under 5%, if any;
  whether it is on the LIST; the matter that crossed its links; and whether it still holds 5% over the last 10,000 of
  30,000 steps with every copy error off.
- **ONE CELL DOES IT ALL**, printed for every seed and arm, yes or no: yes when cells that themselves take what light
  makes down to the lowest form, with no partner, move half or more of all the matter moved in the last window. It is a
  result with a name, not a failure to hide: say on which seeds it was the ending.
- **The bar** is ending A as the goal line states it. Seed 2 alone above a bar proved nothing in climb 4: one seed never
  passes.
- **Arms.** `armRecipe`: copy errors cannot change, add or drop a step, so every cell keeps the founders' recipe; the bar
  must fail there, or the chains were not inherited inventions. Keep `armNoTrade` and `armNoFlow` with their meanings and
  print the reading under each: they say which chains run through hosts and which along bonds. Add `armReach` (every form reaches alike) and
  print the reading under it too. It is not in the bar, but if the chains are the same there, reach did not carry them:
  say so.
- **The yield table is frozen** by hash before the first scored run. Screens before that may tune it so the dish lives,
  never to make a chain appear. After it, a changed table is a new baseline: say so and compare nothing across the two.
- The same table shows whether seeds end differently (rung 5) and the last step at which something new arrived (rung 6).
  Report both. Claim neither.

## 8. Step 3: build in two stages

Every new rule is an optional config key, absent by default. Integer arithmetic, hashed draws, residual exactly 0. A named
settings object beside `COPY_WORLD`; change none of the existing worlds.

**Stage 1, one day: two grades.** What light makes, and what is left when a cell has used it. Two steps exist: use the
high form, and take up the low one that somebody let out (the old "recover", now a step like any other). The low form has a
reach. This is the smallest world in which a leaving is a thing with a place. It goes on the lab page that day.

**Stage 2: the full set of forms**, steps that copy errors can change, the reading and the LIST. Stage 2 does not wait for
anything in stage 1 but ALIVE. Ending C cannot fire before stage 2 has had its run from founders on seeds 1 to 4: climb
4 stalled at turn 29 with its rung 4 stage never built. Three rejections in a row in stage 1 mean build stage 2 with what
was learned, not stop.

Rules for both, each one a lesson of climb 4:

- **Codex reviews the rule before its screen**, not after: the one screen run before review gave a false failure.
- **No pin covers a `jobs` world.** With the new keys absent, run a `jobs` world at HEAD and here for 2,500 steps and print
  that the digests are equal.
- **A value of an existing key is a dial, not a mechanism.** Three dials rejected in a row: change a mechanism. Dials do
  not count toward ending C.
- **A hand test needs a control that lives**, in a dish grown under the rule. Waking an old dish with a new rule on
  crashed three tests.
- **The dish must be ALIVE before anything is read.**
- **A rule taken out stays in git**: commit it on a branch or as a reverted commit and name the hash in the note. Climb 4
  left three patches under gitignored `runs/`.
- **No crutches**: nothing that pays, protects or switches on a chain, a partner or an arrangement.
- **Watch first**: cells coloured by what they take up and let out, the strip of named chains under the dish, the cell
  card. Say in every report that only an agent has watched.

## 9. The loop, the log and each turn

- First turn: print `date` as the start time and write it to `runs/softroam/eukaryote/climb5/started`. On resuming or
  after a summary, read the log before anything else.
- One mechanism at a time: look at the best world, write one sentence on what stops it, propose one change aimed at that
  sentence, write what you expect, run, keep or put back, log one line in `runs/softroam/eukaryote/climb5/log.jsonl` with
  `kind`, and `rejected: true` where it is one.
- End every turn with a STATUS block printed by a command (`experiments/softroam/climb4-status.ts` is the pattern; give
  climb 5 its own), never typed by hand.
- Runs: `experiments/softroam/fan.sh script lines.txt <local> <work Mac>` after `eukaryote-sync.sh`; at most 9 workers on
  the work Mac (its ssh allows 10 sessions) and few here; write seeds as `${s}:arm` in zsh; dishes a remote job needs must
  be copied to `work-mac:bl-euk/runs/softroam/kept/` first. Start long runs in the background, wait for them
  (`t3_background_wait`), print their output with a command. Never describe a run you did not print.
- `PATH=~/.nvm/versions/node/v24.2.0/bin:$PATH` for pnpm; `BL_E2E_PORT=5251 npx playwright test softroam.spec`.
- Review: `codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s read-only -o out.txt - < prompt.md`. Commits are
  local, conventional, with no AI attribution. Have Codex fact-check the hand-back against the log before the last commit.

## 10. Handing back

Whatever the ending, write `docs/eukaryote-2026-12-25/CLIMB-5.md` in the plain words of the earlier notes: which ending;
which chains arose on which seeds and in what order; which were on the LIST; what we wrote (section 2) and what we did
not; what the core idea turned out to be; the limits (seen seeds, who has watched); a picture; the lab address. Commit it,
then print the final block (items 1 to 5 of the goal line) once, in the foreground, and commit nothing after it. Then stop
and wait for the owner's eye. A confirmation on seeds 13 and on needs the owner's yes.
