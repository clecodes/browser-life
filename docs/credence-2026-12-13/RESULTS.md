# Credence · When should descendants trust inherited experience?

**The rules can change how a descendant assembles. These runs leave selection for local expertise unresolved.** A fast response to contradictory evidence pays in shifting water when imposed across the entire tank. We found no reliable home advantage when independent links transmitted the rules themselves.

[Research](RESEARCH.md) · [Plan and decision criteria](PLAN.md) · [Results by population](populations.jsonl) · [Drift control](null.jsonl) · [Estimates](summary.json) · [Founder-only follow-up](FOLLOWUP.md)

## Look at the first contradiction

Run `pnpm dev` and open `/credence/`. The development page and the offline export use the same local simulator. The dropdown opens on an actual construction vote. Select **Replay handoff** to follow the winning packet from an older ring, select any recorded weight to inspect the feedback that changed it, then **Vote** to return to the decision. **Undo mutation** reruns the whole tank from the start with the parent’s rule restored at that one birth. Scrub either world and switch between them at the same tick.

A signal carries a signed association and a four-bit learning rule. The low two bits cap what the new contact accepts. A third allows forgetting one unit on every second update. The fourth counts evidence against the current sign three times. The acquired association and construction code remain separate. Each supported link forecasts actual load from a noisy colour. A miss costs up to two charge. Every 48 supported harvests the link can update. A vote at that tick still uses the old belief. Local forecasts select a row of the link’s existing construction policy. A better forecast can therefore change a join in either direction.

| Story | What changed in the actual link | Decision with a willing partner | Restore just this newborn’s original rule |
|---|---|---|---|
| `?case=conflict` · seed 118 | Link 2430 accepted +2 of +3. A mutation cut disagreement gain from three to one. The first contrary sample at 929 left +1. | Blue meant rough at port 1635. It predicted calm and joined at 937. | The same sample left −1. It predicted rough and refused. A bridge formed at 1014, 77 ticks later. |
| `?case=forget` · seed 28 | Link 1746 accepted −3. With fading enabled, two positive samples brought it to zero. | It guessed rough correctly and refused port 951 at 1066. | It held −1, voted to join, paid, and the current broke the bridge at 1068. |
| `?case=inherit` · seed 28 | Link 1884 accepted only −1 of −3. Three positive samples brought it to +2. | It predicted rough water correctly and refused a join at port 1023 at 1088. | It reached zero, guessed calm, joined, and lost the bridge at 1090. |

The two seed 28 links share a parent discharge and the same later child discharge at 1225. In each separate rerun the child discharged at 1230 with a later bridge. The examples were selected on development seeds and are related. Only the forecasts are scored right or wrong. A changed vote does not isolate the cause of a later discharge. [The audit](audit.ts) verifies donor, packet, receipt, same pre-vote evidence, consent, payment and disjoint ring membership in both histories. [Event records](audit.json)

**Blank start** applies the same rule to the same observations starting at zero. **Parent rule** reprocesses those observations with the donor’s cap, fading and gain. Neither row drives the simulation. **Inherited influence** compares current weight with the blank start. Pink includes reaching or leaving zero. The belief can differ even when the keyed guess would give the same answer. The colour strip reveals the convention to the viewer alone. Forecasts never read the reversal schedule.

## Population experiment

We ran 128 paired populations in steady and shifting water. Each completed eight 2,400-tick passages with the same initial trait balance and paired water seeds. Reversals only change how to interpret the colour cue. Error probability stays at 1/8. Mutations flip a random rule bit in 1/16 of successful signal births on average. An independently mutating silent rule rides on the same packet. It can hitchhike.

Dispersal is imposed between tanks. Each signal contact born after tick 1,200 contributes one entry. Eight draws with replacement seed the next tank. Only the two rules travel between tanks. The actual learned weights, the construction codes and the grains start afresh. Each tank conserves matter independently. No score selects the migrants. A fast lineage can supply many entries and each transfer can discard rare rules. The experiment tests serial dispersal with supplied variants. It makes no claim about unlimited evolution inside one aquarium.

The main panel contains 2,048 active training tanks, 2,048 drift-only tanks with both rules silent and 1,792 frozen-trust transplants. The active passages logged 30,807 mutations in 495,016 signal births in steady water and 27,717 in 441,902 in shifting water. No active passage required a rescue. Fourteen steady and nine shifting passages produced zero sampled late copies. All entered the analysis. The viewer can replay each active training tank by population ID, water and passage. It checks forecast and construction totals against the archive.

### Did experience favour locally useful rules?

For the primary test each rule receives +3 through its own cap. We score six forecasts made before feedback, integrating over all 64 noise histories. We use both a stable sign and a + − − − + + sign sequence. The interaction sums the advantage of the steady origin on the steady challenge and the shifting origin on the changing challenge. The net estimate subtracts the same interaction computed on the silent rules. Each interval below uses 10,000 paired whole-population resamples. Percentage points are abbreviated pp.

| Test | Estimate | 95% interval |
|---|---:|---:|
| Working rules, raw interaction | +0.46 pp | −0.39 to +1.34 |
| Silent rules on the same signals | +0.11 pp | −0.73 to +0.97 |
| **Primary net forecast interaction** | **+0.34 pp** | **−0.72 to +1.39** |
| Net steady home advantage | +0.09 pp | −0.44 to +0.60 |
| Net shifting home advantage | +0.25 pp | −0.43 to +0.93 |
| Net interaction, transmission depths 4–6 weighted equally | +0.63 pp | −0.53 to +1.77 |
| Drift-only panel interaction after silent subtraction | +0.74 pp | −0.18 to +1.67 |
| Primary minus drift-only | −0.39 pp | −1.71 to +0.89 |
| Net late-copy interaction in fresh tanks | +0.73 copies per tank | −0.71 to +2.20 |
| Net transplant forecast interaction, pooled by prediction | −0.07 pp | −1.27 to +1.10 |
| Same contrast, equal weight per tank | −0.24 pp | −1.41 to +0.90 |

