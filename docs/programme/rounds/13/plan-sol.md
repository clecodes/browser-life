# plan-sol · Sol 6.1

- **Locality:** connected-component separation requires graph-wide reachability. Specify a physical, locally propagated signal and its latency, or make the facing-contact latch primary. Bath-phase access in the timer also needs justification under the local-cue restriction.
- **State semantics:** define competing pending writes to one port, commitment versus break ordering, and same-tick reattachment. State whether commitment changes existing deadlines; otherwise “silent” may conflate construction expression with timer resets.
- **Timer attribution:** matching pooled acceptance and commit ages can hide differences by donor code, topology and survival. Prespecify code-stratified diagnostics and Monte Carlo calibration uncertainty; passing current thresholds supports only a limited timing-control interpretation.
- **Estimands:** “again” measures a world-level policy effect. Chance compares selected release cohorts; neither establishes an individual inheritance benefit. Report cohort sizes and committed-code continuity alongside both outcomes.
- **Validation:** add deterministic fixtures for indirect attachment, source fragmentation, competing writes and break/commit ties. Ledger balance alone cannot detect incorrect ownership or event ordering.
