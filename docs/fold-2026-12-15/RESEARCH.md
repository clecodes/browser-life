# Mechanics research used for the Fold spec (2026-12-15)

Gathered by a read-only researcher; sources linked. What the design took from it:

- **Wrinkle wavelength is set by stiffness, not by how much growth there is.** Stiff film on a soft bonded substrate:
  λ = 2πt·(μ/3μs)^(1/3) (quoted in Tallinen et al. 2014, https://doi.org/10.1073/pnas.1406015111). On a locally
  responding (fluid-like) foundation the exponent is 1/4 (Holmes 2010, secondary source, not checked against
  Pocivavsek 2008). Gut looping, Savin 2011 (https://pmc.ncbi.nlm.nih.gov/articles/PMC3335276/): the wavelength does not
  depend on growth strain, the loop radius does. So for a bead ring: bending modulus against the grain bed's stiffness
  sets λ; the growth ratio sets whether it buckles and how sharp the folds get.
- **Growth mismatch thresholds.** Tallinen 2014: creases start at a tangential expansion of about 1.29; a stiff layer on
  soft gives smooth wrinkles, similar moduli give gyri and sulci. Wrinkles localise into folds once compression passes
  about a third of the wavelength (Pocivavsek 2008, via abstract). Hence S2 grows the wall to 1.6×.
- **No published law for a ring confined by loose grains.** Everything above is for bonded layers. S2 is therefore a
  real test, not a formality.
- **Generative differential growth** (Hoff's differential-line source, Lomas's Cellular Forms paper): linked attraction,
  non-linked repulsion within a radius, random or food-driven splitting. Without repulsion the form degenerates (Lomas).
  Nested folds are not explained by any source; the researcher's inference is that they need a growth zone or a length
  that changes during growth.
- **Sorting and engulfment.** Symmetric adhesion with an ordering of tensions against the medium gives a fixed
  inside/outside order (Steinberg; Glazier and Graner regimes via a teaching exercise whose sign convention the
  researcher could not verify). Asymmetric matrices give motion, not stable nesting. Hence a symmetric matrix.
- **Confined elastic wire** (Stoop, Wittel and Herrmann 2008, https://ar5iv.arxiv.org/html/0808.2398): friction and
  plasticity, not stiffness over radius, decide spiral versus loop cascades. Our struts have no friction or plasticity,
  so expect spirals, not labyrinths.
- **The outside system in the clips:** nothing published beyond its author's short replies (site and public repositories checked). A prompt for ideas only.
