# council-librarian · Claude Opus 5.5

I've finished the searches and am writing up the sources now.

## Librarian: sources for round 4

1. **Huffaker, C.B. (1958).** *Experimental studies on predation: dispersion factors and predator-prey oscillations*, Hilgardia 27:343. I opened only the [abstract](https://ideas.repec.org/a/ags/hilgar/381496.html) and the [Wikipedia summary](https://en.wikipedia.org/wiki/Huffaker%27s_mite_experiment). I could not open the primary text.
   **Finding:** in simple arenas the predatory mite peaked once and then went extinct. Three cycles appeared only in the most complex arena, which had petroleum-jelly barriers that slowed predators more than prey and posts plus airflow that helped prey disperse. This matches seeds 305 and 312: prey with nowhere to go.
   **Caveat:** the asymmetry in movement was designed by the experimenter. Three cycles is not long-term persistence.

2. **Loeuille, N. & Loreau, M. (2005).** *Evolutionary emergence of size-structured food webs*, PNAS. [PMC556288](https://pmc.ncbi.nlm.nih.gov/articles/PMC556288).
   **Finding:** body size is the only trait, and from one ancestor it gives trophic levels. Without interference competition among similar sizes, the webs held only 3 or 4 species, formed chains and had unstable dynamics. Gape is exactly that case. A third way of living needs something that limits each form by its own crowding, not only by the next form's mouth.
   **Caveat:** levels sit at multiples of an authored distance *d*, the same objection as the slip ratio. It is a deterministic model with an extinction threshold, not individuals.

3. **Herron, M.D. et al. (2019).** *De novo origins of multicellularity in response to predation*, Sci Rep 9:2328. [PMC6382799](https://pmc.ncbi.nlm.nih.gov/articles/PMC6382799/).
   **Finding:** under a filter-feeding predator, 2 of 5 populations evolved clusters, against 0 of 3 controls without the predator. The clusters protected them, and they persisted for four years with no predator. Grouping is an escape from gape limitation, which suggests aggregate bodies.
   **Caveat:** n is small and stochastic, and the populations started outcrossed and diverse, not identical.

4. **Olson, R.S., Hintze, A., Dyer, F.C., Knoester, D.B. & Adami, C. (2013).** *Predator confusion is sufficient to evolve swarming behaviour*, J R Soc Interface. [arXiv:1209.3330](https://arxiv.org/abs/1209.3330). I read the abstract only; the PDF did not parse.
   **Finding:** prey evolved swarming as a response under coevolution with predators. This is the model for your "raised with and without" test.
   **Caveat:** confusion is an authored rule, so swarming answers a rule. I could not verify which controls were run.

5. **Hraber, P.T., Jones, T. & Forrest, S. (1997).** *The ecology of Echo*, Artificial Life 3:165. [PDF](https://www.cs.unm.edu/~forrest/publications/echo-97.pdf) opened but did not parse; [project page](https://cs.unm.edu/~forrest/echo.html).
   **Finding:** Echo's tag-matching combat and trade were compared against a neutral model with random genotypes. Evolution contributed significantly to relative abundance and species-area patterns.
   **Caveat:** matching abundance curves is a weak target. I could not read the matching rules themselves.

6. **Bedau, M.A., Snyder, E. & Packard, N.H. (1998).** *A classification of long-term evolutionary dynamics*, ALife VI. [Abstract](https://ideas.repec.org/p/wop/safiwp/98-03-025.html).
   **Finding:** they compare activity against a neutral shadow (the same system with selection off). Echo's adaptive activity stays bounded, unlike the fossil record. This answers the brief's "world with no selection" requirement directly.
   **Caveat:** the activity thresholds are chosen by the analyst.

7. **Standish, R.K. (2000).** *An Ecolab perspective on the Bedau evolutionary statistics*. [ar5iv](https://ar5iv.arxiv.org/html/nlin/0004026).
   **Finding:** a shadow built by permuting updates behaves like an average species, so it is a statistical null, not each lineage's twin.
   **Caveat:** the cutoff (10 to 50 individuals) is not sharply determined.

**Not opened:** Kerr et al. (2006), Nature, on local migration and host-pathogen restraint. Both the Nature and PubMed pages were blocked, so it is excluded.

**Gaps:** I found nothing I could open on evolved chemotaxis controllers, or on aggregate bodies with evolved development in artificial life. I also skipped Gause, whose result Huffaker summarises.

**Taken together:** these sources point to space, refuges and asymmetric movement (1 and 3), and crowding within a form (2), as what makes predator and prey persist. Shadow-run nulls (6 and 7) are the established way to measure novelty against drift.
