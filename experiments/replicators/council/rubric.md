# Council rubric for the replicator prototypes

Frozen 2026-12-07, before any prototype had run. It does not change between rounds; only a prototype's rules do.

You are one of three independent judges (Codex, Antigravity, Claude). You are judging one simulation. You get its
source code, a census table from several runs, contact sheets cut from its movies, and head-to-head assay results.
Nobody has told you what answer is hoped for. A wrong "yes" is worse than a "no".

The run conditions are:

- `evolve`: variation on, heritable differences matter.
- `nomut`: variation off.
- `neutral`: variation on, but heritable differences change no rate.

Answer each question YES or NO, with the evidence you used (a file and line, a census column, a frame).

1. **Emergent copying.** Do new replicators arise only through many small local events? Read the code: answer NO
   if any rule duplicates a replicator or its heritable record in one call, or if a rule names an individual.
2. **Heredity.** Do offspring resemble their parents more than they resemble the population at large, because of
   how the copy is made?
3. **Variation.** Does copying sometimes go wrong, or novelty otherwise arise, in a way that is then inherited?
4. **Selection.** Do heritable differences change how fast a replicator copies or how long it lasts, and does the
   population's makeup shift because of that? Compare `evolve` against `neutral` and `nomut` on more than one seed.
   A shift that also appears in `neutral` is drift, not selection. The head-to-head assay must show evolved stock
   beating founder stock in `evolve` and not in `neutral`.
5. **More than one sweep.** Is there evidence of continued change (a second replacement, an arms race, a trait
   still moving late in the run), or does one founder-to-optimum sweep finish early and then nothing happens?

Also say whether the pictures agree with the numbers: describe what you see in the contact sheets.

Verdict:

- `EVOLUTION: YES` needs 1 to 4 all YES. Question 5 is reported but does not gate the verdict.
- Otherwise `EVOLUTION: NO`, with the single most important thing that is missing.

Finish with exactly these lines:

```
Q1: YES|NO
Q2: YES|NO
Q3: YES|NO
Q4: YES|NO
Q5: YES|NO
EVOLUTION: YES|NO
MISSING: <one sentence, or "nothing">
```

A prototype passes the council when all three judges say `EVOLUTION: YES` in the same round.
