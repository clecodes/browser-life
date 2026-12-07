# Terms: a rewriting chemistry

Key `terms`. Code: `apps/lab/src/replicators/terms/` (`chem.ts` the rules, `model.ts` the world, observer, picture and
assay, `search.ts` the founder search). Own tests: `apps/lab/test/replicators-terms.test.ts`. Final packet:
`runs/replicators/terms/packet-2/` (seeds 1, 2, 3).

After Fontana's AlChemy and Kruszewski and Mikolov's combinatory chemistry. Molecules are expressions (binary
trees) over three combinator atoms, S, K and I. Chemistry is rewriting, one small step at a time. There are no
heads, tapes or instruction pointers: an expression is just a tree, and a rule applies wherever the tree has the
right shape.

## The rules in plain words

**Matter.** 16 x 16 wells on a torus. Each well starts with 80 S, 24 K and 56 I free atoms (40,960 atoms in all).
Free atoms are counts per kind. A molecule is a tree of two or more atoms. Every atom is conserved exactly:
`conserved()` is a weighted sum of the per-kind totals, and the own tests check every kind on every step of an
evolve run, slips included.

**Rewriting.** Each step, every molecule present at the start of the step gets three tries. A try picks one of the
molecule's sites at random (a redex anywhere in the tree, or an unfinished frame) and advances it:

- `I x -> x`. The I atom goes back to the well.
- `K x y -> x`. The K atom goes back to the well; `y` is let go as a free molecule.
- `S x y z -> x z (y z')`. The S atom goes back to the well. `z'` is a second `z`, and nothing makes it in one go:
  the redex becomes a *frame* that holds `x`, `y`, the template `z` and a half-made copy. Each later try on the
  frame is one *fill* event: it walks to the first open hole of the copy, opens application nodes on the way down,
  and puts ONE atom in place, taken from the well's free atoms, of the kind the template asks for. If the well has
  no free atom of that kind, the fill fails and the frame waits. When the copy has no holes left, the frame opens
  into `x z (y z')`. A copy of an n-atom argument costs n fill events and n free atoms. An S step waits while its
  `z` still holds an unfinished frame (there is nothing settled to copy). Nothing inside a frame's template or copy
  can rewrite while the frame is open.
- No fill starts in a molecule of 160 atoms or more. A fill that also inserts an extra atom adds two, so a molecule
  can end at 161.

**Turnover.** Each step a molecule of n atoms splits at its top (an application into its two halves) with chance
(n*n + 64)/4096; a frame that splits lets go of `x`, `y` and `z` and its half-made copy falls back into free atoms.
Big molecules break fast, so long chains of copies come apart into free copies and fragments, and fragments fall to
atoms. Each well, with chance 16/256 per step, two free things (atoms or molecules) join into an application, but
only if they hold four atoms or fewer together: this makes small food and junk, the same in every condition. Small
molecules hop to a random neighbour well (chance about 22% for a 2-atom molecule, 10% for a 14-atom one); an eighth
of each well's free atoms of each kind moves to a random neighbour each step. Energy is open: the rules simply run
at fixed rates, as if driven.

**Departure from the brief's S rule, and why.** The brief's rule takes the second `z` whole from the well, if a
free expression structurally equal to `z` is there. Under that rule every reduction keeps or lowers the number of
atoms in a tree (an S step swaps the spent S for an existing free `z`), so with atoms as food no expression can turn
one of itself into two by rewriting: the second copy has to exist already, made by random condensation. That makes
copies by chance, not by descent, so it cannot carry heredity. I worked this out on paper and did not build or run
that rule. The rule here keeps the spirit (nothing is ever duplicated, the extra `z` is assembled only from material
that exists) but assembles it atom by atom, reading the template, with each atom a separate event that can fail.

## How copying comes about

The founder unit X = `S(SII)(SII)` (7 atoms; `SII` is the classic "apply to itself" term). Applied to an argument,
`X z -> SII z (SII z') -> z z (z z)`: three S steps, three copies of `z`. So X X rewrites into `(X X)(X X)`, and a
molecule headed by X X keeps growing into a chain of X's applied to X's, copying its argument over and over, until a
cleave splits it. Each copy is built atom by atom inside a frame, so half-made copies are always present in the
world (the `[x|y|z]` frames in a molecule dump).

There is no "replicator" anywhere in the rules. Every expression rewrites by the same rules; whether a kind spreads
depends on what its rewriting does with its argument, how many atoms each copy costs, which atoms, and how long it
takes.

## The three conditions

Each fill can slip, with chances per fill out of 65,536:

- `evolve`: wrong kind 200 (the atom placed is one of the other two kinds), extra atom 80 (a second random atom is
  applied to the placed one), skipped right half 80 (when the template node is an application, only its left half
  is copied, a deletion), fresh marker 200 (see below). About 3% of 5-atom copies carry a structural slip.
