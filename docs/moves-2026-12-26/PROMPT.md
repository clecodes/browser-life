# Goal: what a creature does, inherited as a network

Written 26 December 2026, as a turn at right angles to climbs 1 to 5 ([../eukaryote-2026-12-25/](../eukaryote-2026-12-25/)).
Start it in Claude Code at the root of this checkout, in auto mode if it should run unattended:

```text
/goal Follow docs/moves-2026-12-26/PROMPT.md (read it and AGENTS.md first) to give Soft Roam 2D creatures whose way of moving is inherited as a small network from what a cell senses to what it does, with matter left as `BODIES_WORLD` has it (ladder rung 4). What counts is ways of moving nobody wrote that arrive, beat the ones before and differ by seed, readable in a film with no caption. The goal is met when ONE ending is shown in this conversation by command output, not by assertion:

A. BAR. From identical founders with the still network on seeds 1 to 4 over 360,000 steps, `experiments/softroam/moves-reading.ts --judge` prints MOVES READING with all of: (1) NEW WAYS: on 3 seeds or more, two ways of moving, one after the other, each held 10% of outer cells, each far from OURS and from every way that held before it; (2) THEY WIN: on those seeds, for both arrivals, with copy errors off, of the later way's cells the half keeping its network ends with 60% or more against the half given the earlier way's, and a sham swap stays within 45 to 55%; (3) SEEDS DIFFER: the four seeds do not all end with ways near each other; (4) ARMS: in `armStill` (networks cannot change) 1 fails and in `armNumb` (networks change but are not obeyed) 2 fails; (5) BLIND: on 3 seeds or more a fresh agent given only unlabelled trail pictures tells the dish from its `armNumb` twin at the same step; and every dish printed ALIVE.
B. PARTLY. The dish is ALIVE on 4 seeds and on 1 seed or more a new way holds 10% and wins its swap duel, but A is missed, after 2 or more mechanisms aimed at the missing part, each with its printed reading, and the reason stated.
C. STALLED. The log shows 3 mechanisms rejected in a row, each by a printed run from founders on seeds 1 to 4 of 240,000 steps or more, or by a hand test whose control lived, and only once stage 2 (bodies) has had its printed run from founders; or step 1 of the brief showed that no planted way of moving pays in this world, for the world as it is and for one stated replacement, with their output.
D. OUT OF BUDGET. 60 turns used, or `date` shows 48 hours since the start time printed in the first turn.

Every ending also needs, printed in the final turn in one foreground block, with no commit after it:
1. the last STATUS block and `wc -l` of runs/softroam/moves/log.jsonl;
2. `shasum` of experiments/softroam/moves-reading.ts and of the probe battery file, each equal to the hash logged before the first scored run;
3. `pnpm typecheck` exiting 0, `pnpm vitest run apps/lab/test/softroam` and `npx playwright test softroam.spec` with 0 failures, and `git diff d6b897e2 -- apps/lab/test packages tests | grep -cE '^-.*toBe\([0-9]{6,}\)'` printing 0;
4. the MOVES READING table for every seed and arm with its duel, sham and BLIND lines, or the one line saying why there is none;
5. the contents of docs/moves-2026-12-26/RESULT.md: which ending, on which seeds, which ways arose and in what order, what we wrote and what we did not, the paths of the films and trail pictures, and the lab address of the best dish.

Constraints throughout: a sense is a number with no meaning attached; no new rule names, rewards or switches on food, prey, a threat, a chase, a flight or a partner beyond what `BODIES_WORLD` has, and nothing links a sense to an act but inherited weights; an output only turns or scales what the body could already do and moving costs what it costs at HEAD; film first: each mechanism's film and trail picture are on the lab page before any sweep of it; scored worlds start only from identical founders with the still network; with the new key absent a `jobs` world equals HEAD step for step; seeds 1 to 4 only (5 to 12 to look, 13 and on untouched); matter residual 0 in every printed run; existing pins unmoved; Codex review before each screen and each commit; no push, merge, deploy or paid compute. B, C and D are honest results: do not weaken the reading, the battery, an arm or a guard to reach A.
```

`/goal` takes at most 4,000 characters, and the model that checks it sees only the conversation. So the command holds the
finish line and this file holds the work. If the two ever differ, this file is right: say so in one line in the first turn.

