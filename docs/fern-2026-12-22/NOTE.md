# Rich side, thin side: does Fern grow two kinds? (22 December 2026)

**No. The place makes the form.** One spore grows as a tight cushion ringed with spots where food is rich and as a comb of
short fingers where it is thin, even when it never mutates. Moved to the other food, cuttings change form with the food.
We found no two kinds that keep their form. Exploratory: seeds 1 to 4, one history each, now all seen. Only an agent has
watched it; the owner has not.

The sentence we were after: "one spore's descendants growing as long reaching fronds where food is thin and as tight
cushions where it is rich, each kind keeping its form when moved". The cushions can be seen, and short fingers
rather than long fronds. The second half fails.

## What was set up

No new rule. The harness lays the food: 24 per cell on the left half of a 256 tile, 8 on the right, and every 50 steps it
restores that split of whatever food is free, evenly within each side. It adds and removes nothing
(`apps/lab/test/fern-food.test.ts`). Pin 8, inherited kernel rings out to 16 cells, 12,000 steps. **The mutation rate is
about 1,200 times the first jar's.** It applies to everything inherited, not only the rings.

## What was seen

- **Without mutation** (all four seeds): spots round the rich side and a neat comb of fingers on the thin side. Every cell has
  the same inherited settings, so this difference is the place alone.
- **With mutation** (all four seeds): the same cushion with more and rougher rings of spots, leaning to the rich side. On the
  thin side seed 3 keeps the comb; seeds 1, 2 and 4 have a ragged rim, short hooks or loose pieces. No long frond.
- **The transplant.** Up to three discs from each side, using only genomes from that side, grown alone in even food for
  8,000 steps with mutation off. Each starts as a standard spore, so only the genome comes along. The measure is edge per
  solid cell: higher is more open.

| Seed | Middle food (16): rich-side / thin-side cuttings | Same, from an evenly fed world: left / right | Swapped: rich-side in thin food (8) / thin-side in rich food (24) |
|---|---|---|---|
| 1 | 0.44 / 0.56 | 0.86 / 0.64 | 1.01 / 0.29 |
| 2 | 1.34 / 0.81 | 0.74 / 1.05 | 1.33 / 0.62 |
| 3 | 0.88 / 0.57 | 0.89 / 0.51 | 1.29 / 0.40 |
| 4 | 0.32 / 0.10 (one cutting) | 0.79 / 0.63 | 0.93 / 0.10 (one cutting) |

- **Swapping the food swaps the form in four of four seeds**, and all 22 cuttings have more edge per cell in thin food than in
  rich. Part of that is size: bodies are smaller in thin food, and a smaller body has more edge for its area.
- **In middle food the thin-side cuttings are more open in one seed of four.** The rule, set after a first look at seeds 1 and 2,
  asked for all four, by more than any evenly fed control's gap. It failed on both counts.
- **Form is inherited, but not sorted the way we hoped.** Seed 2's two sides did differ in middle food by more than any control, the
  wrong way round. By eye, a few cuttings keep a look of their own: two from seed 3's thin side
  keep a comb all the way round in both foods, and one from seed 2's keeps branching arms.

**A first pass was thrown out.** Review found that its cuttings near the middle picked up genomes from the other side, and
that very scarce food could be laid on the wrong half. Both were fixed and everything was rerun. The first pass had
leaned the other way (thin-side cuttings slightly more open in middle food in four of four seeds, also failing the rule),
and its seed 1 had one long arm. Neither came back, which shows how much one history can mislead here.

## What was not seen

- Two kinds matched to two foods, or a long reaching frond. Three cuttings a side is few, so a small inherited difference
  could still be there; nothing large enough to see was.
- A solid body settled on the thin side. Its solid area fell in all four seeds, from 1,500 to 2,000 cells near step 4,000 to
  between 21 and 602 at 12,000. Seed 4 had room for only one cutting there.
- Anything at the jar's own mutation rate, longer than 12,000 steps (one 20,000-step look aside), or with the food left to run down by itself. Four other
  layouts were looked at once on seed 1 (20 to 12; 16 to 6 with slow diffusion; and 24 to 8 and 20 to 12 with only the
  surplus carried across). None looked more promising. (These were laid
  before the fix above.)
- A test with the bodies moved whole. The tool can do it (`--as body`); it was not run.

## Watch it

`pnpm dev`, then `http://localhost:5173/fern/#setup=uneven`. Set "copying errors" to "never" to see the comb the place makes.
The runs: `tools/fern.ts` with `--thin`, `--save` and `--from` (its header says how). Stills and film are in
`runs/fern-reach/` (not in the repository).

**Where this leaves the line.** Stop here; no follow-up is proposed. What a 3D fern would need is in
[its own design note](../fern3d-2026-12-22/NOTE.md).
