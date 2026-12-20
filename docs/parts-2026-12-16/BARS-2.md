# Parts follow-up: room for bodies that sit still. Bars, written before the fresh-seed run

16 December 2026. Follows [NOTE.md](NOTE.md), where every world ended with one motor-pulled way of living.

**What changed.** Two optional rules, both absent from `defaultPartsConfig`, so the first run replays unchanged
(checked: seed 1, half drift, step 10,000 row is byte-identical).

- `noSweep`: drift food on a tile a body moves onto is washed back to the reservoir. Nothing eats by moving through.
- `still = 12`: a body sips drift only when it has not moved for 12 steps.

No part is given a diet by either rule; any body that stops can sip. But feeding now depends on shape **and
movement**, which is a weaker claim than shape alone.

**Why these.** Tuning runs on seeds 11 to 13 (not evidence) with two fixed programs, a five-cell wall `<PPPP` and the
same wall with a motor `<MPPPP`, births on and copy errors off:

- The wall alone holds about 40 bodies. Against the mover it is gone by step 5,000 at every drift share, including
  drift-only.
- Either rule alone does not save it. Both together do, at drift shares of 240 and 256 in 256.
- Settings frozen at drift share 240, `noSweep`, `still = 12`. Everything else as before.

**The run**, once, on seeds 5 to 8, which nothing has seen.

| Arm | Founders | Rules | Copy errors | Steps |
|---|---|---|---|---|
| mixed | 30 walls + 30 movers | on | on, off from 30,000 | 50,000 |
| control | 30 walls + 30 movers | off | on, off from 30,000 | 50,000 |
| arise | 60 of `M` | on | on, off from 30,000 | 50,000 |
| rare wall | 6 walls + 54 movers | on | off | 20,000 |
| rare wall, control | 6 walls + 54 movers | off | off | 20,000 |
| rare mover | 54 walls + 6 movers | on | off | 20,000 |

"Sessile" below means a grown body with no motor; "motor" a grown body with at least one.

| # | Question | Passes when |
|---|---|---|
| 1 | Do the two builds last together while programs can change? | Mixed arm, step 50,000: sessile and motor bodies are each 15% or more of grown bodies, in at least 3 of 4 seeds |
| 2 | Is that due to the new rules? | Control arm fails the condition of bar 1 in at least 3 of 4 seeds |
| 3 | Does the wall come back from rare? | Rare-wall arm: 30 or more walls at step 20,000 in at least 3 of 4 seeds, and none left in the control in at least 3 of 4 |
| 4 | Does the mover come back from rare? | Rare-mover arm: 30 or more movers at step 20,000 in at least 3 of 4 seeds |
| 5 | Does a sessile build arise by itself? | Arise arm, step 50,000: both builds at 15% or more of grown bodies in at least 2 of 4 seeds |
| 6 | Do the two builds live on different food? | Mixed arm, step 50,000, bodies alive then: sessile bodies took 60% or more of their food from drift and motor bodies 60% or more from the ground, in at least 3 of 4 seeds (a seed with either build absent fails) |

Forecast, written first: 2 and 3 pass. 1 is uncertain (two of three tuning seeds would have passed at step 30,000).
4 fails: with the earlier setting, six or ten movers died out in two of three tuning seeds before they got going.
5 fails. 6 fails: in tuning, evolved bodies laid their motor last, so they sat and sipped while growing and moved
only as adults, and bodies with a motor took about as much drift as ground.

Not tested: a second set of fresh seeds for anything that passes; other drift shares (tuning says the wall is lost
again at 224).
