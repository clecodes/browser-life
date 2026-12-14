# council-librarian · Claude Opus 5.5

# Round 8 sources: research librarian

I couldn't open most publisher pages. PNAS, AmNat and IIASA returned 403 or bot-blocking pages, and PMC asked for a reCAPTCHA, which I didn't try to get past. So for six of the seven papers below I read the abstract only, through the Europe PMC API; Allhoff et al. is the one I read in full.

1. **Dieckmann, Marrow & Law 1995**, *Evolutionary cycling in predator–prey interactions* ([Europe PMC](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=TITLE:%22evolutionary%20cycling%20in%20predator-prey%20interactions%22&resultType=core&format=json)). **Finding:** when predator and prey both evolve, one of three outcomes is that the predator dies out. Lasting cycles need an intermediate harvesting efficiency and fast prey evolution. This fits round 7's result that eaters are lost to evolution, and it points to the prey's rate of change as the thing to stop. **Caveat:** each side has one trait, and nothing in the model corresponds to a gape tied to body size.

2. **Hin & de Roos 2019**, *Cannibalism prevents evolutionary suicide of ontogenetic omnivores* ([Europe PMC](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=TITLE:%22evolutionary%20suicide%22&resultType=core&format=json&pageSize=5)). **Finding:** selection that makes one life stage more specialised drives the omnivores extinct. Cannibalism stops this. **Caveat:** the model uses fixed stages, and the tank has none.

3. **Claessen, de Roos & Persson 2000**, *Dwarfs and giants* ([Europe PMC](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=TITLE:%22Dwarfs%20and%20giants%22%20AND%20AUTH:%22Claessen%22&resultType=core&format=json)). **Finding:** when large individuals eat small ones, strong cannibalism plus competition gives two size classes, many dwarfs and a few giants. Which class an individual joins depends on the population when it is born, not on its genes. So a second way of living can exist without any inherited difference. **Caveat:** it is a population model with no evolution in it.

4. **Loeuille & Loreau 2005**, *Evolutionary emergence of size-structured food webs*, PNAS ([Europe PMC](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:10.1073/pnas.0408424102&resultType=core&format=json)). **Finding:** layered food webs evolve from one ancestor, and the outcome depends mainly on two numbers: how wide a consumer's diet is and how strongly residents compete. **Caveat:** the strength of competition is set by the author, so it is supplied, much like this tank's fit rule.

5. **Allhoff, Ritterskamp, Rall, Drossel & Guill 2014/15**, food-web model built on body mass ([ar5iv](https://ar5iv.labs.arxiv.org/html/1409.3373)). **Finding:** body mass, feeding centre and feeding-range width evolve as three separate traits. That gives permanent turnover, with broad feeders holding the web together. The authors write that Loeuille–Loreau webs stay static because they have only one trait. **Caveat:** the paper suggests that in the tank, where mouth width is a share of body width, prey growing larger and wide eaters narrowing are one constraint seen twice. That is my reading, not a result.

6. **Rosenzweig, Sharp, Treves & Adams 1994**, *Genetics* ([Europe PMC](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:10.1093/genetics/137.4.903&resultType=core&format=json)). **Finding:** a single *E. coli* clone in glucose-limited culture became three stably coexisting clones that live on each other's acetate and glycerol. In the tank's terms, residents made new food from what others give off. **Caveat:** a well-mixed chemostat with no predation.

7. **Dieckmann & Doebeli 1999**, *Nature* (same Europe PMC query as 4, with DOI 10.1038/22521). **Finding:** in an individual-based model, competition for resources makes the population split into two. **Caveat:** most of the paper is about mating, and the tank's residents are asexual.

8. **Bolnick et al. 2003**, *The ecology of individuals*, AmNat (same query). **Finding:** 93 species show diets that differ between individuals, sometimes making up most of the population's niche width. This supports reading ways of living per body, not per inherited type. **Caveat:** it is a review of field studies.

**Could not open:** Geritz et al. 1998 on evolutionary branching (IIASA blocked the page), and Urban 2007 on prey growing out of gape-limited predators' reach (the PDF came back unreadable).

**Bearing on round 8:** sources 1, 2 and 5 support a test that freezes one trait at a time. Freeze prey adult size only, or eater mouth only, before adding any new mechanism.
