# Climb 4 goal: level 6 from first principles, and rung 4 with it

Start it in Claude Code at the root of this checkout, in auto mode if it should run unattended:

```text
/goal Follow docs/eukaryote-2026-12-25/PROMPT-4.md (read it, AGENTS.md and CLIMB-3.md first) to take Soft Roam 2D, from first principles, to level 6: from identical single cells, joined bodies whose cells do different work AND hold inherited cells of two kinds inside them, under physics in which the ways of making a living are not a list we wrote (ladder rung 4). The goal is met when ONE ending is shown in this conversation by command output, not by assertion:

A. SUMMIT. The kept world's scorer (`experiments/softroam/eukaryote-level6-score.ts`, or `eukaryote-level6-forms-score.ts` in stage 2) with `--judge` prints SCORE with lowest level 6 over seeds 1 to 4 at step 240,000 and again at step 360,000 of the same runs, with every level's arm printed as failing and no seed marked "says nothing"; its `--errors-off` prints `kinds` at 5% or more on every seed (mean of the last 10,000 of 30,000 steps with all copy errors off); and the RUNG 4 READING passes its bar in that same world.
B. LEVEL 6 ONLY. Everything in A but the rung 4 bar, after at least 2 mechanisms aimed at rung 4, each with its printed reading, and the reason stated.
C. STALLED. The log shows 3 mechanisms rejected in a row since the last kept change, each with its printed result: runs from founders on seeds 1 to 4 at 240,000 steps or more, a failed hand-placed summit test, or an AGENTS.md tripwire, named; or the brief's step 2 refuted the core idea and one replacement, with their output.
D. OUT OF BUDGET. 80 turns used, or `date` shows 72 hours since the start time printed in the first turn.

Every ending also needs, printed in the final turn:
1. the last STATUS block and `wc -l` of runs/softroam/eukaryote/climb4/log.jsonl;
2. `shasum` of experiments/softroam/eukaryote-bodies-score.ts equal to 30cb7270d983147467a674a8b6059c4e54cf35f2, and of each new scoring file equal to the hash logged before its first run;
3. `pnpm typecheck` exiting 0, `pnpm vitest run apps/lab/test/softroam` and `npx playwright test softroam.spec` with 0 failures, and `git diff b3c65811 --stat -- apps/lab/test/softroam-pins.test.ts apps/lab/test/softroam-sier.test.ts packages/softroam3d-ref/test/pins.test.ts` printing nothing;
4. the RUNG 4 READING table, or the one line saying why there is none;
5. the contents of docs/eukaryote-2026-12-25/CLIMB-4.md: which ending, on which seeds, what evolved and what we wrote, what the core idea turned out to be, the path of a picture of the best world, and the lab address that opens on it.

Constraints throughout: no rule rewards, protects, switches on or names a cell for holding, being held, being joined or being unlike its neighbours, beyond climb 2's shelter rule, which stays as it is; a rule may read where a cell is only to find what surrounds it; every exchange between host and guest is cut by `armNoTrade` and every exchange between joined cells by `armNoFlow`; scored worlds start only from identical founders (even split, gulp 1, digest 15, leak 0, share 0, no plan bit set); seeds 1 to 4 only (5 to 12 to look, 13 and on untouched); matter residual 0 in every printed run; existing pins unmoved; each kept mechanism on the lab page the same day; Codex review before each commit; no push, merge, deploy or paid compute. B, C and D are honest results: do not weaken a test, a guard or the score to reach A.
```

`/goal` takes at most 4,000 characters, and the model that checks it sees only the conversation. So the command holds the
finish line and this file holds the work.

**What starting it means.** This is rung 4 work in the ladder's world, so it is on the ladder. It is also a fourth climb in a
row, which AGENTS.md calls a follow-up of a follow-up, and it is longer than a day. The owner starting the goal is the
owner's yes to both, for this climb only. Inside it the other rules stand: each mechanism gets one day, goes on the lab page
the same day, and a tripwire hit inside a mechanism (two results in a row that are only numbers, a probe past its day)
stops that mechanism and counts as one rejection. It does not end the climb. It is not permission to push, merge,
deploy or pay for compute. Do not edit `apps/lab/src/story/ladder.ts` or the ledger: what the ladder says is the owner's
call after watching.

