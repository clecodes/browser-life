# review-sol · Sol 6.1

- **The breakthrough criterion fails.** `docs/programme/rounds/06/TABLES.md` reports three last-half serial releases across 24 paired worlds and two first-half releases. Both primary contrast intervals include zero; `PLAN.md` requires positive lower bounds against both controls. These are sparse, descriptive successes.
- **The detector appears consistent with the stated safeguards.** In `apps/lab/src/programme/rounds/06.ts`, `complete()` checks corresponding parent-link provenance and birth times, prior separation, and disjoint ancestry. `settle()` checks retained child links and graph separation before incrementing `serial`. No clear false-positive mechanism is established by the supplied code.
- **Detector validation is missing from the supplied evidence.** Concrete fixtures should cover docking without templated formation, ancestral-material reuse, link break/reformation while pending, indirect connections to parents, and duplicate counting per bond pair.
- **Physical throughput remains qualified.** Paired worlds have 47 fewer releases per last half than blind worlds; increased exact copying does not establish improved overall release throughput.
