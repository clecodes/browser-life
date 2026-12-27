# Longshot: one unbroken shot from founder to descendant

24 December 2026. First look only: seen seeds 1 to 4, and nobody but an agent has looked at it. The agent has seen the
stills, all eight strips and a few runs of frames from three films. It has not watched any film in motion.

The camera half works as a record: the chain is unbroken and the replay is exact. The half that needs the creature to
change works only in part. On all four seeds the followed line goes from a short stick to a longer stick with a motor
at its foot. That is a change you can see, but it is still a stick, and it is the same change on every seed. It is not
"plainly a different creature". The film itself is probably hard to watch: the surroundings are different in every
frame, and a birth looks like a cut even though nothing was cut.

**If this works completely, you will see** one continuous living body grow, fold and divide without a single cut until
it is plainly not the creature the film began with, and a person given shuffled stills from it will be able to put them
in order.

## The world

There is no new world and no new rule. The camera follows one line in the Parts world (`docs/parts-2026-12-16/`),
called the host below, with the start that world's split test uses: 60 founders, each a straight stick of 5 cells (program `<PPPP`), on a 64 by 64
field, for 45,000 steps. Copy errors stay on for the whole run.

In Parts a body is a declared thing: it has a number, a mother and an inherited program of letters that it grows from.
A mother buds a daughter and lives on. What a body ends up looking like is not declared: it comes from its program and
from what is in its way while it grows. Which line the film follows is a rule, not a choice: the largest body alive at
the end (lowest number on a tie), then back through its mothers to a founder.

Parts was chosen over Fold because every Parts body records its mother exactly, so the chain needs no guessing, and
because the Parts notes record lines that gain a motor. Fold's family lines are inferred from overlap, and its note found
no selection on shape.

The film is made in two passes. Pass one runs the world and writes down every birth and death. Pass two runs the same
seed again and saves only a small window around the followed body. Every body on the line gets the same number of
frames. At a birth the camera moves from mother to daughter over a few frames; no frame is left out. The film is
60 seconds, so with 62 to 83 bodies on a line each body is on screen for under a second. Colours are materials only:
pale for plain cells, yellow for motors, green for food on the ground, blue for drifting food.

What that looks like, from eight frames in a row across one birth on seed 3 and on its control: the followed body sits
steady in the middle, bright, and everything around it is dim and blurred. But one frame is about 20 steps of the world
(from 1 to about 100), so the food and the other bodies around it are different in every frame. In motion that will
strobe. At a birth the grown body in the middle is replaced by a single new cell a little off centre, and the mother
becomes one more dim shape nearby. Nothing was cut, but it reads as a cut.

## The checks

This idea has no mutant scan and no planted variant. These checks stand in their place. All passed on the Work Mac.

- **The chain is unbroken.** Each body on the line is the daughter of the one before, and is alive for the whole of its
  turn on screen. 62 to 83 bodies per line on seeds 1 to 4.
- **The second pass is the first pass.** A fingerprint is a short code worked out from the whole state of the world. The
  two passes gave the same fingerprint at all 91 checkpoints (every 500 steps) on every seed and arm.
- **Matter stays exact.** The host's own count was off by 0 at every step of both passes.
- **The host is untouched.** Seed 21 at step 30,000 gives 70 grown bodies, 23 with a motor and 47 without, as the Parts
  note records. A pinned short run matches on both machines.
- **A control film**, made the same way on the host's scramble arm. See below.

## What happened

