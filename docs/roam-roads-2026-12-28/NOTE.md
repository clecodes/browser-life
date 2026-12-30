Best case, written first: "If this works completely, you will see two living creatures separated by a valley of
malformed ancestors, alongside an unexpected longer route through ordinary-looking, viable intermediates."

# Roads from the brick to the arrowhead (seed 2), 2026-12-28

**Not met as written.** There is a valley, but it does not separate the two. Half of the direct roads go round it, and
evolution took one of those. The second half is not met either: longer roads with viable steps exist, but the ones
shown pass through two-cell stubs, thin strips and hollow rings, not ordinary-looking creatures.

## Grown alone (fed everywhere, never moving)

- The brick and the arrowhead plans differ in six entries (modes 0, 3, 7, 12, 14, 15), one field each.
- The 64 plans in between are only 8 different working plans, with 8 different bodies in the order of cell division
  drawn (growth seed 1). The edits at modes 7, 12 and 14 change nothing anywhere on the map.
- Under 30 division orders, 32 of the 64 plans grow more than one outline. None changes between viable and not
  (a review check found the same over 100).
- Every one of the 64 breeds. The valley is 16 plans (2 bodies) that never stop growing: mode 15 edited before mode 0.
  "Never stops" rests on our 32-cell limit.
- 720 orderings: 360 stay clear, 360 cross. Orderings by number of valley plans on the way (0 to 5): 360, 120, 96, 72, 48, 24.
- One outside copy error on top, one division order only: 36,736 other plans, 989 working plans; 515 viable, 172 cannot
  breed, 302 never stop, 170 viable outlines. The 989 include plans that work like one of the map’s own 8. Other orders
  give slightly different counts (515, 507, 513 viable for orders 1 to 3; 10 of 989 change verdict).
- Longer roads that make mode 15 before mode 0, borrowing one outside value and keeping it unchanged: 1,136 body
  sequences viable in one order, 548 viable in all 30. Five are shown (at most one per outside value and outline run).
  A review found that four of the first six roads held a body that ran away under most orders; the 30-order condition
  was added then. The shown steps also held over 100 orders. One step of the fifth road is exactly 32 cells; with the limit at 48 or 63 it still stops at 32 in all 30 orders. Roads that change the borrowed value on the way were not searched.

## In a living world of bricks (seen seeds 101-104, copy errors off, 145 s, all 24 runs finished)

Guest's share of living cells at the end. 0.05 to 0.06 at the start.

| handed to the bricks | 101 | 102 | 103 | 104 |
|---|---|---|---|---|
| brick's own plan (luck) | 0.02 | 0.09 | 0.13 | 0.19 |
| hook (mode 0) | 1.00 | 0.98 | 0.73 | 1.00 |
| bent body on evolution's road | 1.00 | 1.00 | 1.00 | 1.00 |
| arrowhead | 1.00 | 1.00 | 1.00 | 1.00 |
| never stops (mode 15 only) | 0.00 | 0.01 | 0.07 | 0.15 |
| first longer road's stand-in `#./#./##` | 0.00 | 0.01 | 0.01 | 0.00 |

So the body from the first longer road is viable alone, but it ended under luck on every seed.
The never-stops plan also ended under luck on every seed, but not always at zero.

## Not shown

- Seen seeds only. Four seeds do not say a plan "spreads".
- Only agents have watched the page, grown bodies and live tank. No recorded world run was watched by anyone; agents read its numbers.
- Longer roads that change the borrowed value on the way, and two or more outside errors.
- Grown alone is not a living world. Three of the 8 map bodies and nearly all longer-road bodies were not tested in one.
- Against bricks only. History's arrowhead rose among its own parents.

## Run it again

    deno run -A --no-lock experiments/roam/outlines/roads.ts            # grown alone, seconds
    deno run -A --no-lock experiments/roam/outlines/roads.ts --worlds   # plus the 24 world runs, about 3 minutes
    pnpm exec vitest run experiments/test/roam-roads.test.ts

Without `runs/roam-roads/` (gitignored) a plain run writes an empty world block.

Page: `/roam/roads/` (local only, not linked). Data: `apps/lab/src/roam/roads.json`.
