# review-opus · Claude Opus 5.5

**Verdict: the primary test fails.** There is no evidence of serial transmission.

- **Primary vs criterion:** the plan needs two positive lower bounds. `serial` is paired−blind and paired−plain 0.125 [0, 0.29], and `early_serial` 0.083 [0, 0.21]. Both lower bounds are 0. Over both halves that is about 0.21 per world, roughly 5 events in 24 worlds, so it is descriptive only.
- **Depth:** the depth result, 0.21 [0.04, 0.375], is secondary. It reflects the same few events and doesn't rescue the primary.
- **Throughput:** separation is the bottleneck. 855 eligible completions lead to 14.9 releases, about 1.7%. Blind releases 4× more (61.9). Complementary rungs seem to hold child and template together.
- **Detector is sound on the main rules:** it requires the template link to exist when each child link forms, rejects docked links, requires release before the next copy, blocks reuse of earlier grains and counts each child once.
- **Detector gaps:**
  - Lineage is keyed only on the first grain. A released child inside a longer strand can't pass on its history, so serial copies are undercounted.
  - Relays are dropped, not reported separately as the plan asks.
  - Fidelity isn't reported.
  - `moved` partly reflects cluster size.
- **Unsupported claims:** heredity, "information moves", or higher order.
