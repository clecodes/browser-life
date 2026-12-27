# Soft Roam · Remembering a vanished cue

23 December 2026. If this works completely, you will see a swimmer keep turning toward the last food it saw after both feelers go quiet. Clear its signals once and it goes past.

The owner requested one confirmation after the [development film](../../docs/softroam-2026-11-25/RETURN.md). This test precedes the runs. Use all 16 new world seeds and the fixed offsets in [steering-memory-confirm.ts](steering-memory-confirm.ts), distinct from the earlier steering panel. A world is the unit. No inspection of outcomes until all rows finish, replacements, retuning or redraws. Use local compute. A broken ancestry, replay or matter check invalidates the panel.

## Main claim

Require at least **12 of 16 worlds on each of three outcomes**. Ties and extinctions score zero. Report each even on failure.

1. **Emergence.** Run paired tanks for 96,000 steps, steering 48 and mutation 0.3. Start with the two silent 63/64 self-connections or the original unconnected network. At 24,000, require a strict majority of the feedback tank to pass the original vanished-cue test, and a larger fraction than in the matched original. Assay every survivor's weights in a fresh newborn. Give four steps with food on one side and remove it. Over the next 36 steps require at least 90° more signed turn toward that side than each of straight ahead, no food, and a single reset of both signals at removal. Require both sides. This measures inherited capacity without inherited signal state.
2. **Usefulness of feedback in swimmer 2412.** Three rare copies among 27 copies differing only in the active feedback weight (12 set to zero). Count living descendants after 4,000 steps with mutation off. Require more than the starting 10% and a higher share than the same three positions tagged among 30 identical feedback-deleted residents. The deletion still allows one step of signal delay.
3. **Usefulness in swimmer 1820.** Same competition with the other development swimmer and its active feedback weight (1) zeroed. The contests evaluate fixed controllers, not the fitness of all newly evolved swimmers.

**Persistence is a separate stronger claim.** Require the main claim and at least 12 of the same 16 worlds meeting the emergence criterion at all four samples, 24,000, 48,000, 72,000 and 96,000. These are population snapshots, not continuous survival of one family.

## Watching without choosing winners

Separately describe natural encounters in each feedback tank. From steps 24,000 through 24,999 take the first 32 distinct serials (time then serial) whose two readings go quiet immediately after exactly one side detected food, with food still on that last tile. Include all signal values and controllers. Branch the entire world twice at that instant. In one copy clear both signals of that swimmer once. Keep both paths, food taken on that tile while the sampled swimmer lives, and its direct births for 36 steps. Allow renewed sightings and all interactions. Verify the intact fork against the uninterrupted tank. Report both directions and ties. This descriptive check cannot rescue the main claim. A reset removes any other information in the two signals too.

Run `deno run -A --no-lock experiments/softroam/steering-memory-confirm.ts runs/softroam/memory N` with worker indices 0 through 3, then `summary` instead of N. The summary reads the saved runs and never evolves a new world.
