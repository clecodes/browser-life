# review-sol · Sol 6.1

- **Primary criterion fails.** `TABLES.md` reports interior disjoint4 = 0.041667 versus flat = 0.083333. None of the three paired intervals has a positive lower bound. Late serial6 is zero throughout; these results do not support a breakthrough.
- **Triple comparisons use weaker eligibility.** `06.ts::complete` requires source links to predate completion (`t`), whereas `08.ts::words` requires every source link to predate the earliest child link (`first`). Triples can therefore admit staggered source assembly rejected for longer words, limiting interpretation of the reported throughput comparison.
- **Tests leave important rejection paths uncovered.** `programme-braid.test.ts` exercises only four-letter words with mocked separation. It does not test six-letter inheritance, material reuse, overlapping-event deduplication, premature second-generation copying, or the permuted loss quota.
- **Verification evidence is incomplete.** The supplied tables omit eligible completions, verified sequences, replay results, and invariant-check results required by `PLAN.md`; passing those checks cannot be established from these excerpts.
