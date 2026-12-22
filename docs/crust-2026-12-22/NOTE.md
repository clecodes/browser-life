# Crust jar: a first look (22 December 2026)

Exploratory, one day. Seeds 1, 2 and 3 first, then three unseen ones (101, 102, 103) the same day. A side line off the ladder and a new small world, built on the
owner's yes of the same day. It is not on rung 4 and does not pass it: the three kinds of cell are a list we wrote.

Best case stated before building: *you will see a plain crust stop at the edge of the poor ground, and then a green and rust
patchwork, which nobody planted, cross that edge and cover the bare part.*

**What happened: that, on all three first seeds and all three unseen ones, at the one setting written down beforehand.** Nothing was tuned. It is a narrow
result, and one control weakens the story (below). Agents have looked only at still frames, and the owner has not yet commented on how it looks.

Code: `apps/lab/src/crust/` (kernel, view, page), page `/crust/` (dev server only, not in the site build), runner
`experiments/crust/look.ts`, tests `apps/lab/test/crust.test.ts`. Settings and bars: `SETTINGS.md`, written before the first run.

## The bars

| Bar (each on all 3 seeds) | Result |
| --- | --- |
| One-job cells that arose from copy errors cover more than half of the poorest sixth | 85, 83, 87%: met |
| Pale cells copied exactly cover under a tenth of it | 0, 0, 0%: met |
| With the poison off, one-job cells cover half or less | 34, 28, 29%: met |

## Every run (step 30,000)

| Jar | Pale, % of the poorest sixth (seeds 1, 2, 3) | One-job, % (seeds 1, 2, 3) |
| --- | --- | --- |
| Exact copying | 0, 0, 0 | 0, 0, 0 |
| Copy errors | 7, 6, 11 | 85, 83, 87 |
| Copy errors, poison off | 66, 72, 72 | 34, 28, 29 |
| Copy errors, no leaking | 0, 0, 0 | 0, 0, 0 |
| Copy errors, leaks go to a far cell | 8, 6, 6 | 45, 63, 62 |
| Copy errors, even ground | 66, 55, 62 | 31, 33, 12 |
| All three kinds planted | 1, 5, 1 | 96, 94, 98 |
| All planted, leaks go to a far cell | 3, 4, 8 | 67, 45, 52 |
| All planted, no leaking | 0, 0, 0 | 0, 0, 0 |
| Copy errors, cells live 300 steps | 0, 2, 1 | 0, 39, 43 |
| Copy errors, cells live 600 steps | 70, 69, 68 | 23, 29, 27 |
| Exact copying, cells live 300 steps | 0, 0, 0 | 0, 0, 0 |
| Exact copying, cells live 600 steps | 7, 8, 12 | 0, 0, 0 |
| Only green cells | 0, 0, 0 | 0, 0, 0 |
| Only diggers | 0, 0, 0 | 0, 0, 0 |

One-job cells first held more than half of the poorest sixth at step 21,000, 26,000 and 19,000 (looked at every 1,000 steps).
Seed 2 was still filling at the end. Both residuals were 0 at every look, every 500 steps, in all 45 runs.

![seed 1](seed1.png)
![seed 2](seed2.png)
![seed 3](seed3.png)

Top row exact copying, bottom row copy errors, at steps 1,000, 5,000, 10,000, 20,000 and 30,000. Poor ground is at both edges.

## Unseen seeds: 101, 102 and 103

The seeds, the settings and the bars were written in `UNSEEN.md` before any of these ran. Nothing changed after that, and the kernel, runner and
run list still match the fingerprints there. The owner asked for this step.

**Pass: each seed met all three bars.**

| Bar, at step 30,000 | 101 | 102 | 103 |
| --- | --- | --- | --- |
| Copy errors: one-job cells cover more than half | 75.0%, met | 76.7%, met | 88.3%, met |
| Exact copying: pale cells cover under a tenth | 0%, met | 0%, met | 0%, met |
| Poison off: one-job cells cover half or less | 34.7%, met | 27.0%, met | 27.4%, met |

