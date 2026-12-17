# Round 21 Observation — `holdfast` (Site-Fidelity Sessile Reef Builders & Local Accretion)

## Starting Point (From Round 13 `burrow` & `NEXT-PROGRAMME.md` §1)

In Round 13 (`burrow`), anonymous calcified micro-shelters with `r_body <= r_pore` occlusion and storm holdfasts worked strongly when pre-built (`static_reef`: `514.8` blocked attacks/run, `34.0%` storm anchoring), yet self-built `evolve` failed to nucleate (`40.6` endpoint mean reef mass vs `204` in `static_reef`; `meanSecrete = 1.187` vs `1.200` in cost-matched `ghost_reef`, `Δ = -0.014 [-0.129, +0.114]`).

**Root cause diagnosed:** Builders were continuously mobile across `256u` grid cells while secreting `1–5` units every `64` ticks, dispersing `1,693` deposited units across dozens of cells where background erosion dissolved them before any single mound crossed the functional shelter threshold (`M >= 8`).

## Hypothesis for Round 21 (`holdfast`)

If bodies carry a heritable **sessile anchoring trait (`anchor`)** allowing them to attach physically to a seabed micro-site (`128u` resolution, zero builder/lineage IDs — 100% anonymous occupancy!) and **deposit conserved calcium directly onto their occupied micro-site** while grazing/photosynthesizing in place, then site-faithful local accretion will cross the shelter nucleation threshold, block predation, resist storm shear, and select for higher `secrete` above cost-matched `ghost_reef` and `mobile_only`!

## Pre-Registered Controls (`8` Unseen Seeds `2101..2108`, 30 Days)
1. `evolve`: site-faithful anchoring + local conserved calcification + anonymous `r_body <= r_pore` occlusion + storm holdfasts + abiotic erosion to `0`.
2. `ghost_reef`: identical anchoring, secretion matter/energy debits, and abiotic erosion, but reef mass grants ZERO occlusion and ZERO storm-shear holdfast protection.
3. `mobile_only`: identical calcification and protection rules, but anchoring disabled (`anchor` unexpressed, reproducing R13's mobile dispersion).
4. `static_reef`: pre-built non-eroding shelters (`secrete` unexpressed neutral drift).
