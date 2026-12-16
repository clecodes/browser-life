# Round 10 · Kin: plan

Written on 14 December 2026, before the panel. [Selection](SELECT.md) · [what I looked at first](observe.md)

## The question

Are the hunters of Veer's world made by the tank, or given to it by its founders?

Every tank since round 3 has started from founders with a mouth of 11 sixteenths of their width. By the model's own tables a founder of that kind that has grown to 13 units can swallow a starving one. On two development seeds such tanks have ten hunters by day 2 or 3. Founders with a mouth of 9 cannot swallow one another at any size.

## What is known, and how little the question can mean

Two development seeds, not a panel ([observe.md](observe.md)):

- With mutation off, founders with a mouth of 9 live for 600 days as about 300 sippers and nobody is ever swallowed.
- With mutation on, ten hunters by day 116 and day 44. From about day 200 the tank reads like Veer's.
- Every mouth ends at 12, the top of the range I allowed. Hunters and sippers differ in the size at which they divide (32 to 40 against 20).
- A tank of the sippers' genome alone has 2 to 10 hunters by diet. A tank of the hunters' genome alone never divides.

So I expect "made", and I say now how small that would be. Nothing in this world charges for a wide mouth. From 9 to the place my own founders started is two steps of one number, and four council seats said so. If the panel comes out as the look did, the page will say: **the tank makes its hunters from founders who cannot hunt. Every founder had the same inherited numbers, so a hunter there can only have come by mutation.** It will add what the last day's medians show and no count tests: that mouths end at the top of the range we allowed in hunters and sippers alike, and that hunters divide at about twice the sippers' size. It will not say the tank invented hunting, that the mouth widened because hunting paid, or that there are two sizes with nothing between.

The arm that could make it mean more, or less, is the one with the mouth held at 9.

## No rule changes

The world is round 9's `veer` arm: plants, one size of particle, no light-catching, a lift of 16 for every body. The model file is round 9's, re-exported. What changes is the founders, which are an option of the model, and one stop on mutation that round 8 built.

## Arms

Eight fresh seeds, 1001 to 1008. 160 founders in every tank, placed as before, each starting with 10 units of oil.

| Arm | Founders' mouth | Mutation | Copy with mutation off, taken on day 300 |
|---|---|---|---|
| `usual` | 11 | on | yes |
| `narrow` | 9 | on | yes |
| `locked` | 9 | on, except that the mouth never mutates | yes |
| `still` | 9 | off from the first tick | it is its own copy |

Every tank runs to day 550. The window is days 451 to 550. That is 56 runs.

`locked` uses round 8's stop: the draw for the mouth is still made, and its result is not used. So `narrow` and `locked` on one seed have the same luck until the first birth at which a mouth would have changed.

## Measures

A grown body is one that has divided. Its way of living is read from the oil it has kept in its own life, leaving out its own young, once it has kept 8 units: a **hunter** has a fifth or more from bodies that were not its own young; a **sipper** more than four fifths from particles and scraps. These are round 9's readings, unchanged. With no light in the world the two are complements, so every such body is one or the other.

