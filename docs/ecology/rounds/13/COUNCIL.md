# Round 13 Council — `burrow` (Private-Goods Micro-Shelters, Reef Holdfasts & Adaptive Engineering)

## Seat 1: Ecosystem Engineering & Evolutionary Ecology (Claude Opus 5.5)
- **Club goods, not public goods:** Replace voxel-wide calm water with localized calcified mounds `{M, r_pore}` on the seabed. Body radius `r_b = 44 + 6·mass`.
- **Anonymous pore sizing:** Secretion `s ∈ 0..5` debits body mass + `3s` energy and updates `r_pore ← floor((r_pore·M + r_b·s)/(M+s))` without storing any builder ID.
- **Rival shelter & storm holdfast:** Finite slot cap `floor(M / 8)` filled by nearest eligible bodies (`r_b ≤ r_pore`). Predators with `r_pred > r_pore` are geometrically blocked from mouth contact with tucked occupants. During episodic storm shear (`u_s`), bodies touching a mound (`M ≥ 8`) anchor up to bounded holdfast strength; unanchored bodies are swept away from food patches.
- **Pre-registered 4 arms (`1301..1308`, 30 days):** `evolve`, `ghost_reef` (identical costs/debits/erosion, zero physical effect), `static_reef` (pre-built conserved mounds, secretion disabled), `calm_world` (`u_s = 0`). Primary endpoint: `Δ meanSecrete (evolve − ghost_reef)` 95% CI > 0.

## Seat 2: Physics, Conservation & Skepticism (Codex Sol 6.1, High Effort)
- **Strictly anonymous geometry:** Never consult builder, lineage, or secretion identity. Enforce finite cavity capacity (`M >> 3` slots), geometric size admission (`r_b ≤ r_pore`), and geometric predator aperture occlusion (`r_pred > r_pore`). Holdfasts apply bounded counter-drag forces strictly on substrate contact and break when storm drag exceeds holdfast strength; zero survival multipliers or immunity flags.
- **Exact matter ledger & guaranteed lifeless dissolution:** Assert `ΣN_cell + ΣbedSediment + Σburrows.mass + Σsites.mass + Σsnow + Σbodies + Σguts === TOTAL_MATTER`. Use deterministic fractional remainder accumulation for erosion so even a 1-unit deposit dissolves completely to `0` in bounded time in a lifeless tank (explicit unit test).
- **Honest rendering:** Draw actual calcified arches, apertures sized to `r_pore`, tucked occupants, and storm-shear sway faithfully.
