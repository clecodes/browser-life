# Next Research Programme Proposal — Breaking the Five Bottlenecks Discovered in Rounds 1–10

Rounds 1–10 built a 100% zero-oracle, exact-integer-matter 3D aquarium that reliably evolves multi-trophic food webs, regional organ compartmentalization, spatial cross-feeding, and strong cohort adaptation — while cleanly exposing **five concrete physical bottlenecks** that blocked chemotaxis (R6), active collective behaviour (R7), adaptive habitat engineering (R8), multicellular individuality (R9), and unbounded open-endedness above a neutral shadow (R10).

Each proposed phase below targets one exact failure mode with a falsifiable mechanism and pre-registered control.

---

## Phase 1: Sub-Cell Continuous Sensory Fields & Obligate Heterotrophic Foraging (Fixes R6 & R7)

**Why R6/R7 stalled:** Chemical plumes and 3D wakes lived on `512u` cells (roughly 5–8 body lengths wide), so left/right whiskers rarely straddled a real gradient, while ubiquitous pelagic photosynthesis let blind cruisers thrive without steering.

- **Mechanism:**
  1. Introduce **sub-cell continuous kernel sampling** (Gaussian plume/wake evaluation over nearby spatial-hash emitters within `384u`, strictly local and body-frame projected, zero target IDs) plus **directional bilateral mechanoreception** (velocity-difference projection across left/right lateral-line sensors, giving real neighbor heading cues).
  2. Test a **low-light / patchy-oasis regime** (narrow lit shafts + benthic carcasses) where blind cruising has measurably lower survival than gradient following.
- **Falsification test:** Evolved populations must beat `blind_random` AND `replay_shuffled_sensors` on meal conversion rate and survival on unseen seeds, and show true signed chemotactic attraction (not just undirected mirror reversal) plus active wake-mediated alignment exceeding `social_sensors_off`.

## Phase 2: Size-Refuge Predation & Hydrodynamic Reynolds Advantage (Fixes R9 Multicellularity)

**Why R9 stalled:** Attached zooids paid tether energy and drag without gaining a nonlinear survival or foraging return over solitary daughters.

- **Mechanism:**
  1. Make **predation gape-limited by connected colony diameter** (not single-zooid mass): a predator's jaw must exceed the target component's effective span to swallow/bite it, creating a genuine physical size refuge from gape-limited predators (mirroring experimental *Chlorella* / *Chlamydomonas* multicellularity under phagotrophic predation).
  2. Couple **aligned multi-zooid chains to reduced per-zooid form drag** via wake drafting along actual tether geometry, giving colonial swimmers a real hydrodynamic efficiency gain.
  3. Add **germ-line propagule dispersal** (single-cell spore release from a somatic colony) so colonies reproduce at the colony level rather than merely fragmenting.
- **Falsification test:** Compare `evolve` (with gape-limited predation) against `predation_off` and `adhesion_off`; require `col3Frac > 0.25`, evolved `stickProb` cleanly above `adhesion_off` drift, and demonstrably higher colony-level fecundity when soma/germ differentiation is active vs `diff_off`.

## Phase 3: Private-Goods Micro-Shelter & Selective Attachment (Fixes R8 Ecosystem Engineering)

**Why R8 stalled:** Calcified reef mass modified an entire `512u³` cell uniformly, making reef building a pure public good immediately exploited by non-secreting free riders.

- **Mechanism:**
  1. Model **discrete micro-burrow / pore geometry** on the seabed where a builder's deposited calcium creates a localized **pore aperture matched to the builder's own radius**, physically blocking larger predators from entering while allowing small builders (and their kin/offspring tethered or born in the burrow) to shelter inside.
  2. Make **benthic attachment / holdfasts** resist storm shear strictly on reef or rock surfaces, giving calcified crusts direct private retention value during conserved upwelling storms.
- **Falsification test:** Compare `evolve` against cost-matched `ghost_reef` and `static_reef` under episodic storm shear; adaptive secretion succeeds only if `evolve` maintains significantly higher `secrete` than `ghost_reef` and builders retain higher local survival than non-secreting invaders.

## Phase 4: True Multi-Habitat Lifecycle & Developmental Plasticity (Fixes R5 Metamorphosis)

**Why R5 stalled:** Juveniles and adults lived in the same well-mixed pelagic/benthic column, so paying remodeling costs to change body plans was always inferior to direct development.

- **Mechanism:**
  1. Couple **dispersal vs settlement**: small, buoyant pelagic larvae disperse across patchy lit oases or separate reef columns on surface currents, then settle onto reef/benthic holdfasts where a radically different sessile/crawling adult morphology maximizes local nutrient/photon capture or pore-guarded grazing.
  2. Allow **cue-gated metamorphosis** (triggered by local substrate/reef contact or nutrient concentration rather than mass alone), retaining paid remodeling energy.
- **Falsification test:** Contrast patchy, disturbance-reset oases against a uniform well-mixed control; paid metamorphosis must be positively selected (`activeMetaFrac` exceeding `no_ontogeny` drift) in patchy habitats while remaining purged in uniform habitats.

## Phase 5: Unbounded Phenotypic Space, Genotype-to-Phenotype Compositional Grammars & Reciprocal Open-Endedness Assays (Fixes R10)

**Why R10 stalled on open-endedness:** Fixed-length 25-gene genomes with bounded integer slots saturate their reachable trait space within ~30–60 generations, so once major trophic niches fill, subsequent turnover cannot exceed realized-pedigree neutral diffusion.

- **Mechanism:**
  1. Replace fixed tissue/gene slots with a **variable-length gene-regulatory / developmental graph** (duplication, deletion, cis-regulatory binding, modular appendage subtrees, and variable-size neural/sensory motifs) so phenotypic dimensionality itself can expand under conserved construction budgets.
  2. Introduce **co-evolving chemical signaling / toxin-detoxification matchings** (hash-based molecular lock-and-key chemistry with conserved metabolic synthesis cost), creating genuine Red Queen arms races where yesterday's optimal genotype is no longer optimal tomorrow.
  3. Upgrade the open-endedness benchmark to **WebGPU-accelerated 500-day ensembles (`~500,000` ticks)** with:
     - Realized-pedigree shadow genomes **plus** true **lineage-tracked ancestor-vs-descendant reciprocal tournaments** (competing Day `T` vs Day `T − Δ` across BOTH Day `T`'s and Day `T − Δ`'s ecological states), and
     - **Novel-functional-innovation rate** (strictly separated from Bedau–Packard's cumulative-window `A_new` artifact identified in Round 10 `stasis`).