| Jar | Pale, % of the poorest sixth (seeds 101, 102, 103) | One-job, % (seeds 101, 102, 103) |
| --- | --- | --- |
| Exact copying | 0, 0, 0 | 0, 0, 0 |
| Copy errors | 7, 7, 7 | 75, 77, 88 |
| Copy errors, poison off | 65, 73, 73 | 35, 27, 27 |
| Copy errors, no leaking | 0, 0, 0 | 0, 0, 0 |
| Copy errors, leaks go to a far cell | 9, 10, 5 | 51, 57, 75 |
| Copy errors, even ground | 73, 54, 51 | 5, 43, 5 |
| All three kinds planted | 4, 4, 2 | 95, 94, 97 |
| All planted, leaks go to a far cell | 3, 4, 10 | 33, 42, 47 |
| All planted, no leaking | 0, 0, 0 | 0, 0, 0 |
| Copy errors, cells live 300 steps | 0, 1, 1 | 11, 16, 19 |
| Copy errors, cells live 600 steps | 70, 74, 71 | 18, 23, 27 |
| Exact copying, cells live 300 steps | 0, 0, 0 | 0, 0, 0 |
| Exact copying, cells live 600 steps | 9, 9, 8 | 0, 0, 0 |
| Only green cells | 0, 0, 0 | 0, 0, 0 |
| Only diggers | 0, 0, 0 | 0, 0, 0 |

- One-job cells first held more than half at step 18,000, 14,000 and 22,000. After that the share swung, from 53 to 92%, 58 to 93%
  and 51 to 94%, looked at every 1,000 steps. The first three seeds swing as much (53 to 94%), so one end-of-run number says less than it seems.
- The same two lifetimes lose the effect. At 300, partners held less than on the first seeds (11, 16 and 19%).
- Far-cell leaks again held about half or more (51, 57 and 75%), though the share swung more widely (as low as 26% after first passing half).
- Matter balanced at every look in all 45 runs, and the rows are identical under Node and Bun.

![seed 101](seed101.png)
![seed 102](seed102.png)
![seed 103](seed103.png)

## How to read it

The figures in this section are from the first three seeds. The unseen ones point the same way.

- **It starts by itself.** Copy errors keep making one-job cells on the rich ground. Now and then a green and a digger patch
  meet at the edge, and the pair spreads over ground no pale cell can hold (steps 10,000 to 20,000 in the pictures).
- **They need each other.** With no leaking the edge stays bare, and jars of only green cells or only diggers die out.
- **They don't have to touch.** When each leak goes to a far cell in the same column, partners still held 45, 63 and 62%.
  Touching helped, but this is trade on shared ground, not proof of a bond between neighbours. This was not expected.
- **It is narrow.** At a life of 300 the edge was mostly bare (partners 0, 39, 43%). At 600 pale cells took most of it (70, 69,
  68%). Pale cells alone cover only 7 to 12% there at 600, so they seem to live on what partners leak. That is a guess, not tested.
- **Even ground gives no lasting takeover.** At the average rate everywhere, partners ended at 31, 33 and 12% of the same tiles. On
  seeds 1 and 2 they did pass half for a while (up to 69 and 59%) before losing it. On the unseen seeds they never passed half.
- **Planted partners do it faster:** over half by step 2,000, and 94 to 98% at the end.

## Differences from the throwaway check

Every draw is a hash of seed, step, tile and channel, and each stage reads one snapshot. The effect survived both changes. The
check's vertical streaks are gone, so they most likely came from its update order. Its shares of the outer band were also overstated by about a tenth,
because it divided by a flat sixth of the floor.

## Reproduce

    sh experiments/crust/runs.sh > rows.jsonl      # all 45 runs, about 90 s on 4 cores; rows.jsonl beside this note
    SEEDS="101 102 103" sh experiments/crust/runs.sh > rows-unseen.jsonl
    bun experiments/crust/frames.ts 1 seed1.png    # the pictures, one seed a call

The rows came out identical under Node 22 and Bun 1.4, digests included.

## What was checked, and what was not

- A second agent session reran the first 45 runs and the 17 tests in its own copy of the repo: identical rows, 17 passed.
- On 22 December, on main at 65237bf (Linux, Node 22, pnpm's locked packages, Deno 2.9), the full `pnpm vitest run`: 10,095 tests pass and 40
  fail, in five files. The same 40 fail on that main without the crust. Most of them need `ssh-keygen` or the full git history, which that machine
  did not have.
- On 28 December, moved onto main at bc358020:
  - `pnpm typecheck`, `node tools/ci/typecheck-tests.mjs` and `pnpm typecheck:capabilities` pass.
  - All 90 runs give the same rows as before, digests included.
  - `pnpm vitest run` on the crust tests and 29 test files that scan the repo's folders: 1,077 tests pass and one times out
    (`assembly-evidence`, the plain twin). It times out on that main without the crust too. The full suite was not rerun there.
- The Vite dev server serves `/crust/` and its scripts, and the page's script runs against a stand-in for the browser (every button, no errors).
- Not run: the GPU golden tests, Playwright, the coordinator's `mix` checks and a Codex review. That machine had no GPU, Chrome, Elixir or Codex.
- The page has not been opened in a real browser by an agent.

## Weakest point

One setting. Six seeds agree there, but two neighbouring lifetimes lose it on all six, and the poison and the kinds are ours. More seeds would not
change either point.
