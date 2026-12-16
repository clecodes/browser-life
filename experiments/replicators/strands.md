# Strands: template copying of letter chains under a warm/cold tide

Code: `apps/lab/src/replicators/strands/model.ts`. Own tests: `apps/lab/test/replicators-strands.test.ts`. Final
packet: `runs/replicators/strands/packet-r2` (seeds 1, 2, 3; 14 400 steps per run). Round 1 (fixed-length strands)
is described under "History".

## The world

A 32 x 32 pool of sites. The parts are letters of four kinds, A U G C: A pairs with U (weak), G pairs with C
(strong). A letter is either loose (each site holds a count of each kind) or bonded into a chain. A chain is nothing
but letters bonded end to end, of any length from 2 up, sitting at one site. Nothing executes: a chain is only letters
and bonds.

At the start there are 6 loose letters of each kind per site and 256 chains of one founder sequence at random sites:
26 880 letters, conserved exactly. The founder has 9 letters, strong and weak alternating with strong letters at both
ends, each letter random within its class (`GAGUCUGAC`-like).

The tide is 36 steps long: 24 cold, then 12 warm. Each step, for every chain:

1. **Dock (cold only).** Every open position tries to take one loose letter from the chain's site. It tries for the
   complement of its own letter, and succeeds with chance (loose letters of that kind at the site) / 8.
   - *Copying error 1:* with chance 1/128 it tries for one of the other three kinds instead, chosen uniformly.
2. **Melt.** Every contiguous run of docked letters may come off as a whole. Its hold H is the sum of its pair
   strengths (A-U 1, G-C 5, mismatch 1). The run melts with chance 2^-(H-21) in the cold and 2^-(H-40) in the warm,
   and certainly when the exponent is 0 or less. The run comes apart at its missing bonds: a single letter goes
   loose, and a bonded piece of 2 or more letters stays in the world as a chain.
   - *Copying error 2:* a piece that did not run from one end of its template to the other survives only with chance
     FRAG. In `evolve` FRAG is 1, so every bonded piece stays. The evolve code path never computes whether a piece was
     complete; only the controls' branch and the observer do.
3. **Bond.** Two neighbouring docked letters bond with chance 1/4 per step. Melting comes before bonding, so a run
   holding less than the cold threshold comes off before it can bond.
4. **Wear.** Each bond breaks with chance 1/2048 per step. One bond breaks at a time, leaving two chains; a lone
   letter goes loose, and letters docked on the chain stay where they sit.
5. **Drift.** With chance 1/16 the chain moves to a neighbouring site, carrying anything docked on it.

Then loose letters diffuse between sites.

No rule tests a chain's length, and no rule tests for "complete" in `evolve`. The only place a completeness test
exists is the copying-error-2 rule in the controls, where it is what defines the error.

**What sets the shortest workable chain.** Because melting comes before bonding, a docked run holding less than 21 in
the cold falls straight off. A copy therefore starts only where enough neighbouring letters dock and hold together in
one step. A chain whose complete copy would hold less than about 21 can hardly be copied at all: a strong dimer holds
10, an all-strong 4-letter copy 20. There is no length constant in the rules; this threshold is what the hold and melt
physics produce.

Growth over 4 tides from 256 copies, with no wear and a fresh supply. This was measured on the tuning build, which had
the same physics but drew its random numbers differently and allowed wear to be switched off:

| template | hold of its copy | growth over 4 tides |
|---|---|---|
| `GGGG` | 20 | 1.0x (cannot copy) |
| `GAGAGAG` | 23 | 1.3x |
| `GAGAGAGA` / `AGAGAGAG` | 24 | 1.5x / 1.4x |
| `GAGAGAGAG` (founder pattern) | 29 | 2.1x |
| `GAGAGAGAGA` | 30 | 2.1x |
| `GGAGGAGG` | 32 | 2.7x |

All-weak chains never copy. A copy holding more than 40 melts off in the warm slowly or not at all: an all-strong chain
of 9 letters holds 45 and locks up with its template. So the two traits interact:
- a shorter chain needs a larger share of strong letters to be copyable at all;
- strong letters make a copy start sooner and stay on;
- too much hold locks the duplex;
- shorter chains cost fewer letters per copy, have fewer bonds to wear, and finish sooner;
- the loose supply is finite, so heavy use of G and C makes G and C scarce (`looseStrong` falls).

A copy is therefore one docking per letter and one bond per neighbour pair, each of which can fail or be undone. What
comes off is the complement, and its copy restores the original. Half-made copies exist (letters docked, bonds still
forming), but few at a time; see "Weaknesses".

## Conditions

Only the two copying errors differ between conditions. Wear is physics and runs in all three.

