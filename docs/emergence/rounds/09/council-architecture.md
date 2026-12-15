# council-architecture · Sol 6.2 (High)

**Round 9.** Use Veer (`inert`). Give each emitted bloom mote width 12 or 16 equiprobably by a separate keyed draw. Both carry one matter unit. The paired control emits only width 16. Keep founders, inherited traits, even division, and whole swallowing when `width ≤ gape ≤ 2 × width`. Scraps stay width 16. Smaller bloom can feed narrower jaws and slips through gapes above 24, creating a tradeoff without naming a diet.

Run eight fresh paired seeds to day 300, forking each arm at day 200 with mutation off. Drop mixed bloom unless at least five seed pairs have both forms daily on days 201–300 in both mixed-bloom branches, with hunters also persisting in the paired Veer controls. Require ten grown bodies per form. Count narrow grazers with adult feeding gape below 16 and ≥80% of their own retained intake from bloom, and hunters with gape above 32 and ≥20% from non-offspring flesh.

**Layout and replay.** Keep dense, stable-order body and mote arrays, integer fields, persistent IDs, and one width flag per mote. Reuse typed-array cell heads and next indices for the 546-cell grid. Refresh water, grow plants, drift and settle motes, then bucket. In tick-rotated order, bodies seek, swallow, steer and burn. Apply movement and division afterward, then release carrion and compact stably. Earlier bites affect later bodies immediately. Preserve ID tie breaks and keyed draws. Snapshot ordered state, heat, tick, stream and serial. Check the exact sediment + plant + mote + oil sum and replay hashes at checkpoints. [Model](/Users/nicholas/develop/browser-life-emergent/apps/lab/src/emergence/r08/model.ts)

**Budget.** At 350 bodies and 1,000 motes, two 27-cell scans imply roughly 47,000 candidate visits per tick under uniform occupancy. Measure crowding. Target ≤4 ms/tick in the browser, rendering independently. The panel costs 6.14 million ticks, requiring 1,710 ticks/s aggregate for a one-hour run.

**Inheritance check.** Fork one mutation-off snapshot twice. Swap genomes between equal-oil, mutually viable grazer–hunter pairs in one copy. Keep positions, IDs and feeding clocks in both. Compare newly retained food by recipient over one day. A diet shift toward the donor’s pattern supports inherited difference. Persistence at the recipient’s site supports environmental sorting.

**Round 10.** Stake it on Veer today. Add mixed bloom only if it passes. Show particle size, actual gape, and gulp animations. Blend skin color by recently retained food so viewers can see grazing and predation through the glass.
