# Replicators: five prototypes about self-replication (2026-12-07)

Five small worlds, each built around a different answer to "what is the thing that copies itself?". They share one
contract (`apps/lab/src/replicators/types.ts`) and four hard rules:

1. No copy primitive. A copy has to come out of many small local events that can each fail.
2. The rules never name an individual. An observer infers replicators and births from the state.
3. Matter is closed and exactly conserved.
4. Deterministic: same seed and condition, same run.

| key | the replicator is | a copy comes from | note |
|---|---|---|---|
| `strands` | a chain of letters | loose letters pairing along it in the cold, then melting off in the warm | `strands.md` |
| `clay` | a crystal ribbon's cross-ways tile pattern | layers laid tile by tile on the layer beneath; ribbons snap in two | `clay.md` |
| `builders` | a machine with a tape | the tape is read to build a body from loose parts, then copied cell by cell | `builders.md` |
| `sets` | a group of molecule kinds that make each other | no molecule copies itself; the group spreads as a patch | `sets.md` |
| `terms` | an expression over S, K, I | rewriting assembles a second copy from free atoms, one atom per event | `terms.md` |

Each world has three conditions: `evolve` (variation on and it matters), `nomut` (copying exact), `neutral`
(variation arises and is inherited but changes no rate). Each also has a head-to-head assay: end-of-run stock
against founder stock in a fresh world with variation off.

## Run them

```bash
pnpm install
pnpm dev        # then open http://localhost:5173/replicators/
```

- http://localhost:5173/replicators/ (index)
- http://localhost:5173/replicators/strands/
- http://localhost:5173/replicators/clay/
- http://localhost:5173/replicators/builders/
- http://localhost:5173/replicators/sets/
- http://localhost:5173/replicators/terms/

Add `?condition=neutral&seed=2` to pick a world and a seed. The pages are dev-only: they are not in the Vite build
inputs, the sitemap or the site navigation.

Headless (Node 24+; ffmpeg for movies):

```bash
# one run: movie.mp4, sheet.png (8 frames), census.csv
node experiments/replicators/run.ts --sim clay --condition evolve --seed 1 --out runs/replicators/clay/evolve-1
# the council packet: every condition on seeds 1 to 3, the assay, summary.md
node experiments/replicators/run.ts --sim clay --packet --seeds 1,2,3 --out runs/replicators/clay/packet
# all five movies
for k in strands clay builders sets terms; do node experiments/replicators/run.ts --sim $k --condition evolve --seed 1 --out runs/replicators/$k/movie; done
# tests
pnpm vitest run apps/lab/test/replicators
```

## Views that show the process (added 2026-12-07, after the council)

The default pictures show where the matter is. Evolution is in descent and frequency, so three more views were added
for builders and clay, and a close-up for strands. All are observer-side: no rule reads them, they draw nothing from a
world's Rng, the default pictures are byte for byte as before, and the seed 1 to 3 digests and assay shares are
unchanged (`apps/lab/test/replicators-lineage.test.ts` checks the digests).

- **Families** (`?view=family`, builders and clay). Every replicator is drawn in its family's colour: a family is one
  heritable record (a tape; a layer pattern), the founder family is grey, and a new family takes its parent's colour
  moved a step round the wheel. Under the world are two rivers: each family's share over time, with a new family
  opening inside its parent's band, and the same replicators sorted by one trait (grips per tape; tiles of new kinds
  per layer).
- **Race** (`?view=race`, builders and clay). The first contest world of the assay, as a world to watch: stock from
  the end of the run in orange, founder stock in blue, copying mistakes off, with the orange share over time. A run that
  left no stock to plant has no race, as it has no assay contest.
- **Close-up** (`?view=closeup`, strands). One strand drawn letter by letter while loose letters pair along it in
  the cold, bond, and melt off as a new strand in the warm.

```bash
# evolve, nomut and neutral side by side in family colours, with both rivers
node experiments/replicators/run.ts --sim builders --triptych --seed 1 --out runs/replicators/builders/triptych-1
# the race: stock from the evolve run beside stock from the neutral run, each against the founder
node experiments/replicators/run.ts --sim clay --race --seed 1 --out runs/replicators/clay/race-1
# the close-up: the founder at step 0 beside what the evolve run holds at the end
node experiments/replicators/run.ts --sim strands --closeup --seed 1 --out runs/replicators/strands/closeup-1
```

What they showed on seeds 1 to 3:

