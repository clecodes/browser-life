# review-sol · Sol 6.1

- **The hypothesis is reasonable, but remains exploratory.** `COMPARISONS.md` shows slower repair increased serial counts in homogeneous tanks; its chance interval includes zero. These interventions do not identify selection effects within mixed populations. Suggested wording: “Transmission favored faster repair, while homogeneous controls suggest slower repair can improve serial construction; this motivates a hypothesis of differing outcomes.”

- **Schedule retention does not establish benefit.** The 46/56 unchanged histories (`COMPARISONS.md`, `lines.ts`) support transmission. They do not show inherited schedules caused repeat construction. `INFERENCE.md` correctly reports failed construction and transplant screens.

- **Missing detector tests:** supplied `programme-rhythm.test.ts` tests reject fabricated transfer records, but do not directly challenge `06.ts` with source replacement before completion, child break/rebinding while pending, or ancestral grain reuse. Add those adversarial cases.

- **Static timer/ledger review:** no definite defect found in `timing.ts` or `surface.ts`; supplied fixtures cover payment ordering and expiry well.
