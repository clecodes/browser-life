# Tidepool

A local experiment in physical assembly. Run `pnpm dev` from this checkout and open `/tidepool/`. The production lab has no new entry. The dev page runs on the CPU and draws the three-dimensional model with a perspective camera and shaded sprites. It needs neither WebGPU nor a server-side simulation.

## Try it

- Open `/tidepool/?join` for a replay from seed 1. The tank advances from scratch through one tide. Scrub around ticks 150, 151 and 224. Two rings join and later lose their bridge. The ring-count buttons follow the initiating grain to its first new highs during the clip. On seed 1, tick 204 joins two pairs. By tick 328 all 24 grains of that four-ring group are in a six-ring group despite a split at tick 224. Gold highlights later additions. Green and violet mark the original members while they remain in the group. **Back to tank** restores the running simulation. At ordinary speed one day takes about 40 seconds.
- **Find a ring** and rotate by dragging. Use **Fit tank** to return. Switch to **Currents** or **Heat**. The arrows are projections of sampled currents and warm patches show the heat index. The light shafts and surface ripples are illustrative. The snow, shadows on the floor and joints follow simulated positions.
- Pause and **Save moment**. Advance one tide. **Restore**, change water coupling or cut a link, then advance again. The saved copy lives in the tab until reload. A cut releases the selected grain's spring first, otherwise a rim link. A change to the rules, restore or cut starts fresh replay history.
- Look at [the measurements](RESULTS.md) and [the plan](PLAN.md). They concern this sandbox only.

## What determines the next tick?

1. A 13 × 7 × 6 cellular field samples the current positions. Pigment attenuates light down a column. Bonded material slows flow at the site and downstream along the tide. Heat relaxes from the previous six-neighbour field toward a depth- and light-dependent target. The illumination gradient and driven circulation rotate each day. Temperature, a vertical circulation cell, a return flow at depth and an independent reversing tide contribute to transport. This is a prescribed velocity field with local feedback. There is no pressure solver.
2. Snow sinks, rides the current and lifts off the floor. A nearby grain can store a unit. Material always totals 1,296 units on the default setting (144 grains × 5 plus 576 flakes). Storage adds to solid mass. There is no external source of grains. Energy has a separate open budget.
3. The eight pigment values set absorption and contribute to buoyancy. At 244 charge a grain can flash. A neighbouring pulse can trigger a flash at 48. Sampling precedes firing, with a four-tick delay along each link. A pulse crossing an orange spring can repair it and pool food from one end toward the fuller end. This is the link between the electrical and construction rules.
4. A firing grain with both rim ports occupied can turn five stored units into one new loose grain on its outer side if there is room. It copies local pigment with a one-in-eight chance of attempting a one-step change. Wear returns solids and reserves to snow. Heat and cold weather exposed surfaces. A broken rim releases springs on the newly exposed endpoints.
5. Grains move in integer steps of 1/256 length unit with soft repulsion. Spring extension loads both ends and accelerates wear. Each rim arc takes the mean velocity of its members and makes small angular steps using a fixed quarter-wave table. The centroid correction and wall clamp translate the whole arc. Motion and collisions are approximate. A spring is elastic. A rim is rigid.
6. Close free ends try to join. The shorter arc snaps into the 120° geometry if it fits, including a check against other grains. A complete turn brings the free ends back together. A flashing site with two occupied ports can extend a spring to another exposed site if both face one another. Neighbouring sites cannot both support a spring on the same rim at docking time. No test for organism, family, component size or number of rings enables a higher level.

The observer walks current links. It records a dock only if a spring connects previously disjoint components. A split counts each separating edge removal, including a rim opening or loss of material. The counters are not inverses. The viewer keeps four short replay checkpoints and a selected encounter. It prefers smaller examples for clarity. The measurements use a separate sampling rule.

## Repeat the checks

```sh
pnpm typecheck
pnpm vitest run apps/lab/test/tidepool.test.ts
deno check --no-lock docs/tidepool-2026-12-12/survey.ts
deno run --no-lock docs/tidepool-2026-12-12/survey.ts 11 23 37 41 53 67
deno run --no-lock docs/tidepool-2026-12-12/survey.ts long 80
# With playwright-cli open on the local page
mkdir -p output/playwright
playwright-cli run-code --filename=docs/tidepool-2026-12-12/viewer.js
```

The last argument to the long run counts eight-day windows. The two survey commands print JSON lines matching comparison.jsonl and long.jsonl. The playback test needs a browser that supports Canvas 2D.
