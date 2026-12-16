# review-opus · Claude Opus 5.5

**Round 01: Dividend implementation and census against the amended plan**

The code mostly follows the amended plan, including same-tick ordering. There are three material issues and two assumptions I could not check from the supplied files.

1. **Stale cost claim.** The plan still says the donor "keeps at least 320". The amended donor floor is 160, so a donor can drop to 32. Treat the 320 sentence as superseded, and report the `weak` (<448) prevalence prominently.
2. **`together` is measured after treatment.** `advance()` rebuilds the graph after `step()`, so arm-specific flashes, removals and possibly `move()` remaps feed into it. That makes it a post-treatment covariate. If it differs across arms, `report.ts` validation throws; it should come from the snapshot taken in `begin()`.
3. **The silent comparison adds nothing.** By construction the silent advantage is exactly zero, so criterion (c) is just the whole-ring advantage. It is not evidence that the effect exceeds drift.

**Unchecked assumptions:**
- `settle()` assumes emitted packets are the last `log.emitted.length` entries of `packets`, in the same order.
- The gap route treats a vertical link as "empty" when its voltage is 0. A bonded link with zero charge would wrongly count as an open port.

Ordering itself holds: donor and recipient charge bands can't overlap, nominations use one snapshot, and targets are deduplicated.
