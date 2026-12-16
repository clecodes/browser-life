# Credence · Restricting dispersal to founder descendants

## Exploratory plan

This post hoc comparison was proposed after seeing the primary results. Across eight passages, only 82.4% of steady migrants and 83.3% of shifting migrants traced their signals back to that tank's initial rings. Does admitting the descendants of background contacts dilute specialization? The [original protocol](PLAN.md) and its primary analysis stand unchanged.

Repeat active training on the same 128 paired population IDs (11001–11128) and passage seeds. Within a tank, all assembly and transmission continue as before. For dispersal alone restrict eligibility to post-1,200 contacts with an uninterrupted winning-packet path back to a founder of this passage. Use that same restricted pool for the final assay. Retain the incoming bank of eight on an empty draw pool. Record rescues and eligible counts separately by water.

The endpoint is the change in final functional specialization, restricted minus original. In each protocol subtract the silent-rule interaction from the expressed interaction, as in the original analysis. Compare matched populations with 10,000 paired whole-population resamples and two-sided 95% percentile intervals. A positive lower bound would support dilution under this protocol. A null interval leaves uncertainty. This comparison combines changes to recruitment in seven passages and eligibility for the final assay. It cannot isolate those effects or establish a change in physical output. There is no new transplant.

## Results

Restricting dispersal changed the estimated interaction by **+0.58 percentage points** [−1.42, +2.58]. This follow-up leaves dilution unresolved. The same seeds were reused deliberately, so it is a sensitivity analysis of the original populations.

| Dispersal | Steady migrants | Shifting migrants | Rescues, steady / shifting | Net interaction in percentage points [95% interval] |
|---|---:|---:|---:|---:|
| All signal descendants | 195,204 | 164,512 | 0 / 0 | +0.34 [−0.72, +1.39] |
| Founder descendants only | 159,231 | 139,135 | 0 / 0 | +0.93 [−0.80, +2.71] |

Counts sum all eight passages. All restricted migrants were founder descendants. No bank needed rescue among 1,024 passages per environment under either protocol. The first tank of each pair matched the original on all recorded quantities except the eligibility histogram and rescue field, which depend on filtering. Later tanks can diverge as soon as the founder draw differs.

## Reproduce

Run at the checkout root. The [script](followup.ts) accepts an inclusive range of population IDs. The comparison reads two active archives and pairs by population ID and seed. Only the original contains transplants. The comparison checks that each net interaction also matches its standalone estimate.

```sh
d=docs/credence-2026-12-13
out=$(mktemp -d)
deno run --no-lock "$d/followup.ts" 11001 11128 > "$out/followup.jsonl"
cmp "$d/followup.jsonl" "$out/followup.jsonl"
deno run --no-lock --allow-read="$d" "$d/followup.ts" compare "$d/populations.jsonl" "$d/followup.jsonl"
```
