# plan-opus · Claude Opus 5.5

**Verdict: the controls are sound, but the primary endpoint probably can't fail informatively.**

- **Controls are well matched.** The schedule averages exactly 100/1024 per tick ((4·144 + 388·48)/192). The permuted arm keeps the same values and changes only their timing, and the type-blind arm separates the effect of exact complement matching.
- **The burst may count as a release by itself.** A survival rate of 0.621 per tick for 48 ticks leaves about 10⁻¹⁰ of rungs. Every burst therefore disconnects every pair at once, which can produce "releases" that were never true transfers.
- **The baseline is near zero.** Shuttle made five depth-two lines in 24 worlds. Mean counts that are mostly zeros, with a 95% bootstrap bound, will be driven by one or two worlds.
- **"Late" is not defined** in ticks or periods.

**Smallest decisive revision:** before seeing outcomes, set the primary endpoint to the number of worlds with at least two serial releases. Each counted copy's new links must form during a 144-tick quiet window after its template's release. Confirm on dev seeds that controls aren't at zero.
