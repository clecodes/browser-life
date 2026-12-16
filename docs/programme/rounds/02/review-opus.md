# review-opus · Claude Opus 5.5

**Verdict: the screen fails. The hypothesis is rejected in both substrates.**

- **The direction is reversed.** Against full, one-hop is lower on every structural metric, and every interval excludes zero on the wrong side. Productive is −0.07 [−0.11, −0.035] seeded and −0.70 [−0.75, −0.66] wild.
- **Seeded short vs shuffled is zero with interval [0, 0].** That is a floor effect, not a gain. Seeded short barely keeps any structure (cycles 0.005, live 5.5 vs 38).
- **The wild gain over shuffled is real but not interpretable.** Shuffled is not matched on dose. Fired is 6.9 vs 15.8 seeded and 14,637 vs 16,441 wild, so its random nonlocal cuts may simply fragment more.
- **The score favours turnover.** Full wins by rebuilding after flashes (youngest < 48). That is repair, not extension.
- **Planned outputs are missing:** hexagon share, size distribution, early-to-late comparison, grains at the end, and the views. Births and breaks are logged but not tabulated.
- **Code risk:** `shuffled` runs `short` and then `propagate` on the same `s`. If `propagate` changes state, it is applied twice.

Supported claim: full reach beats one hop.
