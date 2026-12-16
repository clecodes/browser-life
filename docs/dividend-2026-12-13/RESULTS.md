# 01 · Dividend

A local gift can travel with the payer's rule into later construction. The evidence is stronger for repeated competition than for a single act repaying a particular helper.

[Question and controls](PLAN.md) · [Research](RESEARCH.md) · [Paired worlds](panel.jsonl) · [Full estimates](summary.json) · [Journal](../programme/JOURNAL.md)

## The full test failed

We used all 384 independently seeded, matched blocks (6,912 tanks). The two-sided 95% intervals below resample blocks 10,000 times. Membership of the two focal lines follows actual winning packets, with no mutation of the focal bit in the path.

| Contrast | Shared grain | Gap |
|---|---:|---:|
| Recipient copies, gift minus dissipation | +0.388 [−0.089, +0.852] | −0.279 [−0.724, +0.154] |
| Payer copies, gift minus keeping | +0.128 [−0.318, +0.599] | −0.016 [−0.367, +0.349] |
| Repeated competition, extra late intact copies per enabled starting side over disabled, whole rings | +0.090 [+0.020, +0.158] | −0.019 [−0.076, +0.038] |

Only the last shared-grain estimate cleared the planned threshold. The contacts shared a firing wave on all 384 first gifts, compared with none when withheld. Of 361 first gifts across a gap, the pair already belonged to one component in 123, and both fired in 123. Missing opportunities contribute zero. At contact 323 pairs shared a founding ring, 23 traced to different rings and 38 had unresolved origins. Across gaps these counts were 35, 283 and 43. Neither geometry isolates kinship.

**Cost matters.** The amended lower charge limit supersedes the original reserve guarantee. Every payer loses 128 units but just 7/384 first contact donors and 67/361 gap donors fell below the reserve for a full packet after the payment. In repeated contact competition with whole rings, 10.2% of payments put packet power at risk and 77.5% went to the same founding ring. No repayment or priority bonus exists. Triggering a neighbour usually releases the payer through a built-in wave. These data do not demonstrate altruism.

## A relative gain with physical coupling

Across whole rings, the contact minus gap difference in intact advantage was +0.109 [+0.016, +0.198] copies per initial side. At contact the gain for enabled lines versus their physically silent versions was +0.144 [+0.067, +0.219]. Disabled lines changed by +0.054 [−0.007, +0.116]. The silent contrast between complementary assignments is exactly zero by symmetry. The uncertainty comes from matched seeds. The extra advantage of whole over mixed placement was +0.036 [−0.041, +0.110], unresolved. The on-bit share of all late contact births including reversions and background contacts increased by 1.08 percentage points [0.31, 1.83] versus silent. This is short-term enrichment in this environment. Nothing in this experiment establishes indefinite growth, additional levels of organization or the spontaneous invention of giving.

The viewer's seed 2 payment at 543 gave six unbroken copies to each line, versus five each when withheld. It is a selected example. The tracked six-sided loop still looks much the same at 1200 and 2350. It is easy to mistake a succession of handoffs for persistence.

## Reproduce

From the checkout root, after installing dependencies. Split the inclusive range into contiguous chunks if desired. Keep results ordered.

```sh
d=docs/dividend-2026-12-13
out=$(mktemp -d)
deno run --no-lock "$d/survey.ts" 21001 21384 > "$out/panel.jsonl"
cmp "$out/panel.jsonl" "$d/panel.jsonl"
deno run --no-lock --allow-read="$d" "$d/report.ts" "$d/panel.jsonl" | cmp - "$d/summary.json"
deno run --no-lock "$d/check.ts"
pnpm vitest run apps/lab/test/dividend*.test.ts
node "$d/export.mjs" "$out/dividend.html"
```