---

# The brief

**If this works completely, you will see** a dish that starts as identical single cells and ends with bodies you can read at
a glance: cells of two colours joined in the same arrangement in mother and daughter bodies, and inside many of those cells
two smaller kinds, passed down when the cell divides. Click a cell and the page shows what it takes up and what it lets
out. Follow that and you can trace matter from a cell inside to its host, and from the host along a bond to its neighbour.
Run another seed and the trade is a different one, and none of the trades is one we drew.

## 1. Where the climb stands

All on seeds 1 to 4 of Soft Roam 2D, the seeds the settings were chosen on. Watched by the owner up to climb 2 ("yes
interesting!"); climb 3 only by an agent so far.

| Climb | World (in `apps/lab/src/softroam/inner.ts`) | What evolved from identical single cells | Note |
|---|---|---|---|
| 1 | `INNER_WORLD` | cells holding two kinds of inherited inner cell (level 5 of the first score; 7 of 8 fresh seeds) | [NOTE.md](NOTE.md), [CONFIRM.md](CONFIRM.md) |
| 2 | `BODIES_WORLD` | those compound cells joined in bodies: level 5 of 6 of the second score | [CLIMB-2.md](CLIMB-2.md) |
| 3 | `MIXED_WORLD` | bodies of two kinds of cell, 58 to 77% of outer cells, inherited; **but the cells inside cells all but vanished** (4 outer cells at most still held an inherited one) | [CLIMB-3.md](CLIMB-3.md) |

Level 6 is both at once: work divided between the cells of a body and inside them. It has not been reached. Two rules that
tried to have both were rejected and taken out again (code at commits `d99a0747` and `194f0e82`).

## 2. Why it stopped: go back to first principles

Climb 3 treated the gap as a price to tune. It is not a price. These are the principles as we now read them. **Your first
job is to try to break them** (step 2 below), not to believe them.

1. **Count what runs short.** A world keeps at most as many lasting kinds of worker as it has separate things that run
   short. In the mixed dish two things run short: light, and waste to take back. It holds two kinds of worker (on seed 1,
   of 1,298 outer cells: 537 light, 732 recover, 12 feed, 9 swim; living off the ground has all but stopped). Level 6 asks
   for four places to work, two kinds of outer cell and two kinds inside. Two shortages cannot fill four places, whatever
   the prices.
2. **One purse makes every partner a substitute.** Every job pays out store, and store is the same wherever it was earned.
   A recoverer inside a cell and a recoverer joined to it sell the same service, so the cheaper one drives the other out.
   Tuning the price between them finds only a knife edge.
3. **A cell that can do everything needs nobody.** A by-product is not enough: the two steps must get in each other's way
   inside one cell. `jobMix` does that today. Whatever replaces jobs must keep it.
4. **Distance is the only honest reason to be inside.** Today being inside gives nothing that being joined does not: the
   same light, the same waste, the same shelter, and it costs `carry` and the risk of digestion. What an inner partner has
   in life is enclosure: what it lets out can go nowhere but into its host, at once and whole. What an outer cell has is
   the outside: ground, light, movement, touch. So every exchange needs a reach.
5. **A list of jobs cannot invent.** Rung 4 reads: "Genes whose effects are not picked from a list we wrote, so evolution can
   make a form nobody drew." Four jobs and a role bit are a list we wrote, so every result so far is a new split over it.
   Shape alone was too little as well (see the reading list). What an arrangement is good for has to come out of the
   physics: who touches what, who encloses whom.

**The evidence any core idea must explain.** If yours cannot say why each of these happened, it is not the core idea yet.

- With waste recovered inside first, seed 2 kept both mixed bodies and inherited guests, but apart: 53 of 371 cells in plain
  bodies held an inherited guest, 6 of 465 in mixed bodies ([CLIMB-3.md](CLIMB-3.md), Result 2).
- With a quarter of the waste shared, `kinds` reached 18.1% on seed 1 and 2.8% or less on the others; run 200,000 steps
  further it swung between 3 and 19%.
- With nothing crossing a bond (`flow0`), `kinds` still read 10.2% on seed 3. So that measure can rise without any trade
  along bonds, and one seed above the bar proves nothing.
- Ecology rounds 21 to 25 and 33 to 35: "as long as a single cell can synthesize all tissue directly ... costly endosymbiosis
  ... cannot outcompete streamlined solo generalists" (`docs/ecology/NEXT-PROGRAMME.md`, section 2).
- Oligomer phase A, rung 1 (`docs/oligomer-2026-11-20/PHASE-A.md`): by-products to feed on did not make two roles. In 3 of 4
  seeds one cell took the second step into its own spare slot.
- The two dead ends of the first brief ([PROMPT.md](PROMPT.md)): a host that can do everything has no use for a guest, and a
  cell that can do two jobs at no loss never gives one up.

## 3. The core idea to test: forms of matter, each with a reach

Stated as physics that is true of every cell, held or not:

- **Matter has forms.** The total stays exact, but each unit is in one of a few forms: the store a cell builds with, and
  what is left over when store is spent or made.
- **A cell inherits what it does with forms**: which it takes up, which it turns into which, split over its 16 points with
  the same interference `jobMix` gives now. Turning one form into another yields some store and lets the rest out as another
  form. Nothing is a named job. "Recover" becomes: take up what somebody let out.
- **Every cell has an inside, and what leaves it goes into what surrounds it.** What a cell spends or lets out is first in
  its own inside, where the cell itself and any cell it holds can take it up. What nobody takes moves on outward: for a cell
  inside another, into its host's inside; for any other cell, onto its bonds and the ground under it. That is the only use
  a new rule may make of where a cell is.
- **Each form has a reach**: one number, how fast it fades back to the reservoir once it has left the inside it was made
  in. A form that fades fast can only be caught with nothing in between: by a cell inside the one that made it, or by its
  host. A slower one survives a bond. The slowest lie on the ground for anyone.

Why this could carry level 6: a short-reach form can only be worked inside, a longer one along bonds, and feeding, light and
movement only at the outside. The two ways of dividing work stop being substitutes, and each form that runs short is one
more kind of worker the world can hold (principles 1, 2, 4). Why it could carry rung 4: each by-product is a new thing to
live on that the creatures made themselves. With n forms there are n times (n - 1) conversions, and every arrangement of who
encloses or touches whom runs a different chain. Nobody lists those (principle 5). Rungs 5 and 6 would stand on the same
thing: different seeds can settle on different chains, and a new by-product is a new opening.

The forms, what each conversion yields and each form's reach are rules we write, as the shelter rule is. Say so wherever the
result is told. What we do not write is who takes up what, and who sits inside or beside whom.

This is the leading idea, not an order. If step 2 breaks it, replace it once, say why, and test the replacement the same
way. Any replacement must still answer the evidence list and keep the constraints.

## 4. Step 1: read first (an hour)

1. `AGENTS.md`, all of it.
2. The header of `apps/lab/src/softroam/kernel.ts` from "Cells inside cells (2026-12-24" to its end: every rule the three
   climbs added, and the test arms.
3. [CLIMB-3.md](CLIMB-3.md), then [CLIMB-2.md](CLIMB-2.md), and the header of `experiments/softroam/eukaryote-bodies-score.ts`
   (the levels).
4. Where "invents" was last tried: `docs/parts-2026-12-16/` (bodies from heritable part programs; a feeder and a scavenger
   split in 4 of 16 fresh worlds, one generalist in the rest) and `docs/ecology/NEXT-PROGRAMME.md` sections 2 and 4. Two
   more lines live in other worktrees and are not in this checkout; their lessons are these. The rung 4 hill climb on
   lattice Roam (23 Dec) stopped after five reverts in a row; the owner wants "repeated replacement of forms nobody drew,
   not single inventions". The wall of Roam outlines (24 Dec) found 221 viable outlines within two copy errors of the
   founder, and released ones failed unless they were kin of evolved forms: the supply of shapes is not what is missing,
   shape does too little.
5. `docs/ecology/rounds/22/RESULTS.md`, `docs/ecology/rounds/31/RESULTS.md` (a conserved four-form chemistry that raised
   carrying capacity), `docs/oligomer-2026-11-20/PHASE-A.md`, `docs/vesicle-thread-2026-11-19/stage-1-3.md`.

## 5. Step 2: try to break the idea before building it (half a day, no new physics)

Write `docs/eukaryote-2026-12-25/PRINCIPLES.md`, one page at most: the principles in your own words, what each predicts,
and the printed result of each test. Write the prediction before the run.

- **Count the shortages.** For the kept dishes of each climb (`apps/lab/src/softroam/dishes/compound.bin`, `bodies.bin`,
  `mixed.bin`, and `runs/softroam/kept/c3d-first1.2-s2.bin` if it is still there; that one needs the kernel of commit
  `194f0e82`), print over 2,000 more steps the share of all income that comes from the ground, from light, from recovered
  waste and from each trade between host and guest, and the kinds of worker held by 5% or more of cells (main job, and
  whether the cell is free, joined or inside). Principle 1 predicts: never more kinds than income lines above 5%.
- **Is inside dominated?** In `mixed.bin`, copy errors off, give a marked half of the bodies recovering guests by hand
  (`foundInside`; `experiments/softroam/roles-versus.ts` and `eukaryote-versus.ts` show how to mark halves and count).
  Principles 2 and 4 predict the marked half loses there. If it wins, the gap is somewhere else: find out where before
  anything is built.
- **Anything else that could refute it cheaply.** One test you think of yourself, aimed at the principle you trust least.

If a principle fails its test, say so in the note and rethink before building. Ending C covers the case where the idea and
its one replacement both fail.

## 6. Step 3: build it in two stages

Every new rule is an optional config key, absent by default, so every existing pin and every kept dish stays as it is.
Integer arithmetic, hashed draws, residual exactly 0, as in the rest of the kernel. Put the new settings in a named object
beside `MIXED_WORLD`; do not change `INNER_WORLD`, `BODIES_WORLD` or `MIXED_WORLD`.

**Stage 1, one day: waste becomes a real thing with a place.** Two forms only: store and waste. Upkeep paid does not go
straight to the reservoir: it becomes waste in the inside of the cell that paid it. There the cell and the cells it holds
can take it up, which is the living an inner recoverer had in climbs 1 and 2. What they leave moves outward as section 3
says, fading on the way. Taking waste up from where a cell is replaces the pooled `recover` and `bodyWaste` rules. This is the smallest world in
which reach exists. If the idea is right it changes which arrangements pay, and you will see that within the day.

**Stage 2: several forms and inherited conversions.** The 16 points are split over conversions between forms, not over four
named jobs. Keep the split at 16 points and keep the interference, so that "main line of work" and "6 points apart" mean
what they mean now. Founders are identical and start with one stated recipe; say which and why. Feeding off the ground and
movement stay tied to the outside as today; a cell inside still sees the light of its host's tile, as today. The table of what
each conversion yields is fixed and the same for every seed, so that seeds differ by their history and not by our hand.

Stage 2 does not wait for a summit in stage 1. If finished level 6 bodies hold their numbers when placed by hand in stage 1
(below) and evolution still does not arrive, too few kinds of worker (principle 1) is the likely reason, and stage 2 is the
remedy.

Rules for both stages:

- **Arms keep their meaning.** Whatever newly crosses between host and guest is cut by `armNoTrade`. Whatever newly crosses
  between joined cells goes along bonds and is cut by `armNoFlow`. Exchange through open ground is allowed physics, but it
  shows up in `flow0` too, so it cannot carry level 6.
- **One arm that takes the idea away and nothing else** (every form reaches alike, for example). Level 6 must fail in it
  too, or the idea was not the cause.
- **No crutches.** No new shelter, no payment and no switch that depends on being held, joined or different. The shelter
  rule of climb 2 (a joined cell cannot be swallowed) stays as it is and stays named as ours, and so is the reach rule.
- **Is there a hill?** Before any run from founders in a new stage: tests (residual 0 at every step with the new forms;
  same seed, same digest; a kept dish wakes exactly). Then the summit test: place finished level 6 bodies by hand beside
  evolved cells, copy errors off, seeds 1 and 3, 10,000 steps (`experiments/softroam/eukaryote-summit.ts` is the pattern).
  If they cannot hold their numbers, evolution cannot reach them: climb on that first. Then the slope test on each halfway
  form. Nothing placed by hand is ever scored.
- **Watch first.** The stage goes on `/softroam/` the day it runs: a dish choice under "Begin with", cells coloured by what
  they take up and let out, and the cell card saying both. Say in every report that only an agent has watched it.

## 7. The score

Climb 2's scorer, `experiments/softroam/eukaryote-bodies-score.ts`, is frozen (sha1 `30cb7270d983147467a674a8b6059c4e54cf35f2`).
Do not edit it. It cannot print SCORE for a new world: it calls a run a score only under `BODIES_WORLD` with no `--ov`. So:

1. For stage 1 write `experiments/softroam/eukaryote-level6-score.ts`. It imports `read` and `ARMS` from the frozen file and changes no
   definition of a level. It adds only this:
   - the named settings object of the new world; SCORE only for exactly seeds 1 to 4, every arm once, no `--ov`;
   - the idea's own arm, which level 6 must also fail in;
   - two readings of the same runs, the last 10,000 steps before 240,000 and before 360,000; a level holds only if it
     holds in both;
   - the guard of [CLIMB-3.md](CLIMB-3.md): where `flow0` has under 5% in `bodies`, print "says nothing" for that seed, and
     it does not pass;
   - `--errors-off kept.bin`: every copy error rate at 0 for 30,000 steps from the dish kept at 360,000, printing `kinds`
     as the mean of the last 10,000 steps, read every 250; the bar is 5% or more of outer cells on every seed. One
     reading is not enough: single readings of `kinds` swung between 3 and 19%.
2. In stage 2 there are no four jobs for `read` to look at. Stage 2 gets a file of its own,
   `experiments/softroam/eukaryote-level6-forms-score.ts`, with a reader for conversions under the same thresholds and
   everything else imported from stage 1's file, which is not edited once its hash is logged. Show before any run that the
   new reader counts what it should: on a dish built by hand it must count the level 6 bodies placed there and nothing
   else, and plain and mixed bodies placed beside them must read as they do under the frozen `read`.
3. Commit each file, log its `shasum`, and only then make that stage's first run from founders under the kept settings. If it proves wrong:
   stop, say so, start a new baseline, and compare nothing across the two.
4. Screens are runs with `--ov`, or with the `world` arm only. A screen can reject a mechanism, since a `world` arm under
   5% on its lowest seed fails whatever the arms say. Only a SCORE keeps one.

## 8. The rung 4 reading

It has a bar only in a world where what a cell does is not one of the jobs we named (stage 2). Before that, print the one
line "no reading: the jobs are still a list we wrote".

- A way of making a living is what a cell mainly takes up and what it mainly lets out. Every single way is ours: we wrote
  the forms, so the tool lists them all and none counts as new. What can be new is how ways are put together. A
  **partnership** is two cells in which one's main output is the other's main intake, with how they sit: one inside the
  other, or joined. An **arrangement** is the set of partnerships found in one body, cells inside its cells included.
- Before the first run from founders, write into the log the LIST: every arrangement you expect to see. Every single
  partnership goes on it without thought (the tool can print them), and so does level 6 as we drew it. Then have Codex read
  the settings and add what it would expect. Both lists count. That is what we would have drawn.
- Write `experiments/softroam/eukaryote-rung4.ts` and log its `shasum` before that run. It prints, for each seed: every
  arrangement of two or more partnerships whose bodies hold 5% or more of all cells over some 10,000-step window; the step
  it first passed 5%; which earlier one it pushed under 5%, if any; whether it is on the LIST; and how much matter in fact
  crossed along its partnerships in that window. A partnership across which nothing crossed is not counted, and an
  arrangement counts at the end only if it is still at 5% in the errors-off run: a match of labels is not a trade, and a
  run of copy errors is not heredity.
- **The bar**, on seeds 1 to 4: on at least three seeds an arrangement that is not on the LIST holds 5% or more at the end;
  on at least two seeds two such arrangements arrived one after the other; and the four seeds do not all end with the same
  set.
- To move beyond: the same table shows whether seeds end differently (rung 5) and the last step at which something new
  arrived (rung 6). Report both. Claim neither.

Passing this bar on seen seeds is not rung 4 confirmed. Say which seeds, and that the owner has not watched it.

## 9. The loop, the log and each turn

- First turn: print `date` as the start time. On resuming or after a summary, read the log before anything else.
- One mechanism at a time: look at the best world (picture, numbers for the level it is stuck on), write one sentence on
  what stops it, propose one change aimed at that sentence, write what you expect, run, keep or put back, log.
- Log every kept and rejected change as one line of `runs/softroam/eukaryote/climb4/log.jsonl`: number, stage, stuck-on
  sentence, change, expectation, result on each seed and arm, kept or not, picture path. After three rejected dials in a row
  change a mechanism. After three rejected mechanisms in a row, stop (ending C).
- End every turn with a STATUS block printed by a command (`experiments/softroam/eukaryote-status.ts` is the pattern; give
  climb 4 its own), never typed by hand: turn and budget, stage, best level on each seed with its arms, both scorer hashes
  against the logged ones, kept and rejected-in-a-row counts, stuck on, next.
- Split runs over the cores. A foreground command is cut off after 10 minutes and a full score takes longer: start it in
  the background, wait for it (in T3 Code, `t3_background_wait`), and print its output with a command when it is done. Never
  describe a run you did not print, and never end the climb on a result that is not printed.

Tools and habits that already work here:

- `experiments/softroam/fan.sh script lines.txt 6 6` runs one line per job on this Mac and the work Mac (`ssh work-mac`,
  not paid compute); run `experiments/softroam/eukaryote-sync.sh` first, and check `uptime` on both before fanning out.
  It starts each job when a worker is free, so **do not edit a file the queue loads until the queue is done**.
- `experiments/softroam/body-makeup.ts` reads what bodies are made of; `dish-pic.ts --from x.bin --out y.png --joined 1`
  draws a kept dish; kept dishes go in `runs/softroam/kept/`, results in `runs/softroam/eukaryote/climb4/`.
- `PATH=~/.nvm/versions/node/v24.2.0/bin:$PATH` for pnpm, vitest and tsc; `BL_E2E_PORT=5251 npx playwright test softroam.spec`.
- Review before each commit: `codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s read-only -o out.txt - < prompt.md`.
  Commits are local, conventional, with no AI attribution.
- A dish kept under a rule that was later removed does not wake (`keep.ts` refuses it). If you take a rule out, say in the
  note which commit still has it.

## 10. Handing back

Whatever the ending, write `docs/eukaryote-2026-12-25/CLIMB-4.md` in the plain words of the earlier notes: which ending,
which level held on which seeds, what evolved and what we wrote, what the core idea turned out to be and which principle
failed if one did, the limits (seen seeds, who has watched), and a picture. Make the lab page open on the best world, with
the earlier dishes still there to choose. Never write that eukaryotes or rung 4 "evolved" or "is solved": say which level
or which bar held on which seeds. Then stop and wait for the owner's eye. A confirmation on seeds 13 and on needs the
owner's yes.
