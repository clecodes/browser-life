# review-sol · Sol 6.1

- **Depth is mislabeled.** `TABLES.md` describes non-early columns as last-half measurements, but `06.ts` maintains `depth` across all 9,600 ticks without resetting at 4,800. Report it explicitly as whole-run maximum or supply late-window depth.

- **The blind comparison changes two mechanisms.** In `06.ts`, `rule.blind` removes complement specificity and lowers rung formation probability from 160/1024 to 80/1024. This may balance initial opportunities, but observed differences cannot isolate specificity alone.

- **Validation is incomplete in the supplied evidence.** `TABLES.md` satisfies the planned positive primary bounds numerically, but supplies no per-seed results or bootstrap implementation. No audit, replay, grain-identity event trace, or observer tests are supplied. Particularly needed: rejection of broken/reformed template links, ancestral grain reuse, and daughter links formed before prior release.

- **Throughput remains underdocumented.** Mean word counts and `twice` do not establish repeated disjoint transfers of distinct words in most worlds.
