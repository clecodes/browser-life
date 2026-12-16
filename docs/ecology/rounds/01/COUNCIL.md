# Round 1 — Independent Council Deliberations

Four independent council workflows (representing all 8 required perspectives across 3 distinct model families) generated proposals independently before seeing one another's conclusions.

## Seat Pair 1 — Morphogenesis & Developmental Systems + Wildcard Thinker (Gemini 4 Neon)

**Core Thesis:** *Ban the labeled dial.* Putting `depthPref` or `dietPref` in the genome reduces Round 1 to a multi-armed bandit with labeled knobs rather than emergent specialization.

- **Morphogenesis & Development:** Replace scalar `mass` with conserved integer tissue compartments (*Structure*, *Buoyancy/Reserve*, *Motile*, *Gut*) governed by a heritable allocation rule routing newly eaten mass. Produces ontogenetic juvenile→adult niche shifts naturally (small buoyant propagules drift in currents before developing dense adult tissue) and bridges cleanly to multi-segment morphogenesis in Round 4 via an adhesion toggle on budding.
- **Wildcard Challenge:** Derive depth, diet, and plant relationships purely from *hydrostatic biophysics* and *material mechanics*:
  - Depth from tissue density + drag + thermal/plant-wake equilibrium (no `y*` gene).
  - Diet from physical **toughness** and **assimilation latency** (no food-type switch).
  - Physical entanglement: dense *Structure* simultaneously enables shearing tough leaves AND sinks the consumer into the plant canopy's low-drag shade; overgrazing shrinks plant `mass`, reducing `field.shade` and `field.drag` and destroying the grazer's own shelter.

## Seat Pair 2 — Physics & Dynamical Systems + Scientific Skepticism (Codex GPT-6.1 Sol)

**Core Thesis:** *A finite-material feeding apparatus coupled to buoyancy, with strict separation of conserved matter and open chemical energy.*

- **Physical Mechanism:** Replace all `Kind` species with one consumer carrying structural biomass, gut contents, chemical energy, and inherited allocation fractions summing to a fixed structural budget (*filtering surface*, *dense crushing apparatus*, *cellulose-processing tissue*). Overdamped force balance: `velocity = local current + (thrust + buoyancy) / drag`. Food carries measurable physical properties (particle size, fracture resistance, cellulose fraction, remaining chemical energy).
- **Critical Energy Catch:** Matter is strictly conserved; chemical energy is tracked separately. Photosynthesis spends incident light to recharge plant energy; waste retains only unextracted energy so eating spent waste cannot perpetually recharge consumers.
- **Experimental Validity Traps & Controls:**
  1. Scripted spatial sorting masquerading as evolution → paired mutation-disabled control + common-environment descendant assay.
  2. Environmental tracking masquerading as heredity → shuffled-heredity control (offspring copies random living adult's allocation) + reciprocal transplants / inverted food gradients.
  3. Transient drift / cherry-picking → preregistered multi-seed panel with reserved confirmation seeds, counting extinctions and failed splits honestly.
- **Skeptic's Caution:** "A universal apparatus cannot simultaneously maximize capture area, fracture force and digestion throughput under this budget. **That does not make a viable generalist impossible.** If generalists win, accept that result."

## Seat Pair 3 — Evolutionary Theory & Artificial Life + Ecology & Behaviour (Claude Opus 5.5)

**Core Thesis:** *Accelerating (convex) Levins trade-offs + negative frequency dependence from resource depletion drive evolutionary branching, provided population size is large enough to beat drift.*

- **Minimal Genome Proposal:** Three integers: `h` (preferred height, with short local sensing radius ~256 so depth matters), `j` (jaw 0..15 with quadratic capture trade-off `(15-j)²/225` vs `j²/225`), and `S` (division mass 8..64). Temperature- and effort-dependent metabolic cost makes warm sunlit surface expensive and the cold bed cheap.
- **Critical Ecological / Drift Catches:**
  1. Shallows holds only ~3,300–4,310 total matter units (~60–120 consumers if S=16), where genetic drift can swamp weak selection — scale matter appropriately if drift dominates.
  2. Overgrazing collapse risk unless plant roots retain an ungrazeable refuge (`mass >= 37`).
  3. Linear trade-off control: under linear `(15-j)/15` vs `j/15`, a generalist should win; if clusters still form, the trade-off isn't driving branching.
- **Minority Hypothesis Held in Reserve:** *Cross-feeding on sinking waste* (Rosenzweig et al. 1994) — a guild living beneath dense upper consumers feeding on their falling waste may branch before any plant-associated guild! Always track full diet signatures (`bloom`, `leaf`, `waste`, `carcass`) rather than only depth.

## Seat Pair 4 — Visual Design & Aquarium Experience + Computational Architecture (Codex GPT-6.3 Astra)

**Core Thesis:** *One continuously parameterized procedural anatomy honestly expressing physical/heritable state, running on a DOM-free deterministic kernel.*

- **Procedural Anatomy:** 6-section curved spine generating dorsal/ventral Bézier contours, fin attachments, translucent internal buoyancy bladder, projecting mouth/gape/filter apparatus, caudal fan, and translucent gut tinted by ACTUAL recent assimilated diet (leaf emerald, bloom gold, detrital amber). Fixed visual transfer functions across seeds and generations — never normalize colors to current population or assign species palettes.
- **Visible Life History:** Small translucent juveniles filling out with growth; waist-constriction division splitting actual mass; death fading pigment and sinking a carcass that fragments into real detrital motes; jaw closing on actual bite contact with fading ring.
- **Architecture:** DOM-free deterministic `core/` with typed-array/fixed-point/counter-PRNG reproducibility shared identically across Vite browser, offline standalone HTML, and fast headless Deno experiments.

## Key Disagreements Resolved in Plan

1. **Labeled depth dial (`h`) vs Hydrostatic buoyancy equilibrium:** Opus proposed explicit `h` for analytical simplicity; both Wildcard and Sol strongly rejected labeled depth dials. **Resolution:** Adopt hydrostatic buoyancy from physical tissue allocation (no `h` gene!), keeping local sensing radius short as Opus emphasized.
2. **Single-currency matter vs Dual matter/energy ledger:** Opus proposed matter-only shedding for simplicity; Sol flagged that matter-only permits perpetual waste recycling. **Resolution:** Adopt strict integer matter conservation PLUS an explicit open chemical energy ledger where waste carries strictly diminishing unextracted energy.
3. **Static allocation vs Full developmental routing network:** Morphogenesis proposed full environmental-response routing; Skepticism warns against conflating plasticity with heredity in Round 1. **Resolution:** Use heritable tissue allocation simplex (`filter + jaw + gut + float = 16`) plus heritable `divMass`, with ontogenetic mass growth (small drifting juveniles → full adults) providing a clean developmental bridge to Rounds 4–5 without confounding Round 1's heredity test.
