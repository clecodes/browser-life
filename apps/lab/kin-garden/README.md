# Kin in the shared garden

Run `pnpm dev --port 5279 --strictPort` at the repository root. Visit [the local garden](http://localhost:5279/kin-garden/) in two browser profiles. Both read the same saved tank. Each profile has its own notes.

The first visit to a fresh port starts at Dawn 0 with 160 founders from Kin's previously observed seed 1106, narrow mouths and mutation on. Bring the dawn to see what happens by day 10. Select a fish in the water or use Enter on the tank. Tag it, make a forecast and have the other visitor advance. Open the following dawn to see the result. Previous dawns keep their reports even if several dawns pass between visits.

## Exploring the past

**Explore family tree** opens the selected fish. Follow an ancestor or child to see what changed at division, or use the founder picker to visit any of the 160 families, including those that died out. The count includes every living descendant at the dawn being viewed, across all generations. The report links directly to a previously tagged fish, even if it died without children.

For a short tour, go to Dawn 4 and choose **Founder**. All 401 fish there trace back to #57. Compare its two children, #964 and #1763. Slide across the chart to see how many descendants were alive at the end of each day. The peak is the highest daily sample. A fish born and lost within a day still appears in the tree and the replay.

#964 had 144 living descendants at the end of day 5. **Watch last loss** shows the last one being swallowed on day 40. Open the prey’s tree and choose **Back to replay** to return to that tick, paused at the same speed. On #1763’s branch, follow the youngest living descendant and choose **Find in tank**.

**Replay dawn** opens the ten days ending at the selected dawn. Choose a highlight or move the timeline to a tick. A highlight starts up to 18 ticks before the event and follows the fish involved. With reduced motion enabled the replay waits for Play. Use the single-tick buttons to inspect a division or swallow. Start clears the focus. Replay never advances the shared clock.

Tap a fish in the replay or follow the links below a highlight to see the participants’ trees. The tree uses the dawn you were viewing in the garden, even when the clip is from an earlier interval. Opening another birth or death replaces the paused clip.

## What is shared

One Vite development server owns one clock. A button advances ten simulated days (9,600 ticks). Requests for the same starting dawn share the work. A stale request cannot skip a dawn. A visitor at an older dawn can read forward without advancing the clock. The server writes one complete record per dawn under `runs/kin-garden/narrow-1106-v1/<port>/` and resumes on restart. Use another port to start fresh. Only run one server per record directory.

The snapshot includes water, bodies, particles, census and family observations. For each fish alive at the previous dawn we count its divisions, death if any, and living descendants through births since then. A child already alive at that dawn starts its own branch. The visitor's choice of fish and prediction stay in local browser storage. These are informal guesses. A visitor can explore a private future before guessing.

**Watch ahead** runs a disposable copy at 12 ticks per second. **Test without it** compares two unsalted copies one day later. One removes the selected fish and returns its matter to the water. Differences describe this pair only. Neither action writes a record.

The server caches births, deaths and daily replay snapshots in compressed files beside the dawn records. An older garden can reconstruct a missing interval from the preceding dawn. The server compares the entire resulting record with the saved dawn before writing the cache. The first visit to an uncached history can take time. Seeking runs Kin in the browser from a daily snapshot. The timeline covers every tick, while the highlight list is a selection of events.

**Replay & check** starts at the preceding snapshot and compares the full recomputed record in a browser worker. This checks local continuation and observations. The server trusts local files. There is no network verification, real-time schedule or public write API. Change the edition key if the model or record format changes.

## Checks

- `pnpm typecheck`
- `pnpm vitest run apps/lab/test/kin-garden.test.ts apps/lab/test/emergence-r10.test.ts`
- `BL_E2E_PORT=5294 pnpm exec playwright test tests/e2e/kin-garden.spec.ts --project=chrome` advances the tank on that test port.

This page has no production build input. The public Garden, Kin page, coordinator and release hold are unchanged.
