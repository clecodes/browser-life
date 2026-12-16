# council-development · Sol 6.2 (High)

### One mouth with a fixed jaw lever

At budding, each offspring grows one jaw pair. An inherited integer \(w\), initially 2 in every founder, sets the lever geometry for life. It can mutate one step within 1–4 at the existing birth mutation rate. In one feeding stroke the jaws sweep \(w\) subcell units and pull with force \(\lfloor12/w\rfloor\).

Test only parcels that touch the jaw’s sweep. Transfer one parcel if the sweep can catch its measured motion relative to the mouth during the stroke and the pull meets its attachment load. Loose parcels have load 0 and leaf parcels have load 5. Live bodies release parcels at death. Every eight attempted strokes return one oil unit to sediment. Store stroke phase and the attempt counter in the hashed state and resolve simultaneous claims in stable body-ID order.

Widths 1–2 can tear leaves. Widths 3–4 can catch parcels that move three subcell units during a stroke. A single jaw cannot do both. Slow drift is available to either, so an intermediate form could still monopolize enough food to win. The author chooses the lever range, work budget, leaf load, and stroke cost. Those choices set which contacts can succeed. The water and the evolving population determine whether either feeding opportunity can sustain a lineage when rare.

This replaces bone-gated leaf biting, live predation, and steering toward the nearest edible target. Keep smell-following and wandering, water and bloom, buoyancy, and Lime’s division recipe and waiting rule. Through the glass I expect narrow jaws tugging visibly at leaf edges and broad jaws snapping at drifting grains. Draw jaw geometry and each stroke from body state. Whether those forms occupy different parts of the tank and recover when rare is the result.

### Test

On ten unseen seeds, run paired tanks with the lever trade-off and with the same jaws and costs but force 12 at every width. From each day-200 tank with both width groups, fork twice per group. Cull that group to eight in one fork and remove the same number of random bodies in the other. Deposit both elements at each removal site and keep mutation on.

Require both groups in at least seven of ten trade-off seeds to gain in absolute abundance through their marked survivors’ same-group descendants, with greater per-capita growth than in the paired random-removal fork by day 60, and both groups still present at day 120. A missed threshold defeats the coexistence prediction. Comparable recovery with fixed force defeats the proposed explanation.
