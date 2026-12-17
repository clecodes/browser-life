# Round 18 Observation — `devnet` (Variable-Length Developmental Regulatory Grammar)

## 1. Fixed-Dimensional Genomes Limit Open-Ended Morphological Innovation

Across Rounds 1–17, every organism's genome has had a **fixed vector of parameters** (fixed 4-parameter capsule tree `budN, angle, aspect, axialBias` + fixed 2-slot `ax/lat` tissue mixes). While fixed-length genomes can optimize along pre-declared axes, they cannot grow new modular body parts, duplicate and diverge appendages, or expand developmental complexity over evolutionary time.

## 2. Variable-Length Modular Developmental Grammar Under Conserved Mass Budgets

In real evo-devo (Hox clusters, crustacean appendage diversification, arthropod tagmosis), morphological complexity arises from **gene duplication and divergence** inside a variable-length developmental program:
- Each organism carries a **variable-length ordered list of developmental rules/modules** (`1..8` modules, founder starts minimal with `len = 2`: just a 1-module body + 1-module appendage!).
- Each module specifies a `(parentSlot, attachAngle, aspect, tissueMix[5], massThreshold)` — firing sequentially as the organism accumulates conserved structural matter!
- At reproduction, in addition to point mutations, **structural mutations** occur:
  - **Module duplication** (`len < 8`): copies an existing module (which can subsequently diverge by mutation — classic Ohno neofunctionalization!).
  - **Module deletion** (`len > 1`): drops a module.
- Crucially, **every additional expressed module pays real conserved costs**:
  - Structural matter is strictly conserved (each grown segment consumes real assimilated mass units).
  - Transcriptional/regulatory upkeep increases linearly with genome length (`burn += 0.005 * modules.length`), whether expressed or unexpressed!

## 3. Question for the Round 18 Council

When clonal founders start with a **minimal 2-module genome** inside a patchy, multi-trophic tank (with sunlit shafts, flora, detritus, and predation), does **duplication-and-divergence of a variable-length modular developmental grammar** evolve genuinely **higher functional module diversity (`effectiveModules`), larger morphological disparity, and superior fitness** compared to:
- **`fixed_genome`** (length frozen at `2` modules — tests whether variable length unlocks adaptive body plans!),
- **`neutral_duplication`** (duplication/deletion occurs identically with identical genome-length upkeep, but only the first 2 modules are physically expressed — controls for pure neutral genome bloat!), and
- **`uniform_world`** (tests whether ecological heterogeneity drives modular complexity)?
