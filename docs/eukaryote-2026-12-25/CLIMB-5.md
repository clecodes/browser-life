# Climb 5: livings made of inherited steps. Ending B, partly

26 December 2026. Brief: [PROMPT-5.md](PROMPT-5.md). Every prediction and every result: [PRINCIPLES-5.md](PRINCIPLES-5.md). Log: `runs/softroam/eukaryote/climb5/log.jsonl`.
Seeds 1 to 4 only, all of them seen. **Only an agent has watched these worlds.**

## Which ending

**B, partly.** The best world is `BROOK_WORLD` (`apps/lab/src/softroam/inner.ts`). In its reading (four seeds, five arms, 360,000 steps, every dish ALIVE, matter residual 0):

| the bar | asks for | | what came |
|---|---|---|---|
| 1. a chain not on the LIST holds at the end, and still with copy errors off | 3 seeds | **yes** | on 1, 2, 3 and 4 |
| 2. chains pushed under by later ones, twice or more | 2 seeds | **no** | on none; one push each on 2 and 3 |
| 3. the four seeds do not all end with the same chains | | yes | 2 ends with one chain, 1, 3 and 4 with the same two |
| 4. with steps that cannot change, 1 and 2 both fail | | yes | no chain held on any seed |

What is missing is what you asked for most: chains that go on replacing each other. Two mechanisms were aimed at that, `choke` and `tide`. Each has its own printed reading with all five arms, and neither brought it. With `skin` before them that is three
rejections in a row, so the condition for ending C is met as well. B says more of what there is.

**Words.** A *chain* is three cells or more in a row, each taking in what the one before lets out, counted from matter that moved: of the cells whose main leaving is a cell's main food, the one that gave it most, 20 units or more in 1,000 steps. It is a kind of chain and not the same three cells followed. It *holds* when over ten counts (10,000 steps) 5% of all living cells or more are in it on average, and in five of the
counts or more. It is *pushed under* when it stays under 5% for 20,000 steps, and through the later 10,000 of them under half its best, while a chain that first held later and works by another step holds, and ends 2.5% of all cells or more above what it had when the other was at its most. Where this note says "no chain" it means that none *held*; small ones, under 5%, are nearly always there.

## What you see

A dish of identical cells that live on light and let out sap. Within the first thousand or two some live on the sap and a few on what those let out, so there are chains of three from the start, but small ones. The first to hold does so at 12,000 to 17,000 steps, by way of the ground. Later one spreads in which the third
cell is joined to the second in one body. It is there in small numbers early (5,000 to 29,000 steps), first holds at 162,000 to 272,000, and holds at the end on all four seeds; on seeds 1 and 3 it slipped under 5% for a while in between.

![The best dish, seed 2 at 360,000 steps, and its chains](climb5-brook-seed2.png)

- Picture: `docs/eukaryote-2026-12-25/climb5-brook-seed2.png`
- Lab address that opens on it: `/softroam/#start=inner&from=brook&seed=2`. To watch it from the first cells: `/softroam/#start=inner&from=brook-first&seed=2`.

## Which chains, and in what order

Six forms by grade: light lifts spent matter (0); nectar is 5, sap 4, flesh 3, pulp 2, dust 1. "gr" is by way of the ground, "to" is joined to it. So light>4 gr 4>3 to 3>2 reads: light to sap; sap off the ground to flesh; joined to that cell, flesh to pulp.
`BROOK_WORLD`, the step at which each first held, and its share at the end:

| seed | first | then | last | pushed under |
|---|---|---|---|---|
| 1 | light>4 gr 4>3 gr **3>2**, 12,000; 7.0% | light>4 gr 4>3 gr **3>1**, 56,000; 1.9% | light>4 gr 4>3 **to** 3>2, 265,000; 7.8% | none |
| 2 | ... gr **3>1**, 13,000; 0.5% | ... gr **3>2**, 15,000; 2.5% | ... **to** 3>2, 169,000; 14.5% | ... gr 3>1 by ... gr 3>2, at 85,000 |
| 3 | ... gr **3>1**, 14,000; 0.3% | ... gr **3>2**, 20,000; 7.1% | ... **to** 3>2, 162,000; 6.8% | ... gr 3>1 by ... gr 3>2, at 32,000 |
| 4 | ... gr **3>2**, 17,000; 7.0% | | ... **to** 3>2, 272,000; 7.8% | none |

With all copy errors off for 30,000 steps more the last one still holds: 10.0, 17.8, 6.1 and 7.7%.

**How new is it?** Only a little. The LIST was written by me and by Codex before the first scored run and frozen by hash. The two chains over open ground are on it. The last one, light>4 gr 4>3 to 3>2, is on neither half. But its three steps are on the LIST, and so are the same
steps sitting ground and ground, joined and ground, and joined and joined. Nobody wrote down ground and then joined. So what is unlisted is how the cells sit, not what they do. No chain of four cells held anywhere.

## The arms

- **Steps cannot change** (`armRecipe`): no chain on any seed.
- **Every form reaches alike** (`armReach`): no chain on any seed. So how differently the forms fade matters: without it there is none.
- **Nothing passes along a bond** (`armNoFlow`): only the two chains over open ground.
- **No trade between a cell and the cells inside it** (`armNoTrade`): the listed chains over open ground, light>4 to 4>3 gr 3>2 on seeds 3 and 4, and no unlisted one that holds.
- One cell does it all: no, on every seed and in every arm (0.0% of the matter handled).

