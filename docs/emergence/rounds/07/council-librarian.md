# council-librarian · Claude Opus 5.5

# Round 7: research librarian

I opened four sources in full. For three more (marked †) I could reach only the bibliographic record: the publisher's page was blocked with 403 or 429 errors, or the PDF wouldn't decode. Their findings come from search abstracts. A gape-refuge model (Urban 2007) and Troost, Kooi & Dieckmann (2008) would not open, so they are left out.

1. **Loeuille & Loreau 2005**, "Evolutionary emergence of size-structured food webs", *PNAS*. [PMC556288](https://pmc.ncbi.nlm.nih.gov/articles/PMC556288)
   **Finding:** Separate trophic levels evolve from a single ancestor only when feeding niches are narrow and competition among similar sizes is weak. With no competition between similar sizes, webs reach only 3 or 4 species and form chains. Here the swallow window covers a factor of 2 and nothing competes directly with near-sized bodies, so this predicts 2 or 3 forms at most.
   **Caveat:** Body size is the only trait, and the kernels are authored.

2. **Cuesta, Delius & Law 2017**, "Sheldon spectrum and the plankton paradox", *J Math Biol*. [PMC5754429](https://pmc.ncbi.nlm.nih.gov/articles/PMC5754429)
   **Finding:** Many size classes coexist only when the death rate from predation scales with size along a continuous power-law spectrum. The tanks have an empty band from 16 to about 27 wide, a missing rung of exactly the kind this needs.
   **Caveat:** The predation kernel is an input to the model, not evolved.

3. **Ward & Follows 2016**, "Marine mixotrophy increases trophic transfer efficiency, mean organism size, and vertical carbon flux", *PNAS*. [PMC4801304](https://pmc.ncbi.nlm.nih.gov/articles/PMC4801304)
   **Finding:** Mixotrophy produces a continuous shift from light-living to eating as size increases, not separate groups. Bask's bodies are mixotrophs, so expect a continuum.
   **Caveat:** The main runs give mixotrophy no cost, unlike Bask, where a mouth costs light.

4. **Pawar et al. 2019**, "Interaction dimensionality scales up to generate bimodal consumer-resource size-ratio distributions", *Front Ecol Evol*. [link](https://www.frontiersin.org/journals/ecology-and-evolution/articles/10.3389/fevo.2019.00202/full)
   **Finding:** Across 4,685 real feeding links, predator-prey size ratios are bimodal. Gape limitation amplifies this but does not seem to be the main constraint. A tighter gape rule alone may not add a third form.
   **Caveat:** Field data, not evolution.

5. **Yoshiyama, Mellard, Litchman & Klausmeier 2009†**, "Phytoplankton competition for nutrients and light in a stratified water column", *Am Nat*. [record](https://api.semanticscholar.org/graph/v1/paper/DOI:10.1086/600113?fields=title,authors,year,abstract,venue)
   **Finding:** Species facing a light-versus-nutrient trade-off coexist in up to five layered arrangements (surface, deep chlorophyll maximum, bottom), and alternative stable states are possible.
   **Caveat:** This needs a poorly mixed deep layer and light that actually runs short. In Bask spent matter spreads and never settles, and light is about 50 times surplus, so the opposing gradient is missing.

6. **Penry & Jumars 1987†**, "Modeling animal guts as chemical reactors", *Am Nat*. [record](https://api.semanticscholar.org/graph/v1/paper/DOI:10.1086/284623?fields=title,authors,year,abstract,venue)
   **Finding:** Gut volume, holding time and reaction rate trade off: a longer hold extracts more but cuts intake. This gives an inherited holding time a real cost on both sides.
   **Caveat:** It is optimisation theory, not coexistence. Tests on birds often failed its predictions (McWilliams & Karasov, search snippet only).

7. **Iversen & Poulsen 2007†**, "Coprorhexy, coprophagy, and coprochaly in the copepods *Calanus helgolandicus*, *Pseudocalanus elongatus*, and *Oithona similis*", *MEPS* 350:79–89. [record](https://api.semanticscholar.org/graph/v1/paper/DOI:10.3354/meps07095?fields=title,authors,year,abstract,venue)
   **Finding:** Copepods ate the most pellets when other food was also on offer. Their main effect on pellets was breaking them up, not eating them. That matches this programme's three "taken as an extra" results: a pellet channel may add a side dish, not a new way of living.
   **Caveat:** Three species, lab feeding trials.

**What follows for round 7:**
- Every model that yields three or more forms has continuous resource sizes and size-graded death. Both tanks have a gap between 16 and 27 wide and shed only one-unit scraps.
- A rule that makes particles of varied sizes (for example, shedding in pieces whose size scales with the body) fills that gap without the author naming sizes.
- Light and nutrient layering only helps if light becomes limiting.
