# Round 3 review brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, no birth or death) into one whose residents were not designed. Round 1 built Ballast (one armoured omnivore in every tank). Round 2 built Lime (two inherited types where a second element was short; the test that they coexist was not passed).

Round 3 built **Gape**. It is Lime with the lime taken out and one change of physics: a body has a width (the cube root of its oil) and a mouth (an inherited share of that width, at most three quarters), and a mouth takes only what fits it. A thing fits if it is no wider than the mouth and no narrower than half of it (the "slip ratio", 2). Bodies are swallowed whole. Every particle is one size (16). So a body whose grown mouth is wider than 32 loses particles and must swallow bodies. The question was whether a floor under what a mouth can take, as well as a ceiling, makes two inherited forms arise from identical founders and persist.

The plan and its criteria were committed before the panel. The world, the runner and the analysis were frozen at commit db75770f after three code reviews, and the panel ran from a detached checkout of that commit on seeds nothing had run. `analyze.ts` wrote `tables.md` from the panel file; its verdict sentence was fixed in code before the panel. Evidence attached: the plan (PLAN.md), the results (RESULTS.md) and every table (tables.md).

Source, for the code seat:
- apps/lab/src/emergence/r03/model.ts (the world, frozen); apps/lab/src/emergence/r02/model.ts (Lime, frozen in round 2, used for the reference arm)
- docs/emergence/rounds/03/run.ts, analyze.ts (frozen with it); docs/emergence/tools/panel.mjs
- docs/emergence/rounds/03/posthoc.ts and posthoc2.ts (written AFTER the panel and reviewed by nobody; outputs posthoc.jsonl and posthoc2.jsonl). Please check in particular: that `long` and `still` really continue the panel tank; that `calm` kills what it says and counts sippers the way run.ts counts layers; that `limeoff` and `limecull` reproduce run.ts's forks (they check panel hashes: is that check sufficient?); that `limecull`'s `cull` arm is round 2's instrument used as round 2 used it; and that every number RESULTS.md draws from the two post hoc files follows from them.
- apps/lab/test/emergence-r03.test.ts
- apps/lab/src/emergence/r03/look.ts, r03/main.ts (the browser tank)
- Three earlier code reviews and what was done about them: docs/emergence/rounds/03/prefreeze-sol-1.md, -2.md, -3.md, and "Development, before the panel" in PLAN.md.

Frames, for the eyes seat. Panel seed 305, controls hidden. Each has a plain frame and a `-mouths` frame of the same moment with one overlay: a ring on each body coloured by the mouth it will have when grown (blue = can sip all its life, yellow = outgrows particles by a little, red = by a lot).
- gape (the experiment): gape-305-day1, -day50, -day100, -day200, and the same four with -mouths
- no-slip (no lower bound): no-slip-305-day200, no-slip-305-day200-mouths
- no-prey (a body is never food): no-prey-305-day200, no-prey-305-day200-mouths
- clone (mutation off): clone-305-day200
- look-day160, look-follow, look-notes (development seed 2, controls visible, one body followed with its readout)

How a body is drawn, for the eyes seat to check against what it sees: length is the cube root of its oil, so sizes on the glass are in proportion and a particle is drawn as wide against a body as the rules say; the front of the head is as tall as the gape; a body being swallowed is drawn at the eater's mouth and shrinks as it is handled; colour is the origin of the matter the body has eaten (yellow-green plant bloom, amber scraps, red other bodies); the bands read an inherited number that does nothing else; tail size from recent thrust. The plan's sentence to check: "A grown gulper and a grown sipper in the same frame can be told apart without the ring."

The author's own reading. By the written rules every criterion is met. The author believes three things limit that and has put them in the first paragraph: (1) the two forms sit where the authored slip ratio and particle size put them, and at ratio 3 nothing happened; (2) checks made afterwards show two of twelve tanks empty by day 400 and both forms still growing, so this is a hunter and prey in a size race, not a settled coexistence; (3) the rarity test passed on everything it was tried on, including the Lime reference, so its power to discriminate was not established. Please test both halves as hard as each other: is the positive reading earned, and are the cautions overdone or underdone? Say plainly whether "two forms from one" emerged or is the fit rule restated; whether "size race" is supported or a story told from two trends; and whether the post hoc checks are sound enough to carry the weight RESULTS.md puts on them.
