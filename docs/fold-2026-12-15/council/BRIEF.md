# Council brief: a morphogenesis-first particle world ("Fold")

You are one seat of a three-model design council (Claude, Codex, Gemini). Work independently. Read-only: do not edit,
commit or run long jobs. Answer in under 1,400 words, in the sections listed at the end.

## Background

Repo: an artificial-life project (`.`, see CLAUDE.md). Its house rules: matter
is conserved exactly (integer ledger, residual zero), runs are deterministic bit for bit, individuals and heredity are
inferred from local rules and never declared (no Organism class, no reproduce()).

The owner compared our worlds with an outside artist's "primordial soup" clips. By the author's own replies, that system has
spring-linked particle chains (walls, hairs), loose particles ("pulp"), about 100 parameters per species including the
number of inner compartments, materials that self-sort, an energy budget for growth/eating/death, a pheromone field,
and a microscope-like renderer. The creatures there show several scales at once: grains, fibers, thin folded membranes,
inner compartments, organ-like regions, an enclosing body.

Our closest pieces, each alone:
- Vesicle (`apps/lab/src/vesicle/model.ts`, rules in `docs/vesicle-2026-11-18/RULES.md`): closed elastic bead loops
  with bending stiffness, osmotic pressure from loose solute, lipid insertion growth, pinching division, rupture,
  bytes of heredity carried on wall beads. Its interior particles only bounce off the wall and wander; they do not
  interact with each other. Positions are float64 using only + - * / sqrt so runs are reproducible.
- Tissue (lattice, other worktree): material affinity, segregation, wrapping; growth-driven division never emerged.
- Fern (lattice): polymer pinning gives accumulated matter structural memory; every feature has ONE width.

The owner's diagnosis: we invested in behaviour, heredity and ecology and under-invested in the physics of
morphogenesis. Proposed direction: one continuous-space world with three primitives: grains (free particles with
material-dependent attraction/repulsion), fibers (bonded chains with stretch and bending stiffness and local growth),
membranes (closed fibers that confine other particles). Each material has its own growth, adhesion, permeability,
stiffness and metabolic properties, inherited and mutable. Key mechanical idea: differential growth (a boundary that
grows faster than its room must fold; contents that grow faster inflate; confined fibers coil; surface fibers become
hairs). First experiment: one membrane, two mutually segregating interior materials, a third that polymerises into
chains; vary relative growth rates with an exact ledger; look for folds, chambers, internal differentiation and
appendages with no prescribed organs or silhouette. Then: an evolution rung (inherited material parameters, division,
a small population).

Budget reality: TypeScript on CPU, one shared laptop under heavy load, so about 5,000 to 20,000 particles per
specimen and runs of 10^4 to 10^5 steps. A spatial hash is assumed.

## What we want from you

Design the concrete local rules. Be specific enough to implement (force laws, growth events, thresholds), and choose
the smallest rule set you believe can show at least two nested scales of structure. Do not just endorse the sketch
above: where you think it is wrong or will fail (as Tissue's division and Fern's single width did), say so and give
your alternative.

Sections:
1. **Rules**: particle kinds and state; pair forces between materials (the affinity matrix: what is it, how many
   materials); bonds (stretch, bend, how a chain grows, how/whether it branches or closes); how a membrane confines
   grains (and what leaks).
2. **Matter and energy ledger**: what the conserved units are, where growth draws them from, how death returns them,
   so the total is an exact integer invariant. What drives the system (light? food field?).
3. **Where form comes from**: which mechanisms you expect to give (a) folds, (b) inner compartments, (c) appendages,
   (d) more than one characteristic length. Name the one failure you consider most likely and how to detect it early.
4. **Heredity and division without declaring organisms**: where the inherited parameters physically live, how they
   are copied and mutated, what makes a body divide, and what selection would act on.
5. **Measures and bars**: three or four numbers computable from particle positions and bonds that would show the
   morphology is real (and not one width, not a blob), plus the controls that must fail those bars.
6. **Build order**: the stages, with the cheapest decisive test for each.
7. **One thing you would cut** from the owner's sketch, and **one thing you would add**.