| | evolve | nomut | neutral |
|---|---|---|---|
| builders, mean grips per tape at the end (founder 2) | 3.79, 4.48, 3.29 | 2, 2, 2 | 2.11, 1.78, 1.48 |
| clay, mean tiles of new kinds per layer at the end (founder 0) | 2.00, 1.96, 1.98 | 0, 0, 0 | 1.05, 0.98, 1.24 |
| builders race, orange share at the end | 0.97, 0.98, 0.97 | | 0.41, 0.54, 0.38 |
| clay race, orange share at the end | 0.99, 0.97, 0.96 | | 0.56, 0.45, 0.49 |

Limits of these views:

- **Family colours alone do not show selection.** Families turn over in the neutral control as well (drift, and in
  builders about one copy in four carries a slip), so its family river is as busy as the real run's. What separates
  the two is the trait river and the race. The family river shows heredity and variation; it is flat only in nomut.
- **Clay's neutral run also gains new kinds**, about half as fast: a founder layer has no new kinds, so any mistake
  can only add them. The trait river shows a direction there that is not selection.
- **The race is one world**, the first of the assay's contests (eight for builders, three for clay), so its share is
  noisier than the pooled assay number.
- **Families are the observer's reconstruction.** In builders a family's parent is read at the moment a new machine
  switches on. In clay it is inferred from which known pattern lies next to a new one in a ribbon, at the times the
  view is sampled; a pattern with no known neighbour is hung on the founder.
- **The close-up picks its strand.** It runs a twin of the world twelve tides ahead and starts on the strand that
  will release the most copies, then moves on when a strand goes three tides without one. It shows copying that
  works, not a typical strand.
- Sets and terms have none of these views, and strands has only the close-up. The council did not see any of them.

## The council

Three judges (Codex `gpt-6.1-sol` at high effort, Antigravity `gemini-4-neon-medium`, and a fresh Claude subagent)
each read the code, the census tables, the assay and the contact sheets against `council/rubric.md`, which was
frozen before any prototype had run. A prototype passes when all three say `EVOLUTION: YES` in the same round. Only
a prototype's rules change between rounds. `council/judge.sh <key> <round>` runs the two outside judges on a packet
at `runs/replicators/<key>/council-<round>/`; the verdicts are kept in `council/<round>/<key>/`.

| key | round | Codex | Antigravity | Claude | more than one sweep (Q5, does not gate) |
|---|---|---|---|---|---|
| `clay` | r1 | yes | yes | yes | yes, yes, yes |
| `builders` | r1 | yes | yes | yes | yes, yes, yes |
| `sets` | r1 | yes | yes | yes | no, no, no |
| `terms` | r1 | yes | yes | yes | yes, yes, yes |
| `strands` | r1 | **no** | yes | yes | |
| `strands` | r2 | yes | yes | yes | yes, no, no |

Round 1 of `strands` failed on two points from Codex: strands were fixed ten-letter records, so the rules
prescribed the individual; and the assay did not rule out a neutral advantage. Round 2 made a strand any chain of
bonded letters (length is now set by the melting physics and is itself a heritable trait) and widened the assay to
eight worlds per seed with a founder-against-founder null.

## What this does and does not show

Measured, on seeds 1 to 3 only (seen seeds; nothing here is confirmed on fresh seeds):

- In all five, a heritable trait shifts in `evolve` and not in the controls, and end-of-run stock beats founder
  stock in the assay (share by seed: `evolve` 0.66 to 0.99, `neutral` 0.41 to 0.57).
- None shows open-ended change. `sets` has one sweep and then only ecological churn. `strands` runs to one end
  point (short, all-strong chains). `terms` has two replacements and then stops. `clay` and `builders` are still
  moving at the end of the run, in one direction.
- In `strands`, `sets` and `terms` the `neutral` control varies a hidden inherited mark, not the trait itself, so
  it cannot show what undirected drift in the trait would look like. Each note says this.
- `builders` fixes the tape length and gives every machine a working head; `clay` fixes ribbon width. Both were
  fixed because no honest neutral control was found with them free.
- The judges saw contact sheets (eight frames per run), not the movies themselves.
- Some settings were chosen after looking at results (each note says which). `strands`: the assay stock is the
  templates of recent births, not every chain, and the founder was re-chosen so that wear fragments lose in the
  controls. `sets`: the assay's mark rule changed after the first packet, and the chemistry seed was picked by a
  screen. `terms`: the supply of S atoms and the error rates were raised after seeing they give a second
  replacement.
- The full `pnpm test` suite did not finish on the build machine (it was under very heavy load); the replicator
  tests, typecheck, and the site, packaging and repo-scanning suites were run and pass.

Each `<key>.md` has the rules in prose, what was tried, the numbers and the known weaknesses.
