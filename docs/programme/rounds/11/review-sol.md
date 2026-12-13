# review-sol · Sol 6.1

- **Overstated persistence:** `RESULTS.md` says 240 departures occurred “while fixed deposits remained available.” `11.ts::monitor` never requires either original deposit to remain live during construction or departure. Replace this with “240 selected sites under the intact policy”; 117 had both originals pay for a departing span.
- **Incomplete fork audit:** `surface.ts::freeze` omits `bornAt`, `assistedBy`, contributor membership/bonds/code, `supported`, and cumulative ledgers from its hash. Matching hashes establish equality of selected fields, not complete state. Add explicit state comparisons.
- **Missing detector tests:** `programme-relay.test.ts` injects synthetic `onCopy` records, bypassing `06.ts::complete/settle`. Add integration negatives for child break/reformation, material reuse, and source discontinuity before completion. Deposition tests also bypass `drop`, leaving simultaneous pre-loss component capture untested.
- **Conclusions otherwise restrained:** `INFERENCE.md` correctly fails the copying gate and does not establish displacement superadditivity or individual-site necessity.
