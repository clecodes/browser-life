# reflect-opus · Claude Opus 5.5

**What it establishes:** periodic tempering passes the primary test. Its lower bounds are positive against all five controls (0.875 to 3.21). The type-blind arm releases more (221.8) but makes almost no serial copies (0.08). So the effect depends on exact complementarity, not on melting.

**What it doesn't establish:**
- **The clock does the releasing.** `high` equals `serial` (4.08): every late serial release falls in a high-hazard tick. Seed sensitivity is limited, because the external pulse drives each release.
- **Nothing accumulates.** Late (4.08) is about equal to early (3.92). Depth is 2.25 and there are about 3 words per world. That is roughly one copy every six periods, and capacity doesn't increase.
- **Yield is low.** 4 serial copies against 136 exact triples.
- **Dose grouping matters.** Same-dose 12-tick blocks recover about half the effect (2.33).

**Next change:** sweep the period (96/192/384 ticks) at a fixed duty cycle over 19,200 ticks. If serial copies per period stay constant, this is a kinetic pump. Count it as growth only if lines reach depth ≥4 and the late-to-early ratio rises above 1.