| Seed | Arm | Bodies on the line | Last body (the founder is `<PPPP`, 5 cells) | Cells that differ from the founder | Same look as its mother | Different looks on the line | Stills ordered by machine (chance) | Side lines that ended |
|---|---|---|---|---|---|---|---|---|
| 1 | film | 83 | `M<PPPPPPPPPP`, 12 cells, 1 motor | 17 | 51 of 82 | 10 | 0.29 (0.23) | 761 of 773 |
| 1 | control | 75 | `MMP<PP.`, 6 cells, 2 motors | 9 | 3 of 74 | 46 | 0.31 (0.23) | 857 of 868 |
| 2 | film | 69 | `M<PPPPPPPP)`, 10 cells, 1 motor | 15 | 43 of 68 | 12 | 0.71 (0.23) | 1116 of 1122 |
| 2 | control | 75 | `MP<PPMPP`, 6 cells, 2 motors | 9 | 6 of 74 | 35 | 0.49 (0.23) | 1198 of 1211 |
| 3 | film | 62 | `M<PPPPP)PP)PP`, 11 cells, 1 motor | 16 | 30 of 61 | 11 | 0.75 (0.23) | 1198 of 1202 |
| 3 | control | 57 | `PM<PPPP)P`, 8 cells, 1 motor | 13 | 0 of 56 | 42 | 0.19 (0.23) | 1403 of 1412 |
| 4 | film | 73 | `M<(PP(PPPPP`, 9 cells, 1 motor | 14 | 41 of 72 | 12 | 0.68 (0.23) | 1181 of 1196 |
| 4 | control | 87 | `<PPM(PMP`, 6 cells, 2 motors | 5 | 13 of 86 | 29 | 0.18 (0.23) | 550 of 560 |

"Same look as its mother" compares each body with its mother at the moment each hands the camera on. "Stills ordered by
machine" takes the eight stills, spread evenly along the line, and lets a program that sees only the outlines look for
the smoothest order. 1 means it found the true order (forwards or backwards). Shuffled stills score about 0.23. A side
line is a daughter the camera did not follow, with all her descendants.

On the film arm the line changes in a few small steps. The program changed 4 to 9 times in 62 to 83 births. The stick
gets longer (5 cells to between 9 and 12) and gains one motor cell at its foot, with a plain cell beside it. The
program gains its motor letter at body 74 of 83 on seed 1, and at body 16, 22 and 22 on seeds 2, 3 and 4 (on seed 3 the
motor cell first shows one body later). So on seed 1 the film is about 49 seconds of a plain stick slowly getting
longer, and the motor comes in the last ten seconds. Many bodies look different from their mothers without any change
of program. The host's rules allow that: a body skips a cell when its way is blocked for long enough, and sheds its
newest cell when it cannot pay its upkeep. How much each rule contributes was not measured.

Nearly every side line dies out. That part of the idea shows as stated: the film follows the one branch that lasted.

![Seed 3, eight stills in true order](strip-seed-3.png)

Seed 3, the most orderly line. The founder is on the left.

![Seed 1, eight stills in true order](strip-seed-1.png)

Seed 1, the least orderly. Seven sticks, then the motor.

![Seed 3, founder beside last body](pair-seed-3.png)

The closing picture of the seed 3 film: the founder's outline beside the last body's.

## Is it real?

The control is the host's scramble arm. A daughter there keeps her mother's letters but gets them in a shuffled order. It
was filmed the same way, with the same line rule and the same length.

![Seed 3 control, eight stills in true order](strip-control-3.png)

The control line does not stay still. It changes more from birth to birth than the film arm does: 29 to 46 different
looks on a line against 10 to 12, and a daughter almost never looks like her mother. But the change goes nowhere. The
bodies stay small (6 to 8 cells at the end), bend this way and that, and the machine cannot order the stills on three of
four seeds (0.18, 0.19, 0.31, and 0.49 on seed 2). On the film arm the machine orders three of four (0.68, 0.71, 0.75)
and fails on seed 1 (0.29), where seven of the eight stills are plain sticks.

So the film method does not make an ordered story by itself. Where order is inherited, the line moves in small steps in
one direction. Where it is not, the line jumps about. Five things limit this:

- The line rule builds in growth. The line is picked because it ends in the largest body alive, and the founder has
  5 cells. So "the stick gets longer", and part of the ordering score, come from the rule and not only from the world.
  At the end the followed body has 9 to 12 cells where the average body in its world has 3.5 to 3.9. On the control it
  has 6 to 8 where the average is 2.6 to 3.3. The film worlds do hold somewhat larger bodies, but in both arms the
  followed body is two to three times the average.
- It is close to true by construction. The control reshuffles the program at every birth, so of course its looks jump.
- The control lines also gain motors, and sooner on three seeds (at body 4, 3 and 8 on seeds 1 to 3, and body 41 on
  seed 4). Several control bodies are a short hook with a motor at the foot, much like the film arm. So gaining a
  motor does not need inherited order. What the film arm has and the control has not is length (9 to 12 cells at the
  end against 6 to 8) and small steps.
