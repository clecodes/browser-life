# review-opus · Claude Opus 5.5

**Verdict: the three spatial contrasts pass, but joint reconstruction fails. The supported claim is narrower than "the water remembers its shape."**

- **Contrasts:** At +960, original beats permuted and blank (both lower bounds 0.0625). Shifted beats blank in shifted coordinates (lower bound 0.31). Mixed beats mixedBlank (lower bound 0.031). Joint excess has a lower bound of −0.022, so it fails. The plan says this was a separate test, so there is no primary pass that implies cooperation.
- **Effect size:** Recovered rank is 0.19 cycles of 8.25 possible, about 6 cycles across 32 seeds. Rank largely tracks hit count: 143 hits against 39 for permuted. Equal-count random subsets already give 0.068. A trace addresses an edge by construction, so this is edge-level readout, not geometric memory.
- **Shifted recovers more:** Shifted reaches 0.56 cycles, more than original's 0.19. That points to site receptivity, not a memory of the original shape.
- **`fresh960` equals `rank960` in every arm:** Either every cycle is made entirely of new grains, or the metric is broken. Verify it before reporting.
- **After the trace runs out (0.44 cycles at +1920):** Hard bonds last about 2,200 ticks, so this is persistence. It is not re-transmission.
- **"All bonds break" is not strictly true:** Bonds made by the ordinary contact trials later in the washout tick survive it.
