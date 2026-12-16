# Round 1 — Observation of Baseline (Shallows)

**Date:** 2026-12-13  
**Reference world:** `apps/lab/src/shallows/` (`codex/shallows`, commit `9459bbae`)  
**Live observation:** Observed at `http://localhost:5347/shallows/` (1280×800 viewport, daylight & night cycles, Field Guide opened) + 40,320-tick deterministic baseline run (`deno run --no-lock docs/shallows/observe.ts`).

## 1. Experiential Assessment (Unaided Aquarium View)

**What is compelling:**
- **Immediate ecological legibility:** Within seconds of opening the tank, the viewer sees vertical structure — sunlit upper water, tall swaying ribbon gardens on flanking banks, schools of silver/gold fry cruising mid-to-upper lanes, deep-bodied striped grazers dipping into plant tips, pulsing translucent moon jellies glowing bioluminescent at night, a sleek striped lancer patrolling and scattering schools, and orange shrimp combing the sandy floor.
- **Tangible physical atmosphere:** Rotating sunbeams, caustic bands on the sand, day/night light shifts, tidal current sway in the ribbon blades, depth-layered silhouettes, and subtle bite rings create a genuine sense of a living shallow reef.
- **Strict material closure:** Every unit of matter (`4,310` total in the 40,320-tick run: `20,216` plant growth units, `7,160` bloom meals, `2,379` leaf bites, `1,958` waste meals, `262` scale bites, `2,144` lifted feed particles) is conserved down to the single integer unit.

**What appears artificial or stagnated:**
- **Frozen cast (no life cycle):** The exact same 46 individuals (`32` shoal, `6` grazer, `4` shrimp, `3` jelly, `1` hunter) swim forever. Nobody grows from juvenile to adult, nobody reproduces, nobody starves or dies, and no new lineage can ever appear or disappear.
- **Hardcoded species walls:** Every ecological role is authored in `if (m.kind === ...)` branches:
  - Fixed lookup table `traits[kind]` sets initial mass, speed, bite reach, and digestion rest.
  - Hardcoded diet gates: grazers only consider `sites` (`mass >= 53, y >= 380`); hunters only consider `shoal` (`mass >= 12`); shrimp only consider `snow` with `y <= 485`; shoals ignore `waste` and `y < 740`.
  - Hardcoded vertical corridors: `shrimp` clamped to `y ∈ [86, 440]`, `shoal` to `[605, H-325]`, `jelly` to `[800, H-325]`, `grazer` to `[390, H-325]`.
  - Four preset `schools` hold hardcoded target `(y, z)` lanes and permanent membership.
- **Unlinked anatomy:** Visual bodies in `anatomy.ts` are bespoke SVG illustrations indexed by `m.kind` and `m.id % 3`, not expressions of continuous physical or heritable state.
- **No metabolic cost of living:** Swimming fast, turning hard, and staying large cost zero energy. Waste is shed only stochastically when `m.mass > traits[kind].mass - 6`, guaranteeing immortality.

## 2. Primary Gap for Round 1

Before attempting any claims about emergent locomotion, morphogenesis, or complex food webs, we must cross the threshold from a **designed diorama** to an **evolving ecology**:
1. Eliminate `Kind`, preset `schools`, hardcoded diet gates, and hardcoded depth corridors.
2. Introduce a **minimal viable mechanism for heritable variation, conserved-matter reproduction, and starvation mortality** — separating strictly conserved **matter** from open **energy** flow (sunlight → plants → food → consumer metabolism → heat dissipation).
3. Test whether a single initially homogeneous population spontaneously diverges into **visibly recognizable, heritably distinct ecological specialists** across depth and resource type (canopy/bloom, plant-foliage grazing, benthic detritus scavenging) — with procedural anatomy honestly reflecting each organism's actual physical state.