- **evolve:** both errors on (wrong letters dock; every bonded piece survives, incomplete or not).
- **nomut** ("copying is exact"): both off. A wrong letter never docks. A piece that did not run from end to end of
  its template falls back to loose letters.
- **neutral:** the same error events happen with the same chances and the same random draws. Each one only flips a
  hidden mark (bit 1 of `hid`) instead of changing anything physical:
  - a wrong-letter event docks the right letter, with its mark flipped;
  - a surviving-fragment event dissolves the piece, as in nomut, and flips the mark of the template letter where the
    piece started.

  Marks are inherited through copying and read by no rule. Since the draws are the same, a neutral run has exactly the
  same chains, sequences and births as the nomut run of the same seed. Only the marks differ, and `copyMarked`
  wanders between 0.39 and 0.58.

What the neutral control tests: whether heritable variation that changes no rate produces any shift in sequence or
length (it cannot), and how heritable novelty drifts with no selection on it (`copyMarked`). What it does not test:
- whether random sequence changes of the evolve kind would drift in a particular direction without selection. Neutral
  sequences cannot change at all, so neutral is not a test of mutation bias in sequence space.
- the mutation spectrum. Evolve's wrong-letter events and its surviving fragments may push composition and length one
  way regardless of selection (fragments are always shorter), and neutral cannot show how much.

The assay does test this. It puts the evolved stock against the founder with errors off, so any advantage there has
to come from the stock's copying rate, not from mutation pressure.

**Wear fragments in nomut and neutral.** Wear splits chains in every condition, and the pieces are real chains. The
founder has strong letters at both ends, so every wear piece loses at least one strong letter and holds less. Pieces
of 7 or fewer letters hold 23 or less and barely copy. Both 8-letter pieces hold 24, against the founder's 29, and
copy more slowly than the founder.
So wear fragments do enter the copied pool in the controls, but they lose:
- `copyLen` sits at 8.0 to 8.8 in nomut and neutral, not 9;
- `copyStrong` sits at 0.54 to 0.55, not 0.556;
- neither trends.

The census also counts many inert wear and copy fragments: `short` (2 or 3 letters) about 2000 to 3200, and chains
of 4 to 7 letters that never copy, which pull `meanLen` (all chains of 4 or more letters) down to about 5 in every
condition. That is why the traits are measured on what is actually copied.

## Observer

- **Replicator:** a chain of at least 4 letters (`replicators`).
- **Birth:** a melt that releases a piece running end to end along its template with every bond made, from a template
  of at least 4 letters (`births`).