- **Q**: ten hunters and ten sippers on every day of the window, in the tank and in its copy. For `still`, in the tank.
- **H**: ten hunters on every day of the window, in the tank and in its copy. Reported beside Q, and beside the same count in the living tank alone, so that a tank that lost its hunters can be told from one that lost its sippers or failed only in the copy. The fewest hunters and sippers of the window are printed for every tank and every copy.
- **Swallowed**: every body swallowed over the whole run, a parent's own young included. For `still` this must be zero.
- **The swallowing rate**: bodies swallowed that were not the eater's own young, per hundred body-days of the window, in the living tank. This does not depend on how a diet is read.
- Reported, and not counts: the first day on which a body not the eater's young was swallowed; the first day with ten hunters (noisy early, because a young body that swallows one starving neighbour counts); the median mouth and the median dividing size of hunters and of sippers on the last day; bodies with each mouth on the last day; the share of kept oil that came from bodies not the eater's own young (what parents kept from their own young is left out of both the part and the whole), and such bodies swallowed per hundred body-days, over the window; how many founders' lines the last day's bodies and hunters descend from.
- **Parentage**: for every body, its parent's way of living at the moment the parent bore it. On the last day: of the hunters whose parent was a hunter or a sipper then, the share whose parent was a hunter; and the same share of the sippers. Read in the copy with mutation off, where a child is an exact copy of its parent, and printed for the tank as well. This is the kind-or-stage measure the wildcard seat asked for.
- Reported, not counted: the share of hunters and of sippers over the window whose inherited mouth and dividing size leave them a gape too wide to hold a particle when grown. A body like that can only grow by swallowing bodies, so its being a hunter by diet is close to a restatement.
- **Size alone**: over the window, the share of grown hunters holding 20 units of oil or more, and the share of grown sippers holding less than 20. A body is drawn at a length set by its oil, so this says how well a viewer could sort the two by size with no colour and no ring. The line at 20 is set now, from the development seeds' dividing sizes.

## Names, fixed now

A difference between arms is read only at three tanks or more, as since round 8. Every name needs a whole panel: every arm on every seed, tank and copy where there is one, from one clean commit.

| Name | Given when |
|---|---|
| The instrument holds | In `still`, no body is ever swallowed in 8 of 8 tanks, and every tank has ten sippers on every day of the window. **If this fails, nothing else is named**: the founders were not what the table says |
| Made | Q in at least 5 of 8 `narrow` tanks, and no more than 2 below `usual` |
| Made without the mouth | Q in at least 5 of 8 `locked` tanks |
| The mouth is needed | "Made", and Q in at most 2 of 8 `locked` tanks, and the swallowing rate in `locked` under half of `narrow`'s on at least 6 of 8 seeds |
| Given, not made | Q in at most 2 of 8 `narrow` tanks and at most 2 of 8 `locked` tanks, and in at least 5 of 8 `usual` tanks |
| The founders cost the tank its hunters | Q in `narrow` at least 3 below `usual`, whatever else |
| A hunter is a kind | In at least 6 `narrow` seeds, read in the copy on the last day: four fifths or more of the hunters had a hunter for a parent, and one fifth or fewer of the sippers did. Read only in seeds with H whose copy has hunters and sippers of known parentage; if fewer than 6 such, not called |
| A hunter is a stage of life | In at least 6 `narrow` seeds with H whose copy has hunters of known parentage, fewer than half of those hunters had a hunter for a parent. If fewer than 6 such, not called |

Shares between those two lines leave kind or stage unsettled, and the write-up says so.

If `usual` has Q in fewer than 5, the write-up says the reference did not hold on these seeds, and "given" cannot be named.

## What the page will say, fixed now

- **Made, and the mouth is needed** (what I expect): the sentences in bold above. The page opens on `narrow`.
- **Made, and made without the mouth**: "the tank makes hunters from founders who cannot hunt, and can do it with the mouth held where they started". Everything else a body inherits stays free in that arm, so the page does not say by what. The page opens on `narrow`.
- **Made, with the mouth not settled**: the sentences in bold, and "whether it could be done with the mouth held still is not settled by eight tanks". The page opens on `narrow`.
- **Given, not made**: "the hunters were the founders' own. Tanks that start without them kept hunters in N of 8", with the count. The page opens on `usual`, and says so first.
- **Anything between**: the counts, and "not settled by eight tanks". The page opens on `usual`.

The tank the page opens on is the lowest-numbered seed of that arm that has Q, from day 1, with no rings. If no seed of the arm has Q, the lowest-numbered seed. The arm and seed are written into the page after the tables name them; until then the page opens on `narrow`, seed 1.

## Forecasts

