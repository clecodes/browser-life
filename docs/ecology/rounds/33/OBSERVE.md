# Round 33 (`signaling`) — Observe

## Context
Rounds 11 (`plume`) and 16/32 (`venom`/`armsrace`) gave organisms sub-cell chemical plumes and real chemical toxicity. In nature, defended prey evolve **conspicuous warning signals (aposematism)** so predators learn/evolve avoidance before paying poisoning costs — which in turn opens the door to **Batesian mimicry** (undefended cheaters mimicking the warning signal) and **aggressive sensory lures** (predators emitting food-like chemical cues to attract prey)!

## Physical design for Round 33 (`signaling`)
Keep strict **zero-oracle locality** and **exact matter/energy conservation**:
- Every organism carries a **paid, evolvable 2-channel broadcast signal** (`sigAmp ∈ 0..5`, `sigHue ∈ 0..7` quantized chemical/optical signature, paying continuous `sigAmp * C_SIG` metabolic energy every tick) plus an evolvable `toxinLoad ∈ 0..7` (paying `toxinLoad * C_TOX` upkeep every tick, inflicting real venom energy loss on biting predators!).
- Nearby observers sample the local sub-cell signal field (additive kernel sum over emitters within `384u`, noisy, zero target IDs or edibility flags!) via compact controller inputs (`sigLR, sigSum, sigHueLocal`) and evolve their own steering/approach/avoidance weights!
- No rule ever labels a body "aposematic", "mimic", or "lure" — those ecological strategies must be **inferred from realized joint distributions** of `(sigAmp, toxinLoad, jaw)` and behavioral approach/avoidance responses!

## Research question for Round 33 (`signaling`)
When paid broadcast signaling couples to conserved chemical defense (`toxinLoad`) and evolved local sensorimotor policies, does **honest aposematism (`corr(sigAmp, toxinLoad) > 0`) and/or Batesian mimicry (undefended signalers co-existing at elevated `sigAmp` matched to defended `sigHue`)** emerge above `signal_blind` (emitters still pay `sigAmp` cost, receiver signal inputs zeroed), `venom_off` (signaling active, zero toxin damage), and `signal_shuffled` (emitter `sigHue` randomized each tick) controls?
