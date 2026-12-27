# A turn that evolves from scratch · 23 December 2026

If this works completely, you will see swimmers turn into food on either side where their founders would have passed by.

The owner asked to confirm after the [development replay](../../docs/softroam-2026-11-25/STEERING.md). These choices precede the panel. One draw of 16 previously unused seeds, each with one placement offset for paired competitions, is listed in [steering-confirm.ts](steering-confirm.ts). Keep every seed. Do not inspect outcomes until the panel is done. A unit is a world seed. This is a single confirmation with three required results.

1. **Recurrence.** Start 30 identical blank controllers in the same 64-tile tank as before. Run 24,000 steps with mutation 0.3 and turn 48. Also evolve with turn disconnected on that seed. Apply the original 12-step left/empty/right swim check to every surviving controller from both tanks, with turning enabled for the check in both cases. Count a seed when a strict majority in the connected tank responds and this fraction exceeds the fraction from the disconnected tank. This second comparison asks whether the weights arose just as readily when they could not steer.
2. **Advantage over the founder.** Use the exact development swimmer 1509 from seed 2. Three copies among 27 founders, all mutation off, 4,000 steps. Compare with a second contest in those same places with turning disconnected. Count a seed only when the line exceeds its initial 10% and beats the final share in the disconnected contest.
3. **Advantage over the one-sided parent.** Repeat #2 against 1373, the actual parent with weight 34 still zero. Use the same offset. The two disconnected controls must have equal counts and totals because the only active difference between these controllers changes turning.

Require **at least 12 of 16** separately for each result. Under independent fair signs the one-sided tail for 12 or more is 2517/65536. Ties and extinctions count against the claim. An invariant, ancestry or control failure invalidates the panel. Keep the entire panel, with no substitution or second draw. Report the rates for all three even if one fails. No inference of necessity, continuing novelty or generalization to other environments.

Run `deno run -A --no-lock experiments/softroam/steering-confirm.ts runs/softroam/confirm`. For two local workers pass 0 and 1 separately as the second argument. Use `summary` there only after both finish. The panel never edits the lab defaults.