- `nomut`: no slips. Every finished copy equals its template (checked by a test).
- `neutral`: the same total slip chance (560 per fill), all of it going into the **marker**. Every atom in a tree
  carries a small marker value (0 to 255) that no rule reads. A fill writes the template atom's marker onto the
  atom it places; a slip writes a fresh random one. So in neutral, variation arises at the same rate as in evolve
  and is inherited exactly as structure is, but it changes no rate. Structure is copied exactly.

What neutral controls for: that slips happen and are inherited, sampling drift of lineages through a world with
the same density, turnover and spatial structure, the founder effects of where the first copies land, and (in the
assay) any bias from planting end-of-run stock against fresh founder. What it cannot control for: what structural
variation would do if it were rate-free. In a rewriting chemistry the structure *is* the rate (it decides what the
expression does), so a structural change that keeps rates fixed would need a rule that reads the structure and
overrides it, which is the opposite of the theme. Evidence that the neutral variation is real and inherited: the
`variants` column (effective number of distinct kind-plus-marker variants among copies) climbs to about 85 to 95
in neutral, against 1 in nomut, while the structural traits stay at the founder's values.

Condensation and cleave are identical in all three conditions. An earlier version let any two free molecules join
in evolve only; I removed that so that slips are the only difference between conditions. The second replacement
still happens without it.

Founders are identical across conditions for a given seed (one X X in a quarter of the wells, drawn from a setup
stream that only the seed sets; a test checks this).

## The founder and the search

`node apps/lab/src/replicators/terms/search.ts` enumerates every normal-form X over S, K, I with up to 6 atoms and
those over S and I with 7, drops one X X into a single well with plenty of free atoms, and runs the world's own
per-well rules (three tries per molecule per step, the same cleave chance and size cap; no condense, no drift, no
slips) for 60 steps. X passes when at least 8 finished copies equal to X are alive at the end (net growth, not a
cycle that makes one and spends one: `SII` applied to itself, for instance, copies one `SII` and spends one each
round and does not pass). 53 expressions pass, from 4 to 7 atoms.

The founder was written down first, by hand, as the textbook design `X z -> z z (z z)`, and the search confirmed it
afterwards: it passes with 28 copies alive, sixth of the 53. It is neither the smallest nor the most prolific hit.
The search is a viability screen in a well with unlimited food, not a fitness ranking: `SI(SII)`, which wins in
the world, ranks 47th there, and `S(SI)I`, which wins after it, misses the threshold on that seed. With finite food
the ranking is different (below).

## The observer

- The rules mark the root of every finished copy (`made`, a label no rule reads), and write each placed atom's
  origin tag and marker from its template atom.
- The observer reads a copy *through* I-redexes (a copy that still carries a leading `I`, as in `I(S(SI)I)`, is
  about to rewrite to `S(SI)I` and counts as that kind), and counts only *settled* copies (no frame open inside).
- A copy is replicator-size when its kind (after the read-through) has at least 4 atoms; the canonical string of
  that tree is its kind.
- `replicators`: copies alive whose kind has two or more copies alive, all made by fill events. Copies made by
  condensation do not exist as such: condensation never sets `made`.
- `births`: count of frames that closed with a replicator-size copy. Every closing raises the count of that kind
  in the well by one.
- These observer choices were changed after seeing runs: the read-through of `I`, the threshold (5 raw atoms, then
  4 atoms of the read-through kind) and the settled-only rule. They change what is counted, not the dynamics: no
  rule reads `made`, tags or markers, and a test checks that rendering and the census leave the digest alone. (The `births` counter is in the
  digest and uses the threshold, but nothing reads it either.) One more observer fix after the first packet: when
  a copy that is `I x` rewrites to `x`, the mark moves to `x` (before, the copy was counted at birth and then lost
  from `replicators` once the `I` went). This moved the counts, not the run; the packet was made again after it.

Census columns: `replicators`, `births`, `kinds` (kinds with two or more copies), traits `unitSize` (mean atoms per
copied kind), `sShare` and `kShare` (share of S and K atoms in copied kinds), `founderShare` (share of copies that
are the founder kind), `variants` (effective number of kind-plus-marker variants, 1/sum p^2), `boundAtoms` (atoms in
replicator copies), `freeS`, `freeI` (free atoms left in the wells).

## The picture

Each well is a 24-pixel square. Its hue is the commonest copied kind in the well: pale gold for the founder, and a
hue from the hash of the canonical string for any other kind (SI(SII) is magenta, S(SI)I green). Brightness is the
number of atoms bound in copies in the well. Wells with no copies are near black with a faint blue for free atoms.
A takeover shows as a change of colour across the sheet.

## The assay

