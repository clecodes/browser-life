# Round 19 Observation — `symbio` (Cross-Kingdom Metabolic Symbiosis & Consortia)

## 1. Why Previous Rounds Showed Only Weak Diffuse Facilitation

- In **Round 7 (`web`)**, photosynthetic exudate and heterotrophic nitrogen release entered the shared 512u voxel field — open to every neighbor and free-rider, yielding only weak diffuse facilitation rather than tight partner fidelity.
- In **Round 9 (`colony`)** and **Round 14 (`gape`)**, clonal stolons linked genetically identical daughters (same metabolic profile), so internal sharing could not exploit **complementary cross-guild metabolism** (e.g., an obligate solar-harvesting autotroph paired directly with a mobile nutrient-recycling heterotroph/predator!).

## 2. The Symbiotic Consortium Hypothesis (Zooxanthellae / Lichen / Holobiont Physics)

Real marine ecosystems are dominated by **cross-lineage ectosymbiotic and endosymbiotic consortia** (corals + zooxanthellae, hydrothermal tubeworms + chemoautotrophs, dinoflagellate–ciliate consortia) where two **genetically distinct** lineages form a physical partner tether:
- **Host / heterotroph** swims, hunts detritus/prey, digests organic matter, and excretes concentrated dissolved nutrients (`N`) directly across the junction to its tethered partner.
- **Symbiont / autotroph** harvests overhead photons with high `photo` tissue and exports photosynthetic carbohydrate energy (`E`) directly across the junction to its tethered partner — **sequestered from free-riders in open water!**
- Crucially, **no species labels ("host" vs "symbiont") exist in the code!** Every organism inherits two continuous/discrete traits:
  - `dockAff ∈ 0..7`: propensity to form an inter-lineage physical partner tether upon close contact with an unrelated body (`founderId` distinct OR different `photo` balance — Wait: to keep it 100% anonymous and physically honest with zero lineage IDs, allow any two untethered bodies in contact whose `dockAff` roll passes to form a temporary conserved-cost partner tether, OR even better: let organisms also inherit a 4-bit `dockTag` + `dockAff`, so compatible partners can dock anonymously via physical contact without ever inspecting `founderId` or species tags!).
  - `exportE ∈ 0..4` (fraction of surplus energy exported across a partner tether) and `exportN ∈ 0..1` (whether digested/excreted nutrient transfers directly to a tethered partner below mass cap instead of leaking into the cell!).

## 3. Question for the Round 19 Council

Can **anonymous, conserved-matter/conserved-energy physical partner tethering with sequestered direct `E` ↔ `N` metabolic exchange** spontaneously evolve **cross-guild division of labour** (high-`photo`, high-`exportE` autotrophic partners tethered to low-`photo`, high-`jaw`/`gut` heterotrophic partners, measurable by negative partner-pair `corr(photo_A, photo_B)` and asymmetric bidirectional `E`/`N` flux!) compared to:
- **`partner_shuffle`** (randomly breaks/rewires partner links every 32 ticks — tests whether sustained partner fidelity is necessary!),
- **`exchange_off`** (tethering mechanics & energy costs stay identical, but direct `E`/`N` junction transfers go to open water instead of the partner — tests whether sequestered exchange drives symbiosis!), and
- **`solitary_only`** (no partner tethers; neutral drift baseline for `dockAff`, `exportE`, `exportN`)?
