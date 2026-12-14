# Round 8 · Stay: plan

Written before the panel, and revised once after its two reviews (the table near the end says what changed). [Selection](SELECT.md) · [what was looked at first](observe.md)

## The question

Bask makes wide eaters in every tank. Copies with mutation off keep them for 400 days in 6 of 8; living tanks keep them in none ([round 7](../07/RESULTS.md)). So something that changes by mutation costs the eaters their place. **Which inherited number is it, and in whom?**

This round adds no rule to the world. It uses the programme's instrument, a copy of a running tank with one thing changed, and the one thing is what may mutate.

## The world

Bask, exactly: no plants, no supplied food, the even split. The code is round 7's file with stops on mutation added ([model.ts](../../../../apps/lab/src/emergence/r08/model.ts)), and a test holds it to round 7's, body for body, when nothing is stopped.

- **A stop on a number.** A named inherited number is handed from parent to child unchanged. Every other number mutates as before.
- **Within a line.** Bodies carry a mark that children inherit. A stop on a number can be made to hold only in bodies with one mark.

Every chance draw in this world is keyed on the tick and the body, not drawn in sequence. So a stop does not shift anyone else's luck: until the first mutation a stop prevents, the copy and the unstopped tank are the same tank. After that they are two tanks.

## The panel

Eight fresh seeds, 801 to 808. Each seed's Bask tank is grown to day 150, with matter counted every day. On that day every body is marked: **the eaters' line** if its inherited numbers give a grown mouth too wide to hold a particle (a grown gape over 32), **the rest** otherwise. The mark says where a body's ancestor stood on day 150 and nothing about the body itself. Then nine copies are run to day 550.

| Arm | From day 151 |
|---|---|
| `live` | Everything mutates. This is the tank itself. |
| `stop` | Nothing mutates. Round 7's `half-frozen`. |
| `size` | Adult size does not mutate, in anyone. |
| `mouth` | The mouth does not mutate, in anyone. |
| `both` | Neither adult size nor mouth mutates. Pace, the mark for colour and the five steering weights still do. |
| `size-eaters` | Adult size does not mutate in the eaters' line. |
| `size-rest` | Adult size does not mutate in the rest. |
| `mouth-eaters` | The mouth does not mutate in the eaters' line. |
| `mouth-rest` | The mouth does not mutate in the rest. |

That is 72 tanks, each 150 days shared and 400 of its own. Every job grows its seed's tank again from the start and prints the tank's hash on day 150, which must be the same in all nine arms of a seed before any name is given. The owner's pace asks for few arms. These are nine copies of one tank a seed and the panel is about half an hour, so I have kept nine; `live` and `stop` also repeat round 7's contrast on seeds that have not been seen.

Days 151 to 550 are the days round 7 used, so its count carries over unchanged.

**The marking rule is a line drawn on a slope.** "Wide by inheritance" is read from two inherited numbers, the mouth and the adult size, and never from how large a body is at the moment: a mouth of 11 with an adult size of 24 falls in the rest, and a mouth of 10 with an adult size of 46 counts as wide. A body does not cross the line by growing. A descendant can cross it by a mutation of adult size alone, with the mouth it was handed. So each tank's line reports, for day 150, how each line splits by inherited mouth (11 or more) and by class of diet; and `mouth` does not hold the grown gape still, since adult size still moves it. Of the arms that let anything mutate, only `both` holds it.

**Whole lines were tried and dropped.** The first version of this plan stopped every number in one line. On development seeds 1 and 2 the stopped line had no bodies left on day 550, whichever line it was. A line that cannot change at all loses to one that can, and that says nothing about eating. A stop on one number in one line is a far smaller handicap, and it is the same handicap in both lines.

## What is measured

Each day, by line: bodies; bodies wide by inheritance; grown light-catchers, middle eaters and wide eaters (round 7's classes, read from the oil a body has itself kept, its own young left out); births; bodies starved; bodies swallowed, by the line of eater and eaten (a parent's own young included here, as deaths); oil kept by source; the median mouth and adult size. Each day, for the tank: the oil kept from bodies by eaters wide by inheritance and by others; the median grown gape of bodies wide by inheritance; how many living bodies not wide by inheritance are too narrow for a **yardstick mouth**, fit it, or are too wide for it, as they are that day; their median oil. Every 50 days: the mouths and adult sizes held in each line. Each window: newborns by size.

The yardstick mouth is the grown gape of the median body of the eaters' line on day 150. It is fixed for a seed and the same in all nine arms.

A development run showed something the rules state and I had not seen: a newborn light-catcher is at the very edge of the widest mouths or past it (half of an adult of 30 is 15 units, 39 wide; the grown gape of an eater of 36 with the widest mouth is 39; the yardstick on that seed was 38, and none of the newborns in the last window fit it in any arm). Round 7's tables agree: the median body a wide eater swallowed was 8 to 11 units. Wide eaters mostly take bodies that have burnt themselves down. So the yardstick is held against living bodies as they are, and newborns' sizes are kept beside it.

