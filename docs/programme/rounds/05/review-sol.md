# review-sol · Sol 6.1

- **Joint reconstruction fails the planned criterion.** `TABLES.md` gives mixed excess **0.09082, 95% CI [−0.022461, 0.21924]**. The four spatial contrasts pass, but this supports imposed spatial memory; it does not establish cooperative reconstruction or heredity.
- **The planned global-cycle control is missing.** `PLAN.md` requires global cycles to distinguish additional growth from specific recovery. `TABLES.md` omits them, and `03.ts`’s `growth()` records extensions, mergers, held edges and dominance without recording total cycle rank.
- **Verification evidence is absent.** `03.ts::check()` and `05.ts::metrics()` contain accounting assertions, but no supplied test results demonstrate deterministic replay, unique-grain conservation through `mix()`, preserved cooling deadlines, complete washout, or matched attempts across active arms. Trace accounting should also be checked during depletion; the final assertion only checks total spending.

No definite implementation defect is established by the supplied excerpts.
