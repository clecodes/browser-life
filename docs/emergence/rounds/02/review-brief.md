# Round 2 review brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, no birth or death) into one whose residents were not designed. Round 1 built Ballast: one kind of body made of oil (floats, fuel) and bone (sinks, lets a mouth bite leaves and softer smaller bodies), with birth by splitting, death by starvation and inherited integers. Every Ballast tank became one armoured omnivore on the sand.

Round 2 built **Lime**. It is Ballast with one change of physics: bone is made of a second conserved element, lime, which lies in the tank as a fine grain (grit). An inherited recipe says how much bone a body must hold before it can divide. A body that has its adult oil but not its bone eats nothing and waits. The question was whether a shortage of lime makes two inherited ways of living coexist: a boneless floater and a bony grazer.

The plan and its criteria were committed before the panel ran, the world was frozen at commit 92100b09, and the panel ran from a detached checkout of that commit on seeds nothing had run. Evidence attached: the plan (PLAN.md), the results (RESULTS.md) and every table (tables.md).

Source, for the code seat:
- apps/lab/src/emergence/r02/model.ts (the world, frozen)
- docs/emergence/rounds/02/run.ts, analyze.ts (frozen with it); docs/emergence/tools/niche.ts, stats.ts, panel.mjs
- docs/emergence/rounds/02/posthoc.ts (written AFTER the panel, not yet reviewed by anyone; its output is posthoc.jsonl). Please check in particular that the "long" job really continues the panel tank and that the "stall" job really re-runs the panel's fork, and that the numbers RESULTS.md draws from posthoc.jsonl follow from it.
- apps/lab/test/emergence-r02.test.ts
- apps/lab/src/emergence/r02/look.ts, r02/main.ts (the browser tank)
- Two earlier code reviews and what was done about them: docs/emergence/rounds/02/prepanel-sol.md, prepanel-sol-2.md, and "What the reviews changed" and "Notes from development" in PLAN.md.

Frames, for the eyes seat (panel seed 201, controls hidden). Each rule has a plain frame and a `-recipes` frame of the same moment with one overlay: a ring on each body coloured by its inherited recipe (blue = no bone called for, yellow to red = more bone called for).
- lime-3 (lime short; this tank kept both types): lime-3-day1, lime-3-day50, lime-3-day100, lime-3-day200, and the same four with -recipes
- lime-27 (lime plentiful): lime-27-day50, lime-27-day200, lime-27-day200-recipes
- idle (bone costs but buys nothing): idle-day200, idle-day200-recipes
- clone-k (one recipe for everybody, mutation off): clone-k-day200
- look-day60, look-follow (development seed 2, controls visible, one body followed with its readout)

How a body is drawn, for the eyes seat to check against what it sees: length from mass; girth from how full of oil it is; one pale plate for each unit of bone it holds and a dotted socket for each unit its recipe still lacks; a beak from bone; colour from the origin of the matter it has eaten (yellow-green plant bloom, amber scraps, green leaves, red other bodies); mouth tilt from where its bites have come from; tail size from recent thrust. Grit is drawn as pale grains.

The author's own reading: by the written rules this is "slow replacement again", a failure of coexistence, and is reported as such. The author also believes, from checks made afterwards, that the picture is a predator and its prey held together for 400 days, and that the rarity test was confounded by where culled bone was put. Please test both halves as hard as each other: is the failure real, and is the post hoc story more than a rescue? Say plainly whether "a second inherited type that lives by eating the first" is something that emerged or something the bite rule supplies.
