# Replay · Programme IV

Open [Neritic](Neritic.html) directly. Gallery chooses the experiment. Guide cues a recorded event. Experiment sets the seed and the treatment. H switches the unaided view, a click selects a chain, L magnifies it. [Fieldbook](Fieldbook.html) plays the browser films and plots the paired censuses. The film window runs from 15 ticks before the annotated tick to 26 ticks after it. A cut can be easier to see a few frames after the event. Film choices illustrate outcomes. The screening code uses every eligible release.

Use the full checkout and its pnpm dependencies. The final checks used Node 26.15.0 and Python 3.12.16. Run these commands from the repository root.

```sh
node tools/neritic/delta.ts 31 3103 20 live
node tools/neritic/replay-shore.mjs 31 live 3103
python3 -B tools/neritic/gain.py 37
```

The first command prints an array with one record. Omit live for all four arms. The second compares all archived fields for the chosen record. Omit the seed and condition to check a panel. The third prints quarterly signed means, late stock, entry count, number of direct children released within four days, covariance with that count, mean gain change per edge and final counts below and above zero. Entry days exclude the first and last four days. Mortality before four days never excludes an entrant.

### Reading a record

A day takes 960 ticks. Each numbered panel stores one seed per JSONL line in live, off, clone, redraw order. The clear replays and long watch each store only the live condition. These are historical slot names. [Use the actual treatment labels](../../apps/lab/src/neritic/variants.ts). Each run stores the initial and final matter total, initial biological energy, new light credits, spent and remaining energy, and SHA-256 of selected model state. Every tick calls the simulation's conservation and structure checks. The water solver is externally driven and has no kinetic-energy ledger. The check compares exact integer matter and biological reserve credits, including active plants and grains. It is not a thermodynamic proof.

The daily census lists day, count, founding labels, cumulative live releases, cumulative deaths, maximum generation reached, distinct green-unit strings then alive and the bottom-quarter fraction of sampled bodies that day. A green string omits turns and hardening. Late stock is nonfounder mass summed over 40-tick samples divided by the count of scheduled late samples. Zero is included after extinction. The late zone is 50% through just below 85% of tank height. Meal heights use the consumer's front at uptake, release heights the child's leading plate. A release need not be fertile.

In records, k is ordered from front to tip. Take A as zero. Divide by five, subtract two from the quotient for the turn in 32-degree increments, and use the remainder for green tissue out of four. Flag 1 marks flexible material. f is the founder. n is the chain length at its first subsequent live release and next is that child's identifier. From 32, n0 and retained describe the split that produced this entry. From 37, g is the copied coefficient, response the effective setting and survivor tuples give id, family, mass, gain, power, weave, adhesion, reserve response and expressed pattern. Large runs are bounded by finite material but event records grow with time.

### Recompute the screens

These read the archive without editing it. The ledger rechecks lineage, duration, release counts and the mass and energy residuals independently of the browser. The final script regenerates the seven supplementary forks into output and compares them byte for byte.

```sh
python3 -B tools/neritic/ledger.py 31 32 33 34 35 36 37 38 38b 39 40 clear40 fourth-watch
python3 -B tools/neritic/neighbours.py
python3 -B tools/neritic/gain.py 37
python3 -B tools/neritic/swap.py
python3 -B tools/neritic/align.py
python3 -B tools/neritic/afterlight.py
bash tools/neritic/forks.sh
```

Afterlight stores the same pre-pulse state in clear seeds 4011–4014 as in dim seeds 4001–4004. The seed offset is reserved for those paired controls in study 40. Study 38 uses a corresponding offset for the alternate placement of the six tags. Both options are in the browser experiment settings. Enter the offset seed to see the control. The alternate panels are separate files. The counters in studies 39 and 40 may include transmitted gain values that have no effect. The effective response is fixed by the arm.

The [selected example](Descent.html?round=40&seed=4004&id=425) shows three replay branches below the plate drawings. The [supplementary file](data/forks40.jsonl) uses one object per line. The first four lines record mean late stock and late releases after setting effective gain to zero immediately before every angular update after day 18. The final three track plate identities through eight days after 414 separates. All three start identically through tick 35,652. The edits-off intervention begins when 414 separates, before any new growth on it. Controller edits for its future releases also stop. Freeze covers this fragment and every released branch of it. It does not change the frozen fragment's original controller. Each branch assigns the first three plates numbers 1–3 and assigns successive numbers to new assemblies anywhere in this subfamily. Gaps can arise from discarded plates and parallel branches. The numbers track assemblies, not atoms. A reused plate can contain more recent cargo.

In the panel a fresh double requires the same mixed key on three consecutive releases along the first-child path. The first two carriers must each grow and issue within four days. At least twice the key length must be present before each cut. Since loss is distal and material only appends, that suffices to put every old plate upstream of the released suffix. It is deliberately conservative if plates are lost and rebuilt. Flexibility and the rest of the controller are separate. The productive-first measure is weaker and permits changes to the key. See [study 40](rounds/40.md).

### Rebuild the panels

These commands replace the named JSONL results in this checkout. For read-only verification use `node tools/neritic/replay-shore.mjs 40 live 4004` or substitute another panel, arm and seed. For the long watch use `node tools/neritic/replay-shore.mjs fourth-watch live 1`.

```sh
bash tools/neritic/delta.sh 31 20
bash tools/neritic/delta.sh 32 20
bash tools/neritic/delta.sh 33 16
bash tools/neritic/delta.sh 34 16
bash tools/neritic/delta.sh 35 16
bash tools/neritic/delta.sh 36 20
bash tools/neritic/delta.sh 37 24
bash tools/neritic/delta.sh 38 16
bash tools/neritic/delta.sh 38 16 38b 10
bash tools/neritic/delta.sh 39 16
bash tools/neritic/afterlight.sh
```

### Films and offline edition

Browser captures use the project's Playwright Chromium and FFmpeg. Run `pnpm --filter @bl/lab dev --host 127.0.0.1 --port 5848`. For other rounds take the seed, tick and fragment from [the event list](../../apps/lab/src/neritic/episodes.ts). The accelerated light sequence starts at tick 16,320 and advances 20 ticks per frame through 20,140. Ordinary films use consecutive simulation ticks. The still is taken at frame 22.

```sh
url=http://127.0.0.1:5848/neritic/
node tools/neritic/film.mjs 40 4004 36619 "$url"
node tools/neritic/film.mjs 40 4004 36619 "$url" lens40 414
node tools/neritic/film.mjs 40 4004 38430 "$url" curl40 425
node tools/neritic/film.mjs 40 1 107406 "$url" fourth-watch
NERITIC_STEP=20 NERITIC_FRAMES=192 node tools/neritic/film.mjs 40 4001 16335 "$url" turbidity
```

Stop the development server after filming. Build from the root. The final command writes Neritic-field-kit-IV.zip in the parent directory. Extract it and open Neritic/Start.html.

```sh
mkdir -p output
node tools/neritic/thumbs.mjs
node docs/programme/standalone.mjs docs/neritic/Neritic.html neritic
node tools/neritic/descent.mjs
node tools/neritic/fieldbook.mjs
node tools/neritic/check.mjs docs/neritic/Neritic.html 31 40
node tools/neritic/check-descent.mjs
node tools/neritic/check-fieldbook.mjs
python3 -B tools/neritic/bundle.py
```