**What starting it means.** `LADDER_WORLD` in `apps/lab/src/story/ladder.ts` is "Roam and Soft Roam" and the lowest missing
rung is 4, so this is on the ladder and in the ladder's world. It is also a sixth climb in a row, and the tripwire (two
results in a row that are statistics, not something to see) was already reported at the end of climb 4. The owner starting
the goal is the owner's yes to going on, for this climb only. It is not permission to push, merge, deploy or pay for
compute. Cut a branch of its own from the head of PR #262 (`git switch -c t3/softroam-moves d6b897e2`), because
`BODIES_WORLD` is not on `main` yet, and commit this file there first. Nothing of climb 5 is needed (`t3/climb5-metabolism`
is another thread's work: do not read from or write to its worktree). Commits stay local. Do not edit
`apps/lab/src/story/ladder.ts` or the ledger.

---

# The brief

**If this works completely, you will see**, with no caption and no legend: a dish where at first every creature drifts in
the same aimless way. Some time later some of them turn toward food and get there first. Later still some run others down,
and the hunted turn away in time. Then the way they chase and the way they dodge change, and change again. Joined bodies
swim as one thing, in ways a single cell cannot. Put two seeds side by side and you can tell the dishes apart by how they
move.

The owner's words on the last rung 4 film were "there was a LOT going on ... hard to tell", and after the Roam climb they
chose "the creatures that learn to move" because movement can be read without captions. What they want is "repeated
replacement of forms nobody drew, not single inventions". So the finish line is a film that reads on its own, backed by a
duel that shows the later way really beats the earlier.

## 1. Why this is at right angles to climbs 1 to 5

Climbs 1 to 5 all worked on the world's side: what there is to live on (four jobs, waste, sugar, shade, forms of matter)
and who holds whom. Climb 5's hand-back ends on two lines that say why
that side runs out: "the places are as many as the table has", and "what is unlisted is how the cells sit, not what they
do". Its LIST, written before the first run, already held nearly everything that happened. (That hand-back is a draft
in another thread's worktree and is not on this branch; the two lines are all this climb needs of it.)

Use that as the test of whether a proposal is the same axis again: **could we and Codex list the outcomes before the first
run?** If yes, it is climb 5 again.

This climb leaves matter alone. The dish is `BODIES_WORLD` (`apps/lab/src/softroam/inner.ts`), the last world the owner
watched and called interesting: four jobs, swallowing, cells inside cells, joined bodies. What changes is on the
creature's side: what a cell does from one moment to the next is inherited, as weights from what it senses to what it does.
A weight has no effect of its own. What it does depends on the other weights and on what is around the cell, which is as
close to the rung's words ("effects not picked from a list we wrote") as this kernel can get.

## 2. Tried near here, and what differs this time

| what | result | what differs here |
|---|---|---|
| the chase gene, in every Soft Roam world so far, `BODIES_WORLD` included | Founders thrust up the food scent, by one inherited number for how hard (384 of 512 at the start), and that number changes by copy errors | It is a rule we wrote. Here it is taken out of play (section 4), so going to food has to be found like anything else |
| `pulse`, 27 Nov ([NOTE-5.md](../softroam-2026-11-25/NOTE-5.md)): 40 inherited weights, two signals along bonds | Beating did not matter (the same share beat with both effects at 0); still founders never began to beat | Its network sensed nothing outside its own body, and its outputs could only hold thrust back or bend springs with no push. Here it senses the dish and it turns the body |
| `sight`, `fear`, `steer` (Soft Roam chunks 2 and 3); the chase world | Small effects; dull | Those are rules we wrote ("turn toward the nearest prey") with one gene for how hard. Here no rule says what to turn toward |
| hull drag, 22 Dec | A planted shape paid; evolution from founders ignored it | So a planted win is not enough: step 1 also asks for a start from still founders |
| coat and key, 2 Dec | So many coats that none could be hunted | No matching rule here: what meets a way of moving is another way of moving |
| crawl world, 23 Dec | Limp bodies came to crawl on 3 of 4 seen seeds; unwatched | The nearest neighbour. It is another world with nothing to hunt. This is in the ladder's world, and the bar asks for replacement |

## 3. What stays ours, said up front

Ours: which senses there are, which outputs there are, the size of the network, how weights are copied with errors, all of
`BODIES_WORLD`, and that its three movement genes are taken out of play. Not ours: every link from a sense to an act. Say this in the hand-back in these words.

Two guards follow. No sense carries a meaning: a sense is "the slope of this field, ahead and to the side", never "food
is that way" or "a threat is near". And no output does something a cell could not do before: it turns the heading, scales
thrust between nothing and what the cell's swim yield gives, or (stage 3) says not now to an act the cell was about to do.

## 4. The idea to test, and what it has to explain

Every earlier line ended with one winner a dish: "one family wins every jar", "a ladder with one best rung", "the places
are as many as the table has". A table of things to live on has a best entry.

**The idea: where creatures eat each other, how well a way of moving does depends on how the others move, so there is no
last best.** A better chase makes a dodge pay, and a better dodge makes the old chase fail. Nobody has to add a place:
each new way is the place the next one answers.

If it is wrong you will see one way sweep the dish and stay. That is a clean result, and step 1 is built to find it early.

A sketch, to be settled with Codex in step 1 before anything is scored:

- **The three movement genes go out of play.** Today a founder of the `inner` start has chase 384, drive 64, turn -256
  (`CHASE` in `apps/lab/src/roam/view.ts`), each changing by copy errors (`mut` 0.05). Chase is the rule "thrust up the
  food scent". With the new key chase is not read, and drive and turn stay at the founders' values and do not change. So
  a founder drifts, and the only way to come to steer is through the weights.
- **Senses**, each -127 to 127, read at the cell as the step starts. Slopes are given as two numbers, ahead and to the
  side of the body's heading: the food scent (the one chase read), the light, and one new field of what cells hold, laid
  down the way the food scent is. Also how full the cell is, whether something presses on it, whether it is inside
  another cell, its own two signals and those of its mother and daughters.
- **Bigger or smaller.** One field of what cells hold may not let a cell tell a neighbour that could swallow it from one
  it could swallow. Settle that first. If it does not, add the smallest thing that does, still with no meaning attached
  (for example the field read against the cell's own store), before hand tests 2 and 3 of step 1.
- **Outputs**: turn, go, the two signals, flex. A body has one heading, so its turn is the sum of what its cells ask.
  That makes a body a thing that has to agree with itself, which is what stage 2 is about.
- **The still network** asks for nothing: no turn, full go. The test of sameness: with the key on, the still network
  and no copy errors of weights, a dish must equal HEAD's dish with founders' chase 0 and `mut` 0, step for step.
- **A key of its own.** Today the kernel refuses `pulse` together with `jobs` (the check near line 1170 of `kernel.ts`),
  and `pulse` has 10 inputs and 4 outputs. Do not widen `pulse`: that would move its digests. Add a new optional key
  that borrows its code, absent from every existing start, so every pin stays where it is.
- Moving costs what it costs now. Nothing here makes thrust cheaper.

## 5. Step 1: a film, and try to break the idea, before building much

Read first: AGENTS.md; [CLIMB-2.md](../eukaryote-2026-12-25/CLIMB-2.md) for `BODIES_WORLD`; [NOTE-5.md](../softroam-2026-11-25/NOTE-5.md)
for `pulse`; and the paragraphs "Inner pulse" and "Cells inside cells" in the header of `apps/lab/src/softroam/kernel.ts`.

One day. Everything here goes in the log; nothing is scored.

1. **Is there anything to sense and anywhere to go?** In `BODIES_WORLD` grown to 240,000 steps on seeds 1 to 4, print how
   far a cell travels in 1,000 steps, how many swim points cells hold, where the chase, drive and turn genes ended up,
   what share of deaths is by swallowing, and how patchy food and light are. Then the same dish from founders with chase
   0 and those genes held: is it ALIVE? If cells hardly move and little is swallowed, say so before going on.
2. **Hand test: does any way of moving pay?** Write three networks by hand: one that turns up the food slope, one that
   turns away from what holds more than it does, one that turns toward what holds less. For each, in grown dishes with
   copy errors off, give it to half the cells and leave the other half as they are, 20,000 steps, seeds 1 to 4. A dish
   counts only if the untouched half stays alive (150 outer cells or more). As a yardstick, print the same test for
   HEAD's chase gene at 384. If none of the three gains on 3 seeds or more, this world does not pay for moving. One replacement is allowed, a sparser or patchier dish by dials named in the
   log; if that fails too, it is ending C.
3. **From still founders.** 120,000 steps, copy errors on, seeds 1 to 4, beside `armNumb` (networks change, nothing they
   ask is done). If a way other than the still one reaches 10% in the world but equally in `armNumb`, that is drift, and
   the reading must be able to tell the two apart before anything is scored. This is what `pulse` failed.
4. **Film and trail picture** of the hand test's best dish and of one dish from still founders, on the lab page, paths
   printed. A trail picture draws each cell's path over its last 400 steps, so that movement can be read in a still.

## 6. The reading

`experiments/softroam/moves-reading.ts`, with the probe battery in a file of its own; both frozen by hash before the first
scored run, with one Codex review.

- **A way of moving.** The battery is a fixed set of sense readings written before the first run. A network's profile is
  what it asks for (turn, go) on each. Cells whose profiles lie within a stated distance of each other are one way. To
  check that a profile is what the dish does, also print for each way how far its cells really climb each field. Where
  the two disagree, what the cells did is right, and say so.
- **Holds**: 10% of outer cells or more for 5,000 steps. **OURS**: the still way, and the way of the network written
  by hand to turn up the food slope, which is what the chase gene did; both are in the battery file. **Far**: beyond a
  stated distance from OURS and from every way that held earlier in that dish. So finding the way to food counts for
  nothing in the bar, though it is printed, and two ways taking turns count once.
- **The swap duel.** Take the kept dish from when the later way first held 10%. Of the cells of the later way only, give
  half, drawn at random, the network at the centre of the earlier way; everything else about them stays their own, and
  no other cell is touched. Copy errors off, 20,000 steps. Count the descendants of the two halves only: the half that
  kept its network must end with 60% of them or more. A sham swap (that half are given their own network again) must stay
  between 45 and 55%, or the duel says nothing. The same swap done in the earlier dish, with the later network given, is printed
  as a side reading: it says whether the later way is better anywhere or only an answer to its own dish.
- **Arms**: `armStill` (weights cannot change), `armNumb` (weights change, outputs not obeyed), `armDeaf` (nothing from
  outside the body is sensed; reported, not in the bar).
- **ALIVE**: 150 outer cells or more at every reading.
- **BLIND**: a fresh agent with no brief is given two unlabelled trail pictures of one seed at the same step, the dish
  and its `armNumb` twin, in random order. It is asked in which one the creatures go somewhere, and how the two differ,
  twice for each seed with different draws. It is right on a seed when both answers are right. Early against late would
  not do: those differ in how many cells there are, whatever the networks say.
- Side readings, nothing claimed: how many cells are joined, how many hold an inherited inner cell, and how far the split
  of work moved, since the jobs go on evolving as in `BODIES_WORLD`.

## 7. Stages

1. **A cell that turns.** Senses, turn and go. One film.
2. **A body that agrees with itself.** Signals between joined cells and the summed turn. The film to hope for is a body
   that swims as one thing where its single cells would circle.
3. **Only if 1 and 2 hold: when, not only where.** The network may say not now to dividing, to letting a daughter go, or
   to swallowing. It can never start an act the rules would not have allowed.

Ending C by three rejections cannot fire before stage 2 has had its run from founders on seeds 1 to 4.

## 8. Rules of the loop

- Before a mechanism: its own best-case sentence (something seen on the page), and the predicted reading written in the
  log before the run. A mechanism is a new rule or key. A dial is a number of an existing rule; dials do not count toward
  the three.
- Film first. The film and trail picture of a mechanism are on the lab page the same day, before any sweep of it.
- Codex reviews a rule before its screen and before its commit
  (`codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s read-only`).
- One day a mechanism. A mechanism past its day is stopped and counts as a rejection.
- A rule that is rejected stays in git, as a key that is absent by default or as a commit that takes it out.
- Runs go to `work-mac` (at most 9 workers); do not load this Mac.
- Log `runs/softroam/moves/log.jsonl`, state `runs/softroam/moves/state.json`, and a STATUS block printed each turn
  (turn, hours, stage, kept, rejected in a row, hashes same or not).
- Say "only an agent has watched" beside every result until the owner has.

## 9. Hand-back

`docs/moves-2026-12-26/RESULT.md`, one screen: which ending; what you see, in the words of the best-case sentence, and
how far short of it; the ways that arose, in order, by seed; the duel, sham and BLIND lines; what we wrote and what we did
not; limits (seen seeds 1 to 4 only, nothing confirmed, only an agent has watched); the films, trail pictures and lab
address. Do not say rung 4 is reached. A confirmation on seeds 13 and on needs the owner's yes, and only after they have
watched.
