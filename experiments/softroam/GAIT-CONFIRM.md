# Does the swimming rhythm come back?

23 December 2026. **If this works completely, you will see** an ordinary swimmer give rise to a daughter that weaves through empty water, then see the same movement in families that spread in other worlds. Reverse one inherited change and the old path returns.

The owner found the [development result](../../docs/softroam-2026-11-25/UNDERFOOT.md) promising. This is the one confirmation, written before running the [16 fixed seeds and starting positions](steering-gait-confirm.ts). Treat a seed as the unit. Use every seed once, no substitutions, tuning or inspecting outcomes before all finish. Keep the same founders and the original development assay. All matter residuals must be exactly zero. A failed ancestry, restoration or disconnected control check invalidates the panel.

## What would count

Use the earlier bar of **12 of 16 worlds per outcome**. It is a decision rule. Report each result even on failure. Missing cycles, ties and extinct tanks cannot score wins.

* **Repeated evolution.** In a three-sample world at step 96,000, a strict majority of the population must show the gait. Score the case for **adding the third sample** separately. Require that majority and a larger fraction than in the paired two-sample world on at least 12 seeds.
* **Advantage of the inherited change.** Development swimmer 6443 must gain against its parent 6373, and also when both are forced to full thrust. Each comparison must pass separately.
* **Advantage over simpler steering.** Require gains against a copy of 6443 with A disconnected from steering, and separately against that copy with a steady bias of −2 heading units per step in empty water. This is the nearest integer to the evolved mean of −45/26 at reserve 60. A positive result cannot isolate timing from changes in steering in response to food and fullness.

Call the gait result confirmed only if repeated evolution and all four competitive comparisons pass. A failed result cannot be rescued by another time, behavior, lineage or test. The effect of adding the third sample is a distinct world-design decision. These tests do not by themselves clear the ladder.

## How to run it

Evolve paired tanks from 30 identical swimmers with the same two silent 63/64 feedback weights. The only difference is whether the sixth input can read food underfoot. Keep turn 48, mutation probability 0.6 and all other settings unchanged. At every 12,000 steps through 96,000, replay every living network from zero signals, heading east, alone with reserve 60 in empty water, no random turns, costs or wear. Require a repeat of the pair of internal signals within 256 steps, verify the turns over two more periods, and require a total of at least 64 heading units (22.5°) in each direction in the repeating period. Report any occurrence and unresolved counts as context. Only the final snapshot counts for the two evolution decisions.

Each competition starts three copies among 27 residents in the three-sample tank for 4,000 steps with all mutation off. A gain must exceed 10% of survivors **and** the tagged share from the same positions in a tank of identical residents. One random placement per seed, shared across competitors. Compare the original pair, both at full thrust, A disconnected in the resident, and A replaced in the resident by weight −4 from the constant input. Also disconnect A in both 6443 and 6373. Their final counts and totals must exactly match the identical disconnected residents. The two disconnected networks differ internally but have no active path from those signals to either motor.

## A separate check on the new families

For each tank with a hit, take the lowest passing serial at the earliest positive snapshot. Follow its ancestry back to the start of its uninterrupted chain of passing networks. Show that transition, even when the family dies out. Check the parent's actual weight, reverse the mutation and then restore it, expecting both isolated movies and digests to reproduce exactly. If the parent has an unresolved cycle label it unresolved. Track that family's later share and how many descendants still pass. For the three-sample tanks, compare that first transition with its parent and a tagged neutral control using the same placement and gain rule. These are descriptive tests in the same environments where the swimmers evolved. Do not select them by their success in the contest.

Export all 256 steps of each isolated comparison after the panel, including the first direct daughter if present. That covers the full detected cycle. Accumulated turns can include tiny jitters. Judge visible weaving from the paths separately and keep the numerical rule unchanged.

Run `deno run -A --no-lock experiments/softroam/steering-gait-confirm.ts runs/softroam/gait-confirm N` once for each index N from 0 to 15. Use `summary` instead of N after all finish. The summary works from the saved records and isolated replays.
