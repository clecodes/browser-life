# Round 23 Observation — `brood` (Natal Nesting, Vertical Symbiont Transmission & Kin Viscosity)

## Starting Point (From R21 `holdfast`, R22 `endo`, and `NEXT-PROGRAMME.md` §1)

In Round 21 (`holdfast`), anchored builders released mobile daughters that drifted away (`age < 256` could not settle), preventing natal site inheritance. In Round 22 (`endo`), hosts could acquire tiny phototrophs horizontally (`dockAff`) and passively split residents on division, without an evolvable trait controlling **vertical fidelity** (actively packaging symbionts into daughters vs releasing free spores) or **natal burrow retention** (daughters settling inside the parent's calcified micro-shelter).

## Hypothesis for Round 23 (`brood`)

If organisms carry an evolvable **vertical transmission / natal philopatry gene (`broodBias ∈ 0..4`)** — governing (a) the fraction of a dividing host's carried endosymbionts packaged directly into the newborn daughter (strictly conserving residents without copying!) and (b) whether a newborn from a sheltered burrow attempts immediate natal retention inside the occupied burrow (subject to the same anonymous `r_body <= r_pore` and capacity `floor(M/8)` rules, zero lineage IDs!) — then vertical transmission will strengthen host–symbiont complementarity, raise `exportE`/`exportN`, and increase burrow persistence above `horizontal_only` and `neutral_brood` controls!

## Pre-Registered Controls (`8` Unseen Seeds `2301..2308`, 30 Days)
1. `evolve`: vertical symbiont packaging + natal burrow retention (`broodBias` expressed) + conserved `E↔N` exchange + anonymous micro-shelters.
2. `horizontal_only`: `broodBias` unexpressed (`0` vertical transmission on host division; daughters always eject mobile; symbionts must re-acquire horizontally).
3. `exchange_off`: identical vertical packaging & natal retention, but zero recipient `E`/`N` credit (donor debits matched).
4. `solitary_only`: all carrying & burrow occlusion disabled (`broodBias`, `dockAff`, `secrete` neutral drift).