`SimDef.assay(seed, condition)`: run the condition from the seed for 3000 steps. Take every settled copy alive at
the end whose kind has two or more copies (read through `I`). In a fresh world with the same atom totals and the
nomut rules (no slips), fill alternate wells of a checkerboard with end-of-run stock and the others with founder
X X, each well to 28 atoms. One end-of-run planting is a copy drawn from the stock (so kinds come in proportion to
their abundance) applied to a second, different copy of the same kind: `U V`, the founder's own form. This is a
constructed pairing (the copies are rebuilt with a fresh tag, and sampled with replacement), not the molecules the
world held: planting the molecules themselves sampled mostly single halves left over after cleaves, which cannot
copy, and gave neutral a share of 0. Every atom carries an origin tag (1 end-of-run side, 0 founder side) that no
rule reads; a fill writes the template atom's tag on the atom it places, so tags follow descent rather than the
free atoms a copy eats. After 150 contest steps, share = tag-1 atoms over tag-0 plus tag-1 atoms in replicator-size
copies. Filling each well to at least 28 atoms overshoots for small kinds (four 8-atom pairs make 32 atoms against
two 14-atom founder pairs, 28), so in evolve the share at step 0 is already 0.535 to 0.536 on seeds 1 to 3; in
neutral it is 0.500. The duels have the same overshoot.

The contest length was chosen from an 8-seed neutral check: neutral lineages drift hard in this world (copies come
from whichever expression happens to be the argument, so reproductive skew is large). Neutral shares on seeds 1 to
8 were mean 0.484 (range 0.37 to 0.57) after 150 steps, mean 0.476 (0.33 to 0.64) after 300 and mean 0.456 (0.21 to
0.78) after 600. Evolve shares on seeds 1 to 4 were 0.87 to 0.89 after 150 steps and 0.99 after 300.

## Results

All numbers below come from the final code. Packet: `runs/replicators/terms/packet-2/` (3000 steps per run, seeds
1, 2, 3; matter conserved in every run). The whole packet took 184 s of wall time at a load average near 790 and
69 s of CPU time. (`packet-1` is the same runs, same digests, before the last observer fix.)

**Assay (share of copied material descended from the end-of-run half, after 150 contest steps):**

| condition | seed 1 | seed 2 | seed 3 |
|---|---|---|---|
| evolve | 0.889 | 0.876 | 0.884 |
| neutral | 0.408 | 0.528 | 0.566 |

**Main traits, start and end (3000 steps), per condition, seeds 1 / 2 / 3:**

| condition | unitSize start | unitSize end | sShare start | sShare end | founderShare end |
|---|---|---|---|---|---|
| evolve | 7 | 4.17 / 4.18 / 4.17 | 0.429 | 0.549 / 0.548 / 0.548 | 0 / 0 / 0 |
| nomut | 7 | 7 / 7 / 7 | 0.429 | 0.429 | 1 / 1 / 1 |
| neutral | 7 | 7 / 7 / 7 | 0.429 | 0.429 | 1 / 1 / 1 |

`variants` at step 3000: evolve 173 / 196 / 177, neutral 87 / 92 / 84, nomut 1 / 1 / 1. Neutral variation is
real and inherited; it just changes nothing.

**What happens in evolve.** The same two replacements on every seed:

1. Founder `S(SII)(SII)` (7 atoms, gold) to `SI(SII)` (5 atoms, magenta) by about step 400 to 750. `SI(SII) z ->
   z (z z)`: two copies per round instead of three, two fewer atoms per copy.
2. `SI(SII)` to `S(SI)I` (4 atoms, 3 S and 1 I, green), leading by about step 600 to 750 on seed 2 and by about
   step 1500 on seeds 1 and 3. `S(SI)I z -> SI z (I z') -> z' (z z'')`
   does the same job with one atom less, and its atoms are mostly S. Inferred, not traced: it is one skipped half
   away from `S(SII)I`, a one-slip relative of the founder that is common early on, and not one slip away from
   `SI(SII)`, which would explain why it shows up early or not at all.

After that the population is `S(SI)I` (about 60% of copies) with a cloud of one-slip relatives around it
(`S(SS)I`, `S(SK)I`, `S(S(SI)S)`, `S(SI)K`, ...); this is where `kShare` comes from. `unitSize` and `sShare` stop
moving by about step 2200. One 6000-step evolve run under the final code (seed 1) stays put from step 2000 to 6000:
`S(SI)I` 1762 to 1936 copies out of about 3000, the same cloud of relatives around it. Two replacements, then mutation-selection balance; no third sweep, no parasite cycle.

**Is it selection? Duels with variation off.** `duel(a, b, seed, at, atoms)` in `model.ts` plants pairs `a a` and
`b b` on a checkerboard under the nomut rules and reports the share of `a`-descended material. Two seeds each:

