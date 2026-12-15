# council-development · Sol 6.2 (High)

## Round 9 — Make jaw closure take time

I’d stake round 10 on **Veer**. Its particle grazers and hunters have persisted across seeds. I’d test whether they can coexist after replacing the authored rule that food smaller than half the gape slips out.

Keep Veer’s plants, identical founders, inherited gape and division size, and whole swallowing. Let any object of width `w ≤ g` fit a gape `g`. After swallowing, block the next bite for `10 × swallowed oil + (g − w)²` ticks, using the integer widths at capture. The extra time represents closing and resetting the jaw through a longer stroke. Use the existing bite timer and oil ledger. Every target follows the same rule.

A gape of 32 takes 266 ticks to reset after a particle. At the smallest body that can have that gape, expected basal burn over those ticks already exceeds the particle’s entire oil. The same jaw can swallow an eight-oil body of width 32 and reset in 80 ticks. A smaller jaw can take particles cheaply and cannot fit that prey. A generalist could still switch as it grows or shrinks. Whether that strategy displaces both specialists is part of the test.

## Test and decision

Pair the new rule against unmodified Veer on eight fresh seeds. Fork both arms at day 150 with mutation off. Require at least ten grazers getting over 80% of their retained oil from loose food and ten hunters getting at least 20% from bodies other than their own young, daily on days 451–550. Use the same diet measures in both arms. Check feeding histories between divisions to see whether the apparent specialists are successive stages of the same inherited gape and division size.

Use the new rule in round 10 if both the live tank and its stopped copy pass on at least six seeds, with distinct feeding histories across division cycles. Drop it if either requirement fails, including if wide mouths keep wasting bites on particles while the paired controls retain hunters. In that case, ship unmodified Veer.

Through the glass, small jaws should flick at drifting grains while larger jaws occasionally engulf a body. In either tank, draw the jaw opening to scale and animate the bite when the grain or prey disappears. With the new rule, show the longer reset after a loose fit so the viewer can see the cost.