## What we wrote and what we did not

We wrote: that a cell inherits two recipes of steps and a bit in its growth plan that says which one a daughter works by; the forms and their grades, what each step yields, how fast each form fades, every single step a cell can inherit, light, the current, movement, bonds, swallowing, digestion and the shelter rule, and the feeding rules below.
We did not write: which steps a line of cells ends up with, who takes up what whom lets out, and how they sit.

Rules added, each for every cell and form alike; no rule reads or pays a chain, a partner or an arrangement:

| rule | what it does | result, seeds 1 to 4 | |
|---|---|---|---|
| `mouth`, `half`, `stir` | an outer cell takes up what lies under the whole of it and not only under its middle; a step is faster where its form is plentiful; a current carries what lies on the ground, up to 4 tiles a step | no chain with the first, nor with the first two; with all three a chain held on all four | kept |
| `gut` | a step works on two or four units at a time, and a cell keeps smaller amounts until there are enough | more chains held; reading: bars 1 and 2 not met | kept |
| `dense` | a unit inside a cell counts nine times toward how fast a step goes | kept at first; reading with a faster current: unlisted chain on seeds 3 and 4 only. Without it, on all four | taken out of the best world |
| `skin` (`0e641e72`) | an inherited number holds back what is bound for the ground | unlisted chain at the end on no seed | rejected |
| `choke` (`917b91df`) | a step slows as the form it makes piles up in reach, whoever made it; light asks for less; what is spent slows nothing | reading (`choke-reading.txt`): in the world itself no push on any seed, and no seed with an unlisted chain both at the end and with errors off; bars 1 and 2 not met | rejected |
| `tide` (`98526f13`) | the current's strength (the most it moves matter in a step) sinks from 8 tiles to 2 and rises again, once in 180,000 steps, the same on every seed | reading (`tide-reading.txt`): in the world itself one push each on seeds 1 and 3, and no unlisted chain at the end; bars 1 and 2 not met | rejected |

The rejected rules are in git and still in the kernel as keys that are absent by default; their worlds can be begun on the page.

## What the core idea turned out to be

Matter with grades and inherited steps does give livings that feed each other with no partner required, and dishes that stay alive. My reading, which the arms fit but do not prove, is that a leaving that lies about long enough opens a place for somebody.
The same thing would set the limit. Under the frozen table only two livings were seen to last in third place, 3>1 and 3>2. One cell in ten made by hand to live a step further down (2>0, 2>1, 1>0), in grown dishes of `SWIFT_WORLD`'s settings and of `SKIN_WORLD`, was gone within 4,000 and 6,000 steps on every seed, beside
controls that lived. It was not tried in `BROOK_WORLD`, nor at other numbers, nor as a second step beside a cell's own. In `BROOK_WORLD` no chain with a new step first held after 56,000 steps, only new ways of sitting, and the reading asks for a pusher with another step. (In `GUT_WORLD` three seeds were later, at 77,000, 147,000 and 228,000.) So there is little left that could replace anything.

`tide` tests that reason in part: when the current swings, 3>1 and 3>2 swap the lead on all four seeds. They take turns. New ways of sitting still came (on seed 1 one of them pushed an older chain under), no new step did. **A looser bar 2 would have passed a milder tide.** If a chain could be pushed out by one that had held before
it, `ebb` 3 (a dial, one screen) would have two pushes each on seeds 2 and 3; `ebb` 2 still would not, and at `ebb` 3 bar 1 holds on seed 2 only. That is two old livings swapping to a beat we wrote, and the frozen reading does not count it.

What a next climb would need, as a guess: forms that are not a short ladder we wrote, so that a new step can open a place that was not there before. Here the places are as many as the table has.

## Side readings, nothing claimed

- **Rung 5, seeds ending differently:** the sets differ, by one chain. All four seeds end with the same unlisted chain, so the dishes are more alike than different.
- **Rung 6, still going:** the last arrivals were at 265,000, 169,000, 162,000 and 272,000 steps. After them nothing new held.
- **Bodies:** 76.1 to 82.7% of outer cells are joined at the end. Cells holding an inherited inner cell: 0.0%, where the kept world of climb 4 had 11.2 to 14.2% at 240,000 steps.
- **`choke` makes another kind of dish.** At the end 43 to 54% of all cells live inside others, most of them by their recipes light catchers in cells that take sap, and 7.7 to 18.9% of outer cells hold an inner line that has gone through five divisions of its host or more. No rule
  names a host or a guest. But it owes nothing to new steps: with steps that cannot change it is more, 66.5 to 68.1% inside and 22.2 to 30.9% with such a line. It fails this bar; it may still be worth your eye: `/softroam/#start=inner&from=choke&seed=3`.

## Limits

- All of this is on seeds 1 to 4, where every setting was tuned. `BROOK_WORLD` is `GUT_WORLD` with one dial turned (the current up to 8 tiles a step in place of 4), picked from several settings because it did best on these same seeds. Nothing is confirmed.
- The bar was not met, so nothing here says rung 4 is reached.
- Who made a unit of matter is a draw where several could have; shares are by those draws.
- A confirmation on seeds 13 and on needs your yes. I would not ask for it before you have watched and found it interesting.