Neither planned positive lower bound was met. The drift-only panel reached a larger point estimate than the working rules. Each population contributed at all three depths in the sensitivity check. Around one in six migrants lacked an uninterrupted winning-signal chain to the founders. The [exploratory follow-up](FOLLOWUP.md) used 2,048 additional tanks to restrict dispersal to founder lineages. The change of +0.58 pp [−1.42, +2.58] leaves the role of background contacts unresolved.

### The mechanisms did operate

In a separate [replay of the 2,048 training tanks](usage.json) we held each actual input fixed and suppressed just one mechanism. We counted contacts born by signal after tick 480. These are repeated observations within worlds. The population remains the unit of inference.

| Mechanism | Steady opportunities → changed weight | Shifting opportunities → changed weight |
|---|---:|---:|
| Nonzero packet, cap versus unrestricted receipt | 347,380 → 145,742 | 263,529 → 74,344 |
| Nonzero weight on an even update, fading versus no fading | 740,855 → 132,950 | 628,975 → 192,158 |
| Evidence opposing a nonzero weight, triple versus ordinary gain | 238,409 → 100,076 | 657,821 → 209,127 |

In shifting water, 72,966 conflict updates left a strictly opposite nonzero sign compared with ordinary gain on that same input. Rules with the triple gain made up 29.5% of final steady migrants and 32.1% of shifting migrants, weighting populations equally. Silent counterparts were 28.8% and 29.9%. Mean caps were 2.14 and 2.15. Fading was enabled in 26.5% and 28.0%. All three adjusted between-water intervals include zero.

Starting from a +3 packet, 23.4% and 24.1% of final rules reached a negative sign after one contrary observation, including zero-cap receivers. After two, the shares were 50.3% and 50.4%. After + + −, 68.4% and 66.1% still held a positive sign. With the same final observation after − −, none remained positive. The latter bound follows from the available rule set.

### Is there a payoff available?

The fixed controls apply to every contact, including background construction. Rule 3 accepts the whole packet, never fades and updates by one. Rule 0 starts blank. Rule 13 accepts at most one, fades and triples contrary evidence. Late copies count sampled ring discharges after tick 1,500 at depth four or greater. Across 128 matched fresh tanks per cell, each with 48 founding grains, the totals were as follows.

| Water | Fixed rule | Pooled forecast accuracy | Late copies | Copies per 100 founding grains |
|---|---|---:|---:|---:|
| Steady | Full receipt | 84.44% | 1,375 | 22.38 |
| Steady | Blank | 75.14% | 1,334 | 21.71 |
| Steady | Fast | 77.18% | 1,352 | 22.01 |
| Shifting | Full receipt | 52.14% | 1,122 | 18.26 |
| Shifting | Blank | 55.51% | 1,163 | 18.93 |
| Shifting | Fast | 67.61% | 1,351 | 21.99 |

An exploratory paired contrast weights each tank equally. In shifting water the fast rule gained 15.45 pp [15.21, 15.69] and 1.79 late copies per tank [0.79, 2.79] over full receipt. In steady water it lost 7.26 pp [−7.38, −7.14] with an uncertain copy difference of −0.18 [−1.02, +0.68]. These contrasts combine all three settings and do not identify a single winning trait. Paid connections include both joins and redirects. Their counts, charge lost, prediction denominators and per-grain yields for every transplant are in [summary.json](summary.json).

The strongest clue is a mismatch between the payoff and transmission. Rule 13 was only 3.38% of final shifting migrants. Rule 3 was 32.80%, close to its silent counterpart at 32.27%. A whole tank may benefit from a strategy even when the particular link paying for it rarely supplies the next packet. A useful next test would follow who pays, which neighbouring structures benefit and whose signals actually found the next ring. The current comparison cannot distinguish that explanation from bottlenecks, short runs or neutral drift.

## Reproduction

Run from this worktree after `pnpm install`. The two survey ranges can be split into disjoint inclusive batches and concatenated in ID order. Use a temporary directory for rechecks.

```sh
d=docs/credence-2026-12-13
out=$(mktemp -d)
deno run --no-lock "$d/survey.ts" active 11001 11128 > "$out/populations.jsonl"
deno run --no-lock "$d/survey.ts" null 11001 11128 > "$out/null.jsonl"
deno run --no-lock --allow-read="$out" "$d/report.ts" "$out/populations.jsonl" "$out/null.jsonl" > "$out/summary.json"
deno run --no-lock --allow-read="$d" "$d/banks.ts" > "$out/banks.json"
deno run --no-lock "$d/audit.ts" > "$out/audit.json"
deno run --no-lock --allow-read=. "$d/usage.ts" > "$out/usage.json"
for f in populations.jsonl null.jsonl summary.json banks.json audit.json usage.json
do
  cmp "$out/$f" "$d/$f" || exit 1
done
pnpm typecheck
pnpm vitest run apps/lab/test/credence*.test.ts apps/lab/test/imprint*.test.ts
node "$d/export.mjs" "$out/Credence.html"
node "$d/viewer.js" "$out/Credence.html"
```

The export embeds its scripts, results, founder banks and fonts. [viewer.js](viewer.js) is a Playwright page check for a fresh load of the default story. The production site and the core CPU and GPU rules are unchanged.
