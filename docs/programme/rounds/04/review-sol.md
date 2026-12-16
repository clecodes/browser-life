# review-sol · Sol 6.1

- **Secondary metric mismatch:** `apps/lab/src/programme/rounds/04.ts` advances `streak` only while `x.current` is true, requiring continuous cycle membership. `PLAN.md` specifies targets “closed for 96 consecutive ticks.” A rebound target that remains bonded while its alternate path breaks loses its streak. Clarify the definition or measure bond persistence separately; add a focused test covering that distinction. This affects `TABLES.md`’s sustained result, not the primary closure count.

- **Statistical verification remains limited:** supplied `TABLES.md` contains aggregate results, without per-seed rows or bootstrap implementation. Seed blocking, zero-opportunity inclusion and interval reproduction cannot be independently checked from this evidence.

- **Scientific scope:** positive closure contrasts support the planned path-preservation effect. Neither replacement-specific restoration nor heredity is measured; the inconclusive final contrasts provide no clear lasting advantage at +1920. No additional primary-outcome implementation error is apparent in the supplied code.