| supply (S per well) | a vs b | share of a after 150 / 300 / 600 steps |
|---|---|---|
| 40 | SI(SII) vs founder | 0.77 / 0.96 / 1.00 and 0.81 / 0.97 / 1.00 |
| 40 | S(SI)I vs SI(SII) | 0.61 / 0.54 / 0.50 and 0.60 / 0.61 / 0.66 |
| 40 | S(SI)I vs founder | 0.87 / 0.99 / 1.00 and 0.84 / 1.00 / 1.00 |
| 80 | SI(SII) vs founder | 0.76 / 0.98 / 1.00 and 0.81 / 0.98 / 1.00 |
| 80 | S(SI)I vs SI(SII) | 0.68 / 0.83 / 0.96 and 0.67 / 0.79 / 0.90 |
| 80 | S(SI)I vs founder | 0.91 / 1.00 / 1.00 and 0.84 / 0.99 / 1.00 |

Starting shares are not exactly 0.5 because wells are filled to at least 28 atoms: 0.533 for a 4-atom kind against
the founder, 0.516 for `S(SI)I` against `SI(SII)`, 0.517 for `SI(SII)` against the founder.

So each step of the ladder wins head to head from equal starts, and the second step depends on the closed matter
supply: with S scarce (40 per well) the S-heavy `S(SI)I` does no better than `SI(SII)`. The evolve runs agree:
with S = 40 and the final code, all three seeds stop at `SI(SII)` (64% to 74% of copies at step 3000), with `S(SI)I`
present at up to 12% and not taking over. This is the reason for the S = 80 setting, and the clearest case here of
a heritable difference (which atoms an expression is made of) mattering through the physics (which atoms are free).

**What the founder search found:** 53 passing expressions of 4 to 7 atoms; the founder sixth by copies alive;
`SII` applied to itself only cycles. The search's ranking (unlimited food, one seed, 60 steps) does not predict the
world's: see the duels.

## What I tried

1. The founder `S(SII)(SII)` and the frame-and-fill S rule, first in one well with plenty of food: the chain grows
   as predicted, with half-made copies visible.
2. The lattice at S = 40, slips 400/150/150/400, condense of any two molecules in evolve only. Junk from
   condensing atoms locked most S away and the founder population crashed; I cut condensing to 16/256 and added the
   +64 term to the cleave chance so small junk breaks down. Founder then held in nomut.
3. Evolve: `SI(SII)` swept in under 500 steps, then nothing. Lower slips (100/40/40/100) slowed it a little.
   Raising S to 80 gave the second replacement to `S(SI)I` on some seeds; doubling slips (200/80/80/200) gave it on
   all four seeds tried. Removing the evolve-only wide condensation did not stop it.
4. The observer: added the `I` read-through after seeing the same kind split across `I(S(SI)I)` and `S(SI)I`;
   threshold moved to 4 atoms of the read-through kind so `S(SI)I` counts and `I(SII)` does not.
5. The assay: planting end-of-run molecules gave neutral a share of 0.000 (the stock was mostly single halves that
   cannot copy); switched to `U V` pairs of two copies of one kind. A 600-step contest let neutral drift to 0.21
   and 0.77; 150 steps keeps the 8-seed neutral mean at 0.48 while evolve sits at 0.87 to 0.89.
6. Performance: an inert flag on molecules with no site (they cannot change in place), size computed during the site
   walk. About 2 ms CPU per step.

## Weaknesses

- **One ladder, then stasis.** Evolution runs down a ladder of shrinking expressions and stops at the smallest one
  that works under the supply, with a cloud of one-slip variants around it. No arms race or parasite cycle appeared
  in 3000 steps, nor in one 6000-step evolve run (seed 1, final code): `S(SI)I` held 62% to 65% of copies from
  step 2000 to step 6000.
- **Tuned after looking.** The starting supply (S raised from 40 to 80 per well) and the slip rates (doubled from
  100/40/40/100) were picked after seeing that they give the second replacement on every seed; at S = 40 the run
  stops at SI(SII) with S(SI)I coexisting at up to 12% of copies. Both are reported.
- **Neutral is marker-only.** Structure cannot drift in neutral, so the neutral control says nothing about whether
  the structural shift in evolve could have been drift. The duels and the assay carry that weight: in duels with
  variation off, the evolved kinds beat the founder from planted pairs on two seeds at both supplies.
- **The assay plants constructed pairs.** Every evolved kind is planted as a self-application, the founder's form.
  A kind that copies well only in some other arrangement is under-rated; the result is still near 1.
- **Wall times are noisy.** The machine ran at a load average near 790 during this work; CPU times are given.
- **The search is not the world.** It runs with unlimited food and one seed; it is a screen for "copies itself",
  not a ranking.
