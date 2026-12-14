# Round 5 · Cling · what the gates found

Written before the panel. Development seeds 1 to 4 only. Everything here is from the code as frozen: corrected after each of Sol's three readings ([first](prefreeze-sol-1.md), [second](prefreeze-sol-2.md), [third](prefreeze-sol-3.md); what changed is listed in [the plan](PLAN.md#settled-while-building-before-the-panel)), and every check below run again after the last correction to the world. The planted tanks were first run under a looser hold rule that the plan did not state.

## Gate 1: with `hold` at 0 the world is Veer

Passed. `shadow` equals round 4's `veer` body for body over 6,000 ticks on seed 1, with `hold` mutating and doing nothing. Every arm with mutation off equals Veer for 6,000 ticks. Tests: `apps/lab/test/emergence-r05.test.ts` (17 pass). The tests of rounds 1 to 4 pass too (53).

## Gate 2: ledgers, replay, fork

Passed in every arm: matter and energy exact on every tick of a 20-day run with holds forming, a second run gives the same hash, and an unsalted fork taken at day 10 ends where its parent does ([ledger.jsonl](checks/ledger.jsonl), made by [ledger.ts](checks/ledger.ts)). A tank drawn in the browser has the same hash as the same tank run headless ([hash.ts](checks/hash.ts); `cling` and `weed`, seed 1, six days).

## Gate 3: can a planted line of holders live at all?

Passed. Half of the 160 founders were given a `hold` and a mouth, half were ordinary, and nothing inherited could change. 50 days. Rows: [planted.jsonl](checks/planted.jsonl), made by [planted.ts](checks/planted.ts).

| Arm | Planted mouth | Planted `hold` | Tanks (of 4) with the planted line alive at day 50 | With the ordinary line alive | With both | Planted line's oil from mouthfuls |
|---|---|---|---|---|---|---|
| `cling` | 8 | 2, 4, 8 | 4, 4, 4 | 4, 4, 4 | 4, 4, 4 | 49% to 83% |
| `cling` | 11 (the founders') | 2, 4, 8 | 2, 3, 4 | 2, 1, 2 | 0, 0, 2 | 2% to 44% |
| `any` | 8 | 2, 4, 8 | 4, 3, 4 | 3, 3, 4 | 3, 3, 4 | 51% to 82% |
| `any` | 11 | 2, 4, 8 | 4, 4, 3 | 2, 3, 2 | 2, 3, 2 | 47% to 82% |

So the living is there under these rules, and the panel is not cut.

**What the planted tanks showed that the panel must not be read past.**

- **Where `hold` does nothing, one line takes the whole tank.** In `shadow` (8 tanks: the founders' mouth, and a mouth of 8), in `nip` (4) and in `ride` (4), one of the two lines was gone by day 50 in every tank. In `shadow` with the founders' mouth the two lines are the same body, and the planted one was the only one left at day 50 in 3 of 4. A new tank passes through a narrow start, and one line comes out of it. So "the planted holders replaced the ordinary line" is not evidence that holding pays. The panel's comparison with `shadow` on the same seed is the test.
- **Where planted bodies live mostly on mouthfuls, both lines were still there at day 50**: 12 of 12 `cling` tanks with a mouth of 8, and 17 of 24 `any` tanks, against none of the 16 above. Four seeds, inheritance frozen, 50 days.
- **A hold of 8 never lets go, and it kills.** In the four `cling` tanks planted with `hold` 8 and a mouth of 8, over 50 days: of 3,589 followed hosts, 3,375 (94%) were dead a day later, against 1,346 (38%) of the unheld bodies paired with them. Between 9,300 and 10,200 bodies died of mouthfuls in each tank of 160 to 290. No hold ended by letting go; 84% ended with the host bitten to death, 8% with it swallowed by something else, 6% with the holder dying.
- **Planted biters bit each other as much as anyone.** Of the oil that small-mouthed biters tore in those four tanks, 44% came from other biters, 19% from non-biters, 4% from mixed feeders and 33% from bodies not yet classed. Oil passed between biters is counted as kept from mouthfuls, so "biter" does not mean "lives off the other line". The panel records who is bitten for this reason.
- **Two `any` tanks of 24 were empty by day 50.**

## The measure, checked on tanks known to do the thing

Passed. `analyze.ts --planted` on [measure.jsonl](checks/measure.jsonl), days 11 to 50, P's two conditions (10 biters and 10 non-biters among small mouths every day; 20 classed children of each, three quarters taking the parent's class).

| Tank | Biters, fewest on a day | Non-biters, fewest | Children of biters that were biters | Of non-biters | Both conditions |
|---|---|---|---|---|---|
| `cling`, planted `hold` 8, mouth 8, seed 1 | 15 | 71 | 94% of 3,182 | 98% of 2,707 | met |
| seed 2 | 16 | 67 | 94% of 3,037 | 99% of 2,634 | met |
| seed 3 | 18 | 52 | 94% of 3,502 | 98% of 2,852 | met |
| seed 4 | 13 | 52 | 93% of 3,275 | 98% of 2,616 | met |
| The same four tanks with every `hold` at 0 | 0 | 95 to 133 | none | 100% | not met, in all four |
| `cling`, planted `hold` 4, founders' mouth, seed 1 | 0 | 73 | 0 of 3 | 92% of 1,922 | not met |

The measure finds the class where it was planted, finds none where nobody can hold, and does not call a tank of occasional biters a class.

## Gate 5: rehearsal

The whole panel and analysis ran on seeds 1 to 4 at reduced size (median generation 20, limit day 150, short arms to day 60): [tables](checks/rehearsal-tables.md). The analysis was then made to say each thing it can say, from that file copied out to twelve seeds with rows overwritten: [selftest.ts](checks/selftest.ts), 35 checks, all as the plan says. Among them: a tie is a tie, a host share of exactly three quarters counts, a tank that timed out stays in every count, and a file that is short, doubled, mixed or from two sources is refused.

The runner's count of first holds, which Sol's third reading found short, was checked against a count made another way ([first.ts](checks/first.ts)): equal in a `cling` and an `any` planted tank over 12 days.

**Timed to generation 500**, one tank of each kind on seed 1. Both runs were started before the corrections that followed Sol's second reading, so they are timings and nothing else.

| Tank | Day the median generation reached 500 | Generation at day 400 | One core's time |
|---|---|---|---|
| `shadow` | 1,743 | 153 | about 9 minutes |
| `cling` | 1,626 | 148 | about 22 minutes |

The limit is day 2,400, so both got there with room, and the limit stays where the plan put it. A slower tank may still not reach it; the plan's failure condition covers that. The whole panel comes to about 17 hours of one core, spread over 8, on a machine other work is using. All seven arms are run: nothing is dropped.

The 64 planted tanks were run once more after the very last correction (a dead host's count of holders, which nothing reads) and came out line for line the same as the rows kept here.

## Gate 6: Sol's readings

Three passes, the most the plan allows: 20 blockers, then 6, then 1. Every finding was taken. The one blocker of the third pass was in a table that is read and not scored (first holds by class). It and the pass's four smaller findings were fixed after the pass, so **those five fixes have not been read by Sol**: they are covered by the tests, the rehearsal, the self-test and the count above, all run after them.

