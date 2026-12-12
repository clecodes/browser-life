# Tidepool · What grew?

**The tank kept building. The scale of what it built settled.** Two six-grain rings on seed 1 met at tick 151. The 120° bend makes six special. Whether these particular rings form, find one another and stay attached depends on the preceding motion and flashes. See [the replay](http://127.0.0.1:5322/tidepool/?join) or use **Watch the join** after the first tide on seed 1.

## Does local feedback help?

Each row averages six seeds (11, 23, 37, 41, 53, 67). Each seed contributes 192 snapshots over days 9–16. A group is a connected component of all bonds. A ring follows only the directed rim links. The primary count is the number of rings in components containing at least two closed rings. This differs from the viewer's count of such groups. Majority counts how many of the 192 snapshots had more than half the grains in one group. Old bridges survived at least 443 ticks. New grains and docks are totals over the eight days, averaged over seeds.

| Water | Rings | Rings in groups of 2+ rings | Majority | Old bridges | New grains | Docks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Coupled | 17.05 | 10.09 | 3.17 | 1.69 | 440 | 338 |
| Displaced shade and wakes | 18.50 | 12.12 | 13.17 | 1.47 | 496 | 602 |
| No shade or wakes | 18.18 | 11.95 | 15.17 | 1.40 | 507 | 626 |
| Steady sky, no tide | 6.10 | 4.26 | 27.67 | 1.26 | 144 | 148 |
| No spring repair or transfer | 17.20 | 8.92 | 3.83 | 0 | 447 | 357 |

The coupled world had **fewer** rings in larger groups than the displaced world in all six pairs. The paired means were 10.14/12.42, 9.35/12.63, 9.38/12.79, 9.40/10.98, 11.10/11.59 and 11.19/12.32. This goes against the hope that building a local shelter helps form larger structures. Feedback also made domination less frequent on average. The displaced control shifts the combined drag and shade map by 32 flat indices within each horizontal plane, preserving the map's histogram at each update. Later histories differ. Steady forcing also changes the amount and spatial distribution of energy and the current. It cannot isolate the effect of timing alone.

## Does a bridge make more material grow?

The first qualifying join of each measured day was compared with a copy in which that spring was cut immediately. In the end-of-tick graph removing the spring had to separate two groups each containing a ring whose rim links were all at least 30 ticks old. Some members can change between the join and that end-of-tick test. The cut also gives both ends their normal 32 ticks of cooldown. This samples early contacts preferentially. It does not sample every contact. See [the plan](PLAN.md) and [the event records](comparison.jsonl).

- Sixteen of 48 springs were still present one tide later (0, 4, 1, 4, 3, 4 of 8 by seed). All 16 had a further spring join in their component during that interval. This counts a later dock when one of its endpoints belongs to the retained bridge's component at the end of that tick. It does not require a second bridge to last.
- The original member IDs deposited 186 new grains across the uncut continuations and 187 after cutting. These deposits use available matter. The tiny difference gives no convincing reason to think the bridge improves growth. No direct test of whole-group inheritance was made.
- Repair is necessary for long bridge life **by design**. Starting strength 420 is below one tide's minimum cost of 443. A relay adds 130 up to 620. The zero in the final row follows from that rule.

## Long run

Seed 1 ran for 640 days (614,400 ticks) without manual intervention. It formed 35,819 new grains from existing matter and dissolved 35,772. Every checked tick had residual zero, including the paired continuations. There was no reset. The [eight-day windows](long.jsonl) show a plateau. Over the last 80 days there were 17.61 rings and 10.27 rings in multi-ring groups on average. Only 6.31% of the grains were in the upper third on average across those windows, down from 30.89% over days 1–8. Day and night still change the pattern. The tank increasingly uses the bottom.

The first pilot let nearly everything stick (237 of 247 grains in one component on seed 1 at tick 1,440). Facing constraints, local exclusion of neighbouring sockets and fewer initial grains reduced that problem. The long run still favours low water. Soft contact can allow transient overlaps. Early particles get the first chance to dock. The bent arcs, the single inherited pigment and the small fixed volume limit what can emerge. The next question is whether a physical structure can bias the geometry of a new structure that persists after the original breaks. This experiment does not demonstrate open-ended evolution.