- **Traits** come from births in the current tide and the 3 before. These are fixed slots, cleared at each tide
  boundary, so at a tide boundary the window holds 3 full tides. The traits don't depend on how often the census is
  read:
  - `copyLen`: mean template length;
  - `copyStrong`: share of strong letters in those templates;
  - `copyMarked`: share of marked letters in those templates (neutral's drifting trait).
- **Diagnostics:**
  - `meanLen`, `strong`: over all replicator-length chains, fragments included;
  - `diversity`: effective number of sequence families, with a chain and its complement as one family;
  - `short`: number of 2- and 3-letter chains;
  - `looseStrong`: strong share of loose letters;
  - `loose`: share of letters that are loose.
- No rule reads any of this.

**Picture:**
- Each chain is a bar: length = letters (white end pixel if over 10), colour = share of strong letters: blue below
  0.3, light blue to 0.45, teal to 0.6 (founder 5/9), green to 0.7, yellow to 0.8, orange to 0.9, red above.
- Chains of 4 or more letters are drawn first, up to four per site. 2- and 3-letter chains fill any rows left, at a
  quarter brightness.
- Grey under a letter = a docked letter.
- The background is blue in the cold and brown in the warm.

## Assay

1. Run the condition for 14 400 steps.
2. The end stock is what the observer finds replicating: the templates of all births in the current tide and the 3
   before (at step 14 400, that is 3 full tides), one entry per birth (24 to 43 entries). Inert fragments are left
   out.
3. Build 8 fresh worlds. Each gets:
   - 128 founder chains, tagged 0;
   - chains drawn from the stock, tagged 1, until they hold at least as many letters, so the halves are equal by
     letters (share at the start 0.500–0.501, given in the note);
   - a fresh, even loose supply;
   - its own placement.
4. Run each world 1440 steps (40 tides) under **nomut physics**: same rates, no wrong letters, incomplete pieces fall
   apart.
5. The tag sits on every letter and is copied from template letter to docked letter; no rule reads it (test "the
   hidden tags and marks are read by no rule").
6. `share` = tagged letters among letters in replicator-length chains at the end. The note lists all 8 per-world
   shares and their sd.

**Founder against founder (null):** the same procedure with founder chains on both sides.

| seed | null mean | sd | per world |
|---|---|---|---|
| 1 | 0.506 | 0.032 | 0.50 0.50 0.51 0.49 0.45 0.53 0.50 0.57 |
| 2 | 0.477 | 0.048 | 0.56 0.48 0.46 0.45 0.40 0.45 0.50 0.51 |
| 3 | 0.513 | 0.037 | 0.48 0.45 0.50 0.54 0.57 0.50 0.54 0.53 |

## Results (final packet `runs/replicators/strands/packet-r2`)

Matter is conserved in every run. Founders at step 0: length 9, strong share 0.556.

| condition | seed | copyLen at quarter marks (steps 3662 / 7323 / 10 739) | end | copyStrong at quarter marks | end | births |
|---|---|---|---|---|---|---|
| evolve | 1 | 6.76 / 5.17 / 5.00 | 4.98 | 0.72 / 0.96 / 1.00 | 1.00 | 4591 |
| evolve | 2 | 7.11 / 6.63 / 5.85 | 5.22 | 0.70 / 0.75 / 0.89 | 1.00 | 4218 |
| evolve | 3 | 6.02 / 5.26 / 5.00 | 5.00 | 0.89 / 0.95 / 1.00 | 1.00 | 4955 |
| nomut | 1 | 8.55 / 8.09 / 8.71 | 8.48 | 0.54 / 0.55 / 0.54 | 0.55 | 4804 |
| nomut | 2 | 8.25 / 8.29 / 8.05 | 8.50 | 0.54 / 0.54 / 0.54 | 0.54 | 4718 |
| nomut | 3 | 8.14 / 8.46 / 8.78 | 8.54 | 0.54 / 0.55 / 0.55 | 0.55 | 4362 |
| neutral | 1–3 | identical to nomut | | | | |

Neutral's `copyMarked` at the end is 0.45, 0.52 and 0.49. Loose strong share at the end: evolve 0.34, controls 0.50.

Assay (nomut physics, halves equal by letters, share at the start 0.500–0.501 in every case):

| condition | seed | assay share | sd | per world at end | stock |
|---|---|---|---|---|---|
| evolve | 1 | **0.664** | 0.014 | 0.67 0.67 0.66 0.67 0.66 0.64 0.66 0.69 | 43 templates, mean length 5.0 |
| evolve | 2 | **0.709** | 0.019 | 0.71 0.69 0.72 0.68 0.71 0.69 0.74 0.72 | 37 templates, mean length 5.2 |
| evolve | 3 | **0.741** | 0.018 | 0.74 0.75 0.75 0.71 0.72 0.77 0.75 0.73 | 30 templates, mean length 5.0 |
| neutral | 1 | 0.446 | 0.038 | 0.44 0.39 0.41 0.45 0.49 0.50 0.42 0.46 | 40 templates, mean length 8.5 |
| neutral | 2 | 0.437 | 0.060 | 0.44 0.36 0.46 0.41 0.56 0.45 0.40 0.41 | 24 templates, mean length 8.5 |
| neutral | 3 | 0.455 | 0.021 | 0.43 0.49 0.47 0.43 0.45 0.46 0.44 0.46 | 35 templates, mean length 8.5 |

Readout:

- **Traits.** In evolve, copied templates get shorter and stronger on all three seeds: length 9 to about 5, strong
  share 0.56 to 1.00. The end state is 5-letter all-strong chains, whose copy holds 25: above the cold threshold of 21,
  below the warm one of 40. A run of four strong letters holds only 20, so such a copy starts only when all five
  letters dock in the same step. It is the shortest copy that can still start. The controls stay at about 8.5 letters
  and 0.55.
- **Assay.** All 24 evolve worlds are above every founder-null world: evolve 0.64 to 0.77, null 0.40 to 0.57. The
  neutral worlds run from 0.36 to 0.56, at or below the null except one world (0.56) at the null's upper edge. Neutral
  sits below 0.5 because its copied stock includes 8-letter wear-fragment lineages (mean length 8.5), which copy more
  slowly than the founder. Wear made them, not selection, and they lose.
- **Late change.**
  - Seed 2 is still moving through the last quarter (length 5.85 to 5.22, strong 0.89 to 1.00).
  - Seeds 1 and 3 reach the all-strong 5-letter end point by about step 7000 to 10 000 and then sit there.
  - The two traits move in sequence: strong share rises first (0.70–0.89 by the first quarter mark), and length keeps
    falling after strong share is near 1.
  - One direction, one end point, no arms race.
- **Parasites.** The evolve end point is the Spiegelman result. The shortest chains that can still be copied win,
  using only the scarce strong letters (loose G/C falls to 0.34). They are not freeloaders on longer chains: every
  chain copies only on its own template.
- **Picture.** The evolve sheets go from teal 9-letter bars to short orange and red bars. The neutral and nomut sheets
  stay teal throughout.

## History (what was tried)

**Round 1 (fixed length, judged 2 YES and 1 NO).** Strands were fixed ten-letter records. A copy left only if it was
complete, and wear destroyed a strand whole. Neutral flattened pair strengths and made the loose pool kindless.
Evolve raised strong share from 0.50 to 0.62–0.65; the assay gave evolve 0.65–0.76 against neutral 0.38–0.58.

The objecting judge (Codex) said:
- Q1 NO: individuality was prescribed. Fixed-length records, `melt` recognised a complete ten-letter product, and wear
  destroyed strands whole.
- Q4 NO: neutral seed 1 at 0.583 was close to evolve seed 3 at 0.648, and the assay reported only a mean over three
  worlds.

Round 1 also tried variable length first. Surviving partial pieces and asymmetric slips collapsed length to the floor
in neutral as well as in evolve, which is why it fixed length.

**Round 2 (this version).**
1. **Chains of any length, rules on letters and bonds only, as asked.** The first version, with the round-1 settings
   (cold threshold 2, so a single strong letter holds), collapsed every condition into 2- and 3-letter strong chains.
   A strong dimer copied easily, wear fragments could template, and replicators of 4 or more letters died out by step
   5000 even in nomut.
2. **Melt before bond, cold threshold raised** (scanned 2, 8, 11, 14, 17, 19, 21, 23 with docking chance /8, /16,
   /32). A run must hold together before it can bond, so dimers and short weak chains cannot copy. The minimum
   workable length now depends on makeup.
3. **Founder pattern.** With a 10-letter alternating founder at threshold 17, 7- to 9-letter wear fragments copied as
   well as the founder, and the controls drifted to `copyLen` about 7.3. A 9-letter founder with strong letters at
   both ends, at threshold 21, means every wear fragment loses a strong letter and copies worse.
4. **Assay stock.** Drawing it from all chains of 4 or more letters filled it with inert fragments: evolve came out at
   0.45–0.60 and neutral at 0.10–0.16. Drawing it from the templates the observer saw copied in the last 4 tides fixed
   that.
5. **Speed.** Rates are drawn as bit fields of one 32-bit draw, so a run takes about 4 to 12 s and the packet takes
   about 2 minutes.
6. **After an advisor review:**
   - `melt` was restructured so the evolve path never computes completeness, and the birth record moved into an
     observer-only method;
   - wrong letters were made exactly uniform (a bit-field version had weighted them 1/2, 1/4, 1/4);
   - the assay halves are now equal by letters, not by chains. With equal chain counts, the evolved half of short
     chains started at only 0.36–0.40 of the letters.

   The packet was regenerated (the earlier one is kept as `packet-r2-pre-review`). Nomut and neutral numbers did not
   change. Evolve's did, through the different random stream, and the conclusions are the same.

## Weaknesses

- **Few copies in progress at a time.** Copying is sparse and starts all at once. Because a run must hold 21 before
  it can bond, a copy begins only when several neighbouring letters dock in the same step. At any step only a handful
  of the roughly 3500 chains carry docked letters, and about 10 to 12 births happen per tide on average (4200 to 5000 over 400 tides). Half-made copies exist
  (docked letters waiting for bonds; test "half-made copies exist"), but there are few of them. The actively copying
  population is small, so its makeup moves in jumps.
- **Junk.** Most letters in chains sit in inert fragments (2- and 3-letter chains and short wear pieces) that never
  copy and only slowly wear back into loose letters.
- **Neutral sequences cannot drift.** By construction, neutral's sequences and lengths can't change, and its physical
  dynamics equal nomut's. It controls for "any heritable difference that changes no rate", not for mutation bias in
  sequence or length. Evolve's surviving fragments are always shorter, so part of evolve's length decline could be
  mutation pressure. The assay, which runs without errors, says the evolved stock really does copy faster.
- **Neutral assay below 0.5.** Neutral's assay sits below 0.5 rather than at it, because physics (wear) adds weaker
  8-letter lineages to its stock.
- **One direction.** Shorter and stronger, ending at the shortest copyable all-strong chains. There is no arms race
  and no qualitatively new strategy, and on two of three seeds nothing changes after the end point is reached.
- **All-or-nothing end point.** The end-point chains (5 strong letters) can only start a copy when all five letters
  dock in one step, because four hold 20, below the cold threshold.
- **The assay stock is not "all end-of-run chains".** It is the templates of recent births, because most end-of-run
  chains are inert fragments. The founder half is all chains, as specified.
- **Founder choice matters.** A founder with weak ends, or with weak runs, would let wear fragments compete in the
  controls; the founder pattern was chosen so they lose.
