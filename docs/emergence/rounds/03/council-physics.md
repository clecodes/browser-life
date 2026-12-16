# council-physics · Sol 6.2 (High)

## A rigid suction mouth

Replace Lime’s bone-gated bites and pursuit with a mouth of inherited integer width \(w=1\)–\(4\). Founders all start at width 2. At birth, width can mutate by one step at Lime’s existing rate. Keep smell-following, wandering, buoyancy, and Lime’s fullness and division gates.

At each feeding opportunity, pulse into the cell immediately ahead. A packet containing \(n\) units of matter has width \(d=\lceil\sqrt n\rceil\). It enters if \(d\le w\) and \(8d^2\ge 4bw^2\), where \(b\) is the number of bonds connecting it to its surroundings. The same test applies to a loose grain, an exposed plant tip, or an entire swimmer. Grow plant tips as single oil units attached by one bond. Release the existing shed oil in four-unit clumps, carrying remainders at the plant. Transfer whole packets in stable ID order and include widths, bonds, and remainders in the full-state hash.

**The trade-off is clearance versus pull.** The same pulse spreads across a wider opening. A width-one mouth can detach a tip but cannot admit a width-two clump. A wider mouth can admit the clump but cannot detach the tip. I choose the pulse strength relative to bond resistance and the shed clump size. Those choices set what each mouth can reach. Whether each resource renews fast enough to support a lineage, and whether crowding gives each lineage an advantage when rare, are open questions.

**Through the glass**, draw the actual mouth opening and show packets moving into it on capture. I’d expect narrow mouths working along plants, leaving visible gaps in the tips, and broad mouths intercepting clumps in the drift. The authored armour-and-mass predation ladder disappears. Plant cropping and scavenging remain possible through the same contact rule.

**Test** 12 unseen seeds through day 200. In exact forks, reduce each established mouth class to eight in turn, leave its matter at the removal sites, and keep mutation on. Compare with random removals matched as closely as possible for count and released matter. Over 60 days, require marked survivors’ descendants retaining that mouth width to grow faster per capita than their sham counterparts, with both classes still present. Require both directions in eight seeds. Run the same seeds with constant suction pressure across widths, keeping the fit test. Failure in either rarity direction defeats the coexistence prediction. Comparable recovery under constant pressure defeats the proposed explanation.
