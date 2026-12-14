# council-librarian · Claude Opus 5.5

I found six sources I could actually read. Four more that matter could not be opened and are listed at the end. Where I only got the abstract, I say so.

1. **Allhoff, Ritterskamp, Rall, Drossel & Guill (2014)**, *Evolutionary food web model based on body masses gives realistic networks with permanent species turnover* (arXiv 1409.3373). https://ar5iv.labs.arxiv.org/html/1409.3373 (full text)
   - **Finding:** Each species carries three traits: its body mass, the prey mass it feeds on best, and how wide a range of prey it takes. Under limits on how far those traits can evolve, this gives about 3 to 4 trophic levels, about 60 species and continual turnover. The authors say Loeuille & Loreau's model, which evolves body size alone, gives fixed layers that never turn over. This bears directly on round 5: Veer's rule that a mouth takes anything between half its width and its whole width is an author's fixed feeding window. Making where that window sits, and how wide it is, inherited is the change this literature points to.
   - **Caveat:** It is an equation model of whole species, not of individual bodies. The results depend on those trait limits and on an arbitrary cutoff for weak feeding links.

2. **Cheney, Bongard, SunSpiral & Lipson (2018)**, *Scalable co-optimization of morphology and control in embodied machines*, J. R. Soc. Interface. https://arxiv.org/abs/1706.06133 (abstract only)
   - **Finding:** Evolved bodies stop changing because most body mutations break a controller already tuned to the old body, so new bodies lose before their behaviour can catch up.
   - **Caveat:** Their fix, sheltering recently changed bodies from selection, works through a fitness function, which this programme forbids. Only the diagnosis carries over.

3. **Sims (1994)**, *Evolving 3D morphology and behavior by competition*, ALife IV. https://www.karlsims.com/papers/alife94.pdf (the text I could read stopped before the results)
   - **Finding:** Bodies were graphs of parts that could repeat, evolved together with their controllers. Contests between creatures gave diverse strategies and counter-strategies, and runs with several species gave more interesting interactions.
   - **Caveat:** There was an explicit fitness score, and diversity was judged by eye.

4. **Bedau, Snyder & Packard (1998)**, *A classification of long-term evolutionary dynamics*, ALife VI. https://ideas.repec.org/p/wop/safiwp/98-03-025.html (abstract only; the PDF would not read)
   - **Finding:** Holland's Echo model was compared with a "shadow" in which selection is random. Measured against it, Echo's adaptive activity stays bounded and does not grow without limit as in the fossil record. This is the same idea as your `shadow` arm, so it gives a published way to report it.
   - **Caveat:** A result measured this way depends on how the shadow is built.

5. **Dolson, Vostinar, Wiser & Ofria (2019)**, *The MODES toolbox*, Artificial Life 25(1). https://par.nsf.gov/biblio/10104628 (abstract only)
   - **Finding:** It defines four measures (potential for change, for novelty, for complexity and for ecology) and checks them on NK landscapes and Avida, systems whose behaviour was already known. That matches your rule that a measure is first checked on a world known to do the thing.
   - **Caveat:** I did not see how the measures separate real novelty from drift.

6. **Colombo, Martínez-García, López & Hernández-García (2019)**, *Spatial eco-evolutionary feedbacks mediate coexistence in prey-predator systems* (arXiv 1902.03016). https://arxiv.org/abs/1902.03016 (abstract only; the PDF would not read)
   - **Finding:** The range at which predators perceive prey evolves, and how well predators and prey are mixed in space then controls how long they coexist and how likely one is to die out. This bears on the eight empty `gape` tanks, where hunters close on prey, against none emptied in the arms without that rule.
   - **Caveat:** The abstract does not say which direction helps persistence.

**Could not be opened:**
- Loeuille & Loreau (2005), PNAS. PMC asked for a browser check and PNAS refused access; what I say about it comes from Allhoff et al.
- Laland, Odling-Smee & Feldman (1999), PNAS. Access refused; from search snippets only: niche construction gives momentum and lags, and can create or remove polymorphisms.
- Ito & Ikegami (2006), J. Theor. Biol.
- The 2022 Ecology Letters paper on prudent predation in food webs.

**Gaps:** I found no source I could open on indirect genetic effects or extended phenotypes in artificial life, or on when a built environment is inherited in models. On those questions the librarian seat has no evidence to offer.
