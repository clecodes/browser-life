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
