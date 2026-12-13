# Round 1 review brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, no birth or death) into one whose residents were not designed. Round 1 built **Ballast**: one kind of body made of oil (floats, fuel) and bone (burnt oil, sinks, lets a mouth bite leaves and softer smaller bodies), with birth by splitting, death by starvation, and four inherited integers (`frame` bone share, `adult` size at division, `pace`, and an unread `mark`). The question was whether different ways of feeding would appear and persist.

The plan and its criteria were committed before the panel ran. The evidence files attached are the plan (PLAN.md) and the results with tables (RESULTS.md).

Source, for the code seat:
- apps/lab/src/emergence/r01/model.ts (the world)
- docs/emergence/rounds/01/run.ts, analyze.ts; docs/emergence/tools/niche.ts, stats.ts, panel.mjs
- apps/lab/test/emergence-r01.test.ts
- apps/lab/src/emergence/kit/scene.ts, kit/page.ts, r01/look.ts, r01/main.ts (the browser tank)
- Two earlier code reviews and what was done about them: docs/emergence/rounds/01/prepanel-sol.md, prepanel-sol-2.md, and the two dated paragraphs in PLAN.md.

Frames, for the eyes seat (seed 101, no overlays, controls hidden). `evolve-*` is the world as designed. `clone-*` is the same seed with mutation off, where bodies can never gain bone:
- evolve-day1, evolve-day30, evolve-day100, evolve-day208
- clone-day1, clone-day30, clone-day100, clone-day208
- evolve-day208-follow (one body followed, with its readout)
- look-day5 (seed 1, controls visible)

How a body is drawn, for the eyes seat to check against what it sees: length from mass; girth from how full of oil it is; pale plates and a beak from bone; colour from the origin of the matter it has eaten (yellow-green plant bloom, amber scraps, green leaves, red other bodies); mouth tilt from where its bites have come from; tail size from recent thrust. Only the bands read an inherited number, and that number does nothing else.

The author's own reading is that differentiation failed: every tank became one armoured omnivore on the sand. Please test that reading as hard as the positive claims (bone, grazing, predation and a rise in body size "emerged").