1. Q in at least 5 of 8 `usual` tanks. (Round 9 had 6 of 8 on other seeds.)
2. Q in at least 5 of 8 `narrow` tanks, and no more than 2 below `usual`.
3. Q in at most 2 of 8 `locked` tanks, and swallowing there under half of `narrow`'s on at least 6 of 8 seeds. By the model's tables a body with a mouth of 9 holds a particle until it holds 50 units and cannot swallow even a starving 4-unit body until it holds 23. No dividing size lets a body with a mouth of 9 swallow another with its own inherited numbers, so a hunter there has to come from a line that divides large swallowing a line that divides small. I expect large bodies that sip and sometimes swallow a small neighbour, and fewer than ten hunters.
4. "A hunter is a kind" is met.
5. Size alone sorts at least four fifths of hunters and four fifths of sippers in at least 6 of 8 `narrow` tanks with H.

Expected from the development seeds, so written down as checks and not as forecasts (both reviewers pointed this out): in `still`, at least 100 sippers on every day of the window in every tank; in `narrow`, a median mouth of 11 or more on the last day in at least 6 of 8 tanks (a median can be 11.5); no tank and no copy empty at day 550.

## What would change the page

Given above. Besides: if `still` shows a swallow, the round stops and the table of who can swallow whom is wrong. If `locked` passes, the next programme's first question changes from "what does a mouth cost" to "what does size cost".

## Through the glass, after the panel

- Frames of one seed in each arm at day 500, plain and with rings, and a recording of `narrow` across the days in which its first hunters appear.
- **A uniform tank must look uniform**: the `still` frame, in which every body has one genome and one way of living.
- **A blind sort**: a reader with eyes who has seen none of this is given one unringed frame of a `narrow` tank and asked to mark the hunters. Scored against the ringed frame of the same tick. One frame, one reader: a look, not a count.

## Limits, known before the panel

