# council-architect · Claude Opus 5.5

## Round 09: two ideas

**1. Sign-reversing selection on rung strength (heredity test).** Give each letter pair its own rung break rate: A·B rungs break at 1/1024 and C·D rungs at 4/1024. That makes rung strength a heritable trait carried by the sequence. Seed matched mixes of strong and weak triples. Strong duplexes should last longer but release more slowly.
- **Prediction:** in a hot bath, the strong-rung share of late serial releases rises. In a cool bath, the sign flips because strong strands fail to separate. A shuffled-strength control, with rates permuted per seed, should show no reversal.
- **Conservation check:** grain count per type and free plus used ports stay constant on every tick.

**2. End-only zipper growth (radical alternative).** Allow a new child lateral bond only beside an existing child link that already has a rung. Each new rung also halves the break rate of its neighbour. Copying then runs letter by letter like a ratchet, so the whole word never has to line up at once.
- **Prediction:** at least two serial six-letter events in at least two worlds. Copy time should grow with word length. Allowing bonds anywhere along the chain should drop serial six-letter events back to zero.

**Representation:** treat the transient duplex, not the word, as the unit that gets copied.
