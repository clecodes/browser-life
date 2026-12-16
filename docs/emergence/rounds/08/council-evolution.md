# council-evolution · Claude Opus 5.5

## Round 8: make lift depend on size

**The mechanism.** Bask lifts every body by the same `LIFT = 16`, whatever its size (`model.ts:183`, `:775`). Living is cheap at any size, so prey can grow out of reach. The fit rule says a mouth of 12 at adult size A can swallow a newborn only if it is at most 0.42·A. Light-catchers' newborns are half their adult size, so a wide eater can only eat them while their adult size stays below about 0.84·A. The observation note shows this race in every `half` tank: light-catchers' adult sizes rose, the mouths of 11 or 12 vanished, and frozen copies held both. Growing costs prey almost nothing, and the mouth's ceiling stops eaters from following.

**The rule.** Buoyancy follows surface and weight follows oil. So net lift becomes `lift(oil) = (32·width(8)) / width(oil) − 16`, read from a precomputed integer table: +16 at 8 units, 0 at 64, about −3 at 120. A body holds its depth only by paying thrust, at the existing cubic cost. Lift moves bodies and creates no matter, so the integer accounting and replay are untouched. Nothing is inherited that wasn't before; adult size and mouth already are.

**What stops one generalist.** A light-catcher can grow out of reach, but then it sinks out of the light or burns oil holding its place. An eater has to be at least about 1.2 times its prey's size, so it sinks too. It does not need light, but it has to rise to strike. Mouth still costs lit surface, so any middle body pays both ways: it is too big to float cheaply and its mouth is too narrow for the small young.

**What a viewer sees, without overlays.** Size sorts by depth. Small sailed bodies crowd the top cell. Fewer, larger dark wide-mouths hang one or two cells lower and rise in bursts under the surface band.

**What it removes and keeps.** It removes the supplied rule that every body floats equally whatever its size. It keeps the light rule and its yield, the mouth range and fit rule, the costs of living and thrust, the four senses, newborns placed beside their parent, and no ageing.

**Arms, 8 fresh seeds.**
- `sink`, with its control `half` (the constant lift).
- Copies of `half` on day 150 that freeze only `adult`. This one-number fork costs almost nothing and tests the size-escape account directly.

**What would make me drop it.**
- Ten wide eaters every day of days 701–800 in 1 or fewer of 8 `sink` tanks, as in `half`.
- Light-catchers' median adult size rising in `sink` as much as in `half` (the cost didn't bite).
- The tank collapsing to one band of small bodies with no eaters.

I would call it a pass at 4 or more of 8 in `sink`, with `sink`'s light-catchers smaller than `half`'s. If the `adult`-frozen fork keeps eaters, that alone supports the account.

**Rounds 9 and 10.**
- *If it passes:* round 9 removes the authored mouth ceiling of 12 (the cap becomes the body's width) on the `sink` world, to see whether a third, deeper size class forms. Round 10 is the integrated `sink` tank, layered and watchable.
- *If it fails, or the `adult`-frozen fork doesn't keep eaters:* size escape isn't the cause. Round 9 freezes one line of descent at a time (the day-150 eaters against everyone else) to find what does it. Round 10 builds on round 4's world, where hunters lasted with mutation off.

**A risk.** Sinking may just push everything small, so the eaters' prey shrinks and they starve. The light-catchers' size table would show that before any verdict is read.