- Eight seeds, 550 days. Round 4 ran this world for 1,200.
- "Made" from a mouth of 9 is two or three steps of one inherited number and a doubling of another. It is the weakest form of the claim, and the plan says so before the panel.
- The top of the mouth's range, 12, is mine, and every living tank on the development seeds ends there. The panel does not move it.
- The reading of a hunter by diet lets a few sippers count: a tank of one sipper genome showed 2 to 10. Ten is the bar, so the bar itself sits near that noise, and `still` does nothing about it: with a mouth of 9 its zero is arithmetic.
- `still` is a check of the instrument and of the page's second tank, not a control with a chance of surprising. It runs on eight seeds because it is cheap and because how many sippers such a tank holds is not known beyond two seeds.
- Q can fail for a reason other than hunters: a dip in sippers, one bad day, or the copy alone. The table prints each tank's and each copy's fewest hunters and sippers so that the reason can be read.
- Parentage is read on the bodies alive on the last day. A body's parent's way of living at its birth and its own on the last day both follow from inherited numbers, which is the claim; they also both follow from where in the tank a line lives, which the measure cannot separate.
- The table of who can swallow whom is arithmetic on widths. The water also has reach, handling time and chance in it. `still` is the check that the arithmetic is the water's.
- `locked` holds one number still for the whole run. It cannot say what would happen if the mouth could only narrow.
- No arm frees only the mouth (the skeptic's arm), by the owner's limit on arms.

## What the plan review changed

[Opus](plan-opus.md) and [Sol](plan-sol.md) read the plan before any code was frozen. Taken:

- **"The mouth is needed" could have been earned by the reading of diet and not by the mouth** (Opus). In `locked` a large body still takes particles, so one that swallows neighbours can stay under a fifth and never count as a hunter. The name now also needs the swallowing rate in `locked` to be under half of `narrow`'s on 6 of 8 seeds, which does not depend on any reading of diet.
- **"Made" is tied to the reference arm** (Opus): no more than 2 below `usual`.
- **"A hunter is a kind" was close to circular** (both). A body whose grown gape cannot hold a particle can only become a hunter by diet. The name now rests on parentage read in the copy with mutation off: who a hunter's parent was. The old measure is still printed and is not counted.
- **"Mixed" cannot occur in this world** (Sol): without light the two readings are complements. Taken out of the forecast, where I had expected mixed bodies.
- **The living tank's own hunter count is printed beside H and Q**, with every branch's fewest hunters and sippers (Sol), so a lost hunter can be told from a lost sipper or a failed copy.
- **The gate on `still` counts every swallow**, a parent's own young included (Sol).
- **Three forecasts were already decided by the development seeds** (both) and are now listed as checks.
- **The expected sentence claimed more than the counts** (Opus): "by widening the mouth" and "a second size" are medians on the last day, with no count behind them and no test that the mouth moved because hunting paid. The sentence now claims only that hunters arise from founders of one genome who cannot hunt, which can only be by mutation. Opus called that part sound and asked that the page say it.
- A number in my rationale was wrong: a mouth of 9 holds a particle to 50 units, not 44 (Sol).

Not taken: running `still` on one seed only (both). It stays at eight for the reason given under limits.

## What the code review changed

One [Sol pass](prefreeze-sol.md) before the freeze. It found seven things it called blockers and eight notes. All seven are fixed, and the notes that bear on the tables or the page:

1. **A damaged panel file could still be given names.** An extra line, a count that is not a whole number, a made-up day length, or a swallow count of 1 and −1 that sums to nothing would all have passed. The tables script now wants exactly the planned 56 lines, whole and non-negative counts, the model's own day length, and parts of a day that do not exceed the day's whole.
2. **Any 40 hex digits passed as a commit.** The script is now given the frozen commit by hand (`--source`) and names nothing unless every line carries it.
3. **A forecast could have said a name was met after the gate on `still` had failed.** No forecast is read unless the instrument holds.
4. **"A stage of life" needed sippers of known parentage though its line reads hunters only.** The two names now say which seeds each is read in, in this plan and in the code.
5. **The check on the mouth said "11 or 12" and counted 11.5.** It now says 11 or more.
6. **Two things the plan promised were not printed**: every tank's total of all swallows, and mouths below 10 apart from each other. Both are printed.
7. **Rounding could make a printed number disagree with its verdict.** Shares are printed to a tenth of a percent and rates to a hundredth, and the seeds that meet each line are listed, worked out on the unrounded numbers.

From the notes: the parentage table says that a body born before the fork keeps the parent it had; "no tank empty" now covers copies; the list of seeds where one arm has Q and another does not leaves out seeds with a missing line; the page has the `locked` tank, so it can be looked at; the page's chart and its list of firsts now name the same day; the ring's key says what no ring means; two sentences the page was to say claimed more than their counts and are reworded above; and the three tanks the tests start are now the panel's own, from one shared file, with the tests made to fail when what their names say fails.

## After the panel

Added on 14 December 2026, after the tables. Nothing above this line was changed after the freeze.

- **The page's second sentence was amended.** Before the panel I fixed that the page would add "that mouths end at the top of the range we allowed in hunters and sippers alike". On the last day the hunters' median mouth is 12 in all eight `narrow` tanks, the sippers' is 11 in six and 12 in two, and the whole tank's median is 11 in five. The page now says: the hunters' mouths are at the top of the range we allowed, and most other mouths are at the top or one step under it. The other half, that hunters divide at about twice the sippers' size, stands (1.7 to 3 times).
- **The page opens on `narrow`, tank 1001**, the lowest-numbered seed of that arm with Q, by the rule above.
- **The blind sort was run twice**, once in colour and once with the colour removed, because body colour is drawn from the same record that decides a ring. [The record](blind.md).
- **One check was added after the panel**: that the page's tank is the panel's tank, day by day, on the opening seed ([same-tank.mjs](same-tank.mjs)).
- No fork was run. The mirror arm (founders at 9, only the mouth free to change) is the first thing owed, and it is in the [proposal for the next programme](../../NEXT.md).