- By eye the two sets of strips are not far apart. The film arm's bodies are longer and straighter. The agent
  expects a viewer to find the blind sort hard.
- The numbers describe one chosen line per world, the one that ends in the largest body. They say nothing about a
  typical line.

## What was wrong on the way

The Codex review (Sol 6.2, High) found five bugs, two risks and three notes. All were fixed before any run on seeds
1 to 4.

1. A watcher was handed the live world and could have changed it. It now gets a copy of the counts only.
2. The camera window could cut off a large body. The window is larger now, and a body that does not fit stops the run.
3. The summary mixed grown outlines with outlines at the end of a turn. Both ends are now read from one state.
4. The ordering score counted differences a viewer cannot see, and repeated stills on short lines. Outlines are now
   compared as they look, and stills are never repeated.
5. A line of 112 bodies made a film five frames too long. The frame budget now includes the closing picture.
6. The chain check accepted a handoff one state early, and a stale frame. Both are refused now.
7. The fingerprint left out the settings and the next body number. It covers them now.
8. The match with the Parts split test is the starting setup only. That test turns copy errors off at step 30,000 and
   this one does not.
9. Both arms pick their line by the same rule, but the readouts are about that chosen line only. "Copy errors" was
   renamed "program changes", because on the control a shuffle counts too.
10. Several tests checked less than their names said. They were made stricter.

The review's last line on the main question: with the watchers supplied, it found no change to the host's history.

Because the wrapper changed after the review, the checks ran again on the Work Mac at the start of the full job, and
passed. The screen was not run again: it reads only the host and the chain, and those results did not move.

The screen tried 4 settings, all run lengths (30,000, 45,000, 60,000 and 90,000 steps), on seeds 5 and 6 only. All four
were alive on both arms. The rule written before the screen was: the longest length whose line still fits the 60 second
film at 15 frames a body or more. That gave 45,000. Nothing was tuned on seeds 1 to 4, and steps 3 and 4 ran once.
Four jobs went to the Work Mac: checks, screen, full, control.

The brief asks for snapshots so a film can start from a saved state. This idea may not edit the host, so it replays from
the seed instead and proves the replay with fingerprints. During the day another builder added an optional setting and a
snapshot to the Parts kernel. The pinned runs still match, and seed 1 run here for 7,500 steps gives the fingerprint the
Work Mac recorded.

## Not shown

- Fresh seeds.
- Any person's eye. Nobody has watched a film, tried to order the stills, or tried to sort the blind strips.
- Whether the films can be watched at all. Each body is on screen for under a second, the surroundings change in every
  frame, and a birth looks like a cut. No frame rate, dimming or slower pace was tried to mend that.
- A longer shot. At 90,000 steps the lines on the screen seeds had 97 and 138 bodies, too many for 60 seconds.
- A host with more to show. Fold was not tried.
- A typical line. Only the line that ends in the largest body was followed.
- A control with no inheritance at all. The scramble arm still passes on the letters and the length.

## See it

`pnpm dev`, then `/longshot/` (dev only, not on the public site). It runs both passes in the browser, plays the shot,
and ends with the eight stills shuffled for you to put in order. There is a box for the control arm.

Tools are in `experiments/longshot/`: `look.ts` (one world, both passes, writes the frames), `checks.ts` (the checks
above), `screen.ts` (the run length), `table.ts` (the table above, from the raw files) and `film.mjs` (films, stills and
strips from saved frames).

The films are in `runs/ideas-2026-12-24/longshot/film/`: `seed-1.mp4` to `seed-4.mp4` and `control-seed-1.mp4` to
`control-seed-4.mp4`, 60 seconds each. Seed 3 has the most orderly line. On seed 1 the change comes late. The stills
are in
`runs/ideas-2026-12-24/longshot/stills/`, one folder per film: eight in true order, the same eight shuffled with the key
in its own file, and the closing picture. The eight unlabelled strips for the blind sort are in
`runs/ideas-2026-12-24/longshot/blind/`.