Each day the runner also checks that births, starvings and swallowings account for every body in each line, and stops if they do not.

## The counts

Over days 451 to 550:

- **A.** Ten wide eaters on every day (round 7's count 4). Reported for every tank with the fewest on any day, and with the fewest middle and wide eaters together.
- **B.** The share of all oil kept in the window that came from bodies other than the eater's own young, and the part of that kept by eaters wide by inheritance. Reported beside A, with the number of tanks at 5% or more. A needs B: a class can empty because a mouth slid one step under the line, with diets hardly changed.
- **C.** In each tank on day 550: the eaters' line as a share of all bodies; the share of that line still wide by inheritance; the share of the line's own kept oil in the window that came from light.
- **D.** The median over the window of living bodies too narrow for, fitting, and too wide for the yardstick mouth.

**Keeps and loses are judged seed by seed against `stop`.** Two of round 7's eight stopped copies lost their eaters with nothing able to change, and a seed like that says nothing about any other arm. Let the *standing seeds* be those where A holds in `stop`, and k their number. An arm **keeps** eaters if A holds in it in at least k − 1 of the standing seeds, and **loses** them if in at most a third of k, rounded down. With fewer than 5 standing seeds no arm is called either. The tables print each arm beside `stop` and beside `live`, tank by tank.

Cases fixed now. An empty tank fails A and has B of zero. A line with no bodies has a share of zero. A seed with no body wide by inheritance on day 150 has no yardstick and no eaters' line; it is reported and left out of every count.

## Forecasts

From round 7's censuses and two development seeds. Round 6 showed how little that is worth.

1. `stop` has A in at least 5 of 8 and `live` in at most 2. Round 7's contrast repeats.
2. `mouth` keeps eaters.
3. `mouth` has A in at least as many tanks as `size`.
4. `both` keeps eaters.
5. In `live` the eaters' line does not die out: it is a tenth or more of all bodies on day 550 in at least 5 of 8.
6. `mouth-eaters` has A in more tanks than `mouth-rest`: what costs the eaters their place is their own descendants' mouths.
7. `size-rest` has A in no more tanks than `size-eaters`. I hold this one loosely.

## What each outcome will be called

| Name | When |
|---|---|
| **The contrast repeats** | At least 5 standing seeds, and `live` loses. If it does not, no other name below is given, the two about the eaters' line in `live` included, and the round reports counts. |
| **Size is what moves** | `size` keeps and `mouth` loses. |
| **Mouth is what moves** | `mouth` keeps and `size` loses. |
| **Either stop is enough** | `size` and `mouth` both keep. |
| **Neither alone** | `size` and `mouth` both lose. With it: **the two together** if `both` keeps; **something else moves** if `both` loses. |
| **The rest outgrow the eaters** | `size` keeps, `size-rest` keeps and `size-eaters` loses. |
| **The eaters' own growth costs them** | `size` keeps, `size-eaters` keeps and `size-rest` loses. |
| **The eaters' line narrows its own mouths** | `mouth` keeps, `mouth-eaters` keeps and `mouth-rest` loses. |
| **The rest's mouths cost the eaters** | `mouth` keeps, `mouth-rest` keeps and `mouth-eaters` loses. |
| **The eaters' line turns to light** | In `live`, in at least 6 of 8: the eaters' line is a tenth or more of all bodies on day 550, under a tenth of it is wide by inheritance, and four fifths or more of the oil the line kept in the window came from light. |
| **The eaters' line dies out** | In `live`, in at least 6 of 8: the eaters' line has no bodies on day 550. |
| No name | Anything else. An arm that neither keeps nor loses gives no name to anything that needs it. Reported as counts. |

What a name does not say. Adult size also sets when a body divides and when it starves, and a mouth sets what light a body catches and what it shades. A stop that keeps eaters may do it through any of those. A stop on a number within one line still handicaps that line a little against the other. Count D cannot settle whose size matters either: bodies that fit a mouth are also the bodies that get eaten, so D falls where eaters do well. The names are screens on eight seeds, and the tank-by-tank table is the result.

## What each outcome points to for round 9

Stated now so that the answer cannot be bent to a favourite. These are where the council for round 9 starts, not orders: eight seeds are too few to commit a round.

- **Size, and the rest outgrow the eaters**: raise the top of the mouth's range, which an author set at 12 sixteenths (five council seats named this). A removal, not an addition. Not otherwise: an eater whose gape grows lets small prey slip out, so a wider mouth could make things worse if the eaters' own growth is the trouble.
- **Size, otherwise**: a cost that makes growing dear (lift that falls with size, or a ceiling on light for thick bodies).
- **Mouth**: a cost that makes a middle mouth worse than either end (sails that drag), or the `free` world's rule that a mouth costs no light, on fresh seeds.
- **Either, or the two together**: all of the above are candidates.
- **Something else moves, or no name**: the panel is pooled with round 7's eight seeds on the `stop` and `live` contrast. If the pooled contrast stands, Bask is kept and round 9's council is asked what else to stop. If it does not, whether to go back to Veer's world, where hunters lasted with mutation on, is put to the council as a choice about the programme.

## What the plan reviewers said, and what I did

[Opus](plan-opus.md) · [Sol](plan-sol.md)

| Reviewer | Point | What I did |
|---|---|---|
| Opus | The two arms by line name nothing | Replaced, with four arms that each name something (below) |
| Opus | Add a control: a random set of the rest, stopped | Not needed once whole lines are dropped; the development seeds already showed the stopped line dies whichever it is, and the plan says so |
| Sol | Replace the whole-line stop with a stop on adult size in one line | Done, for adult size and for mouth, in each line |
| Opus | The marking rule mixes mouth with adult size | Stated; day-150 cross-tabs by inherited mouth and by diet are printed; `mouth` is said not to hold the gape |
| Opus, Sol | Judge each seed against its own `stop`; 5 against 2 can be three paired wins | Keeps and loses are now counted among the standing seeds; the tank-by-tank table is printed |
| Opus | Round 9's commitments go further than the names; pool with round 7 before leaving Bask | Rewritten as where the council starts; raising the mouth's ceiling is tied to "size" and "the rest outgrow"; pooling added |
| Sol | Moving to Veer is a choice about the programme | Put to the council, not triggered by a count |
| Opus | Oil from bodies is counted by line, not by whether the eater is wide | Added |
| Sol | A stop also changes division, starvation, light and shade | Stated under what a name does not say |
| Sol | Report middle and wide eaters together beside A; each tank's fewest | Added |
| Sol | For D, report too large and too small; newborns apart from living bodies | Added: three counts for living bodies, and newborns by size each window |
| Sol | "Turns to light" needs light use by the line; "dies out" means no bodies | Both changed |
| Sol | Say what happens with an empty tank, a missing line, no yardstick | Added under the counts |
| Sol | Count matter daily before the fork; reconcile births and deaths; require every job and matching fork hashes before naming | All three done: the runner stops if bodies do not add up, and the tables give no name on a partial panel or a hash mismatch |
| Sol | Shared ids shift later draws once copies diverge | True and expected: after the first prevented mutation a copy is another tank. Stated under the world. |

## The code review before the freeze

[One pass by the Codex reviewer](prefreeze-sol.md): eleven findings, six of them blockers, none in the world. All fixed before the freeze.

| | Finding | Fix |
|---|---|---|
| 1 | The two names about the eaters' line in `live` could be given when the contrast had not repeated | They follow the same gate as every other name |
| 2 | A failed job's record was read as a tank; a partial panel could print "keeps" or "loses"; another seed could stand in for a panel seed | Failure records are set aside and counted as a fault; nothing is called unless the panel is whole; the seeds must be the panel's |
| 3 | Count B's part kept by wide eaters was worked out and not printed; an empty tank could have a B above zero | Printed; an empty tank has a B of zero |
| 4 | The table of who swallowed whom left out parents swallowing their own young, which the body count includes | Included; diets and the meal sizes still leave them out |
| 5 | A seed with no eaters' line still got rows in the tables of counts | It keeps its row for the fork day only, and its yardstick counts are marked as missing |
| 6 | Count C did not print the eaters' line as a share of all bodies | Printed, with zeros where the line is gone |
| 7 | Newborns of over 63 units were counted as 63 | Counted by their own size; the job stops if one passes 255 |
| 8 | A tank with nothing stopped hashed differently from round 7's | The stops are hashed only where one is set, and the test compares hashes |
| 9 | In an older world's `scramble` arm a stopped mouth could still change | A stopped mouth is not scrambled; a test |
| 10 | The test of "one tank until the first prevented mutation" compared births only | It compares bodies and particles after every tick before it, and births in order |
| 11 | The plan read as if a living body crossed the line by growing | Reworded: the line is read from inherited numbers, and a descendant crosses it by mutation |

## Checked before the freeze

- With nothing stopped, the file is round 7's body for body (a test).
- A stopped number is the parent's in every birth while other numbers change; within a line it is stopped only there; marks are inherited (tests).
- The first mutation a stop prevents: the child is the unstopped tank's child in every other number, and every earlier birth is the same (a test).
- Matter is counted every day in every arm. Twice the same job gives the same hash.
- A rehearsal of the whole pipeline on development seeds 1 and 2, with the tables made from it.
- One code review by the Codex reviewer, then the freeze. The panel runs once from that commit.

## Supplied, removed and added

Nothing is added to the world or taken from it. Added to the instrument: the stops. Still supplied in Bask: see [round 7's results](../07/RESULTS.md).

## Kept for later

The wildcard's transplant across time; lift that falls with size; sails that drag; a ceiling on light for thick bodies; a jaw grown from oil; the anatomy layer for round 10. Reasons in [the selection](SELECT.md).
