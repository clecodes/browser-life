# review-opus · Claude Opus 5.5

**Verdict: the preregistered criterion passes, but the evidence shows mechanical path preservation, not repair.**

- **Criterion met:** for `closed`, the lower bounds are 0.72 for intact−distal and 0.75 for outside−distal.
- **Rebinding is unchanged:** `rebound` (4.13/4.16/4.16), `sampled` and `same` are equal across arms. The cut edge returns at the same rate in every arm. Only whether a cycle exists to close differs. A softened distal edge (break rate 480 vs 22 per 65536 per tick) almost surely breaks within 960 ticks. The plan itself calls this effect mechanically favoured.
- **`restored` is mostly built in:** in `04.ts`, `original` turns false on any path break, and `current` accepts any route. So `restored` is roughly "rebound while the original path was never cut", which follows from the arm design.
- **No retained function:** `final` (+1920) and `extensions` have CIs that include 0.
- **No material replacement:** `same` ≈ 84% of rebinds (3.47/4.13), so the breakthrough condition was not tested.
- **Ceiling:** only 5.66 of 7.69 targets were ever sampled, which caps any rebinding.

Supported claim: path-dependent closure only.
