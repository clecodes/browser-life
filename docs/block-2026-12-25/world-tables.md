How long the two arms stay the same world (same seed, digest and live cell count compared after every step):

| seed | first step the digests differ | first step the cell counts differ | first step a blocked cell changed mode in B |
| --- | --- | --- | --- |
| 1 | never in 36000 | never in 36000 | never |
| 2 | 20026 | 20077 | 20026 |

Blocking (counted at every step, all 36,000). "Tries": ready cells that reached the blocked test. A waiting cell is counted again each step; "episodes" counts unbroken waits.

| arm | seed | divisions | tries | found blocked | share of tries | episodes | blocked by another body | by own body only | only by a daughter made that step | blocked where the plan's blocked mode is not the mode itself (B: changed mode; A: silent) | of those, sent to a resting mode |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 4014 | 137345 | 120583 | 87.8 % | 520 | 40536 | 80047 | 0 | 0 (0 at the start of a wait) | 0 |
| A | 2 | 3613 | 146872 | 114281 | 77.8 % | 530 | 40837 | 73443 | 1 | 1226 (12 at the start of a wait) | 0 |
| B | 1 | 4014 | 137345 | 120583 | 87.8 % | 520 | 40536 | 80047 | 0 | 0 (0 at the start of a wait) | 0 |
| B | 2 | 3489 | 137367 | 110535 | 80.5 % | 460 | 37585 | 72948 | 2 | 1 (1 at the start of a wait) | 0 |

Arm B: what a cell did after a blocked change of mode (each followed up to 600 steps; a second change while followed is "again"):

| seed | changed mode | followed | changed again while followed | then a kept daughter at another lattice place | of those, made by the mode it was sent to | of those direct ones, blocked by another body | spot still blocked when the new cell came (all kept-elsewhere) | kept daughter at the blocked place after all | released a daughter | died first | nothing in 600 steps | still followed at the end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |

New plans (a plan is its 16 entries and its 16 blocked modes, in both arms):

| arm | seed | plans made (addPlan calls) / distinct | by sort of last error | distinct plans carrying a changed blocked mode | new plans seen at a sample | ever 5+ bodies (any size) / 5+ bodies of 6+ cells | ever 2 % of cells | over 10 % of cells | cells on new plans: mean / end | cells on plans with a changed blocked mode: mean / max / end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 25 / 24 | 20 field error; 4 blocked-mode error | 4 | 22 | 0 / 0 | 3 | none | 3.7 % / 8.5 % | 0.3 % / 1.1 % / 0.4 % |
| A | 2 | 28 / 28 | 24 field error; 4 blocked-mode error | 5 | 28 | 3 / 0 | 4 | plan 13 from step 16500 | 12.1 % / 14.7 % | 1.4 % / 2.5 % / 1.3 % |
| B | 1 | 25 / 24 | 20 field error; 4 blocked-mode error | 4 | 22 | 0 / 0 | 3 | none | 3.7 % / 8.5 % | 0.3 % / 1.1 % / 0.4 % |
| B | 2 | 23 / 23 | 21 field error; 2 blocked-mode error | 2 | 23 | 1 / 0 | 6 | plan 13 from step 16500 | 11.2 % / 10.0 % | 0.9 % / 2.5 % / 0.0 % |

Top new plans by peak share of cells (up to 6 per run):

| arm | seed | plan | founder plan | steps from it | last error | changed blocked modes | peak share | at step | mean share over the samples | most bodies at a sample (any / 6+ cells) | seen from - to | times its cells were found blocked | of those with a changed blocked mode | grown alone: founder cells -> plan cells | same grown outline as its founder plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 15 | 3 | 1 | field error | 0 | 3.6 % | 34500 | 1.0 % | 4 / 2 | 20000 - 36000 | 5484 | 0 | 23 -> never stops | no |
| A | 1 | 6 | 3 | 1 | field error | 0 | 2.5 % | 6000 | 0.6 % | 3 / 1 | 6000 - 23500 | 0 | 0 | 23 -> 23 | yes |
| A | 1 | 9 | 1 | 1 | field error | 0 | 2.1 % | 19500 | 0.8 % | 2 / 1 | 7500 - 36000 | 26 | 0 | 25 -> 25 | yes |
| A | 1 | 20 | 3 | 1 | field error | 0 | 1.8 % | 35500 | 0.3 % | 2 / 1 | 26500 - 36000 | 0 | 0 | not grown (under 2 %) |  |
| A | 1 | 25 | 3 | 1 | field error | 0 | 1.7 % | 35000 | 0.2 % | 2 / 1 | 32500 - 36000 | 674 | 0 | not grown (under 2 %) |  |
| A | 1 | 10 | 1 | 1 | blocked-mode error | 1 | 1.1 % | 13000 | 0.2 % | 2 / 1 | 9500 - 20500 | 0 | 0 | not grown (under 2 %) |  |
| A | 2 | 13 | 3 | 1 | field error | 0 | 10.2 % | 16500 | 4.0 % | 11 / 4 | 13500 - 36000 | 2660 | 0 | 23 -> 21 | no |
| A | 2 | 5 | 2 | 1 | field error | 0 | 6.1 % | 15000 | 3.8 % | 6 / 3 | 6000 - 36000 | 3680 | 0 | 21 -> 22 | no |
| A | 2 | 4 | 3 | 1 | field error | 0 | 2.7 % | 24500 | 1.1 % | 3 / 1 | 6000 - 36000 | 420 | 0 | 23 -> 19 | no |
| A | 2 | 7 | 3 | 1 | blocked-mode error | 1 | 2.4 % | 13000 | 1.1 % | 5 / 1 | 7000 - 34500 | 3780 | 1226 | 23 -> 23 | yes |
| A | 2 | 15 | 3 | 1 | field error | 0 | 1.6 % | 31500 | 0.6 % | 2 / 1 | 15000 - 36000 | 283 | 0 | not grown (under 2 %) |  |
| A | 2 | 29 | 3 | 1 | blocked-mode error | 1 | 1.1 % | 35000 | 0.1 % | 1 / 1 | 32000 - 36000 | 0 | 0 | not grown (under 2 %) |  |
| B | 1 | 15 | 3 | 1 | field error | 0 | 3.6 % | 34500 | 1.0 % | 4 / 2 | 20000 - 36000 | 5484 | 0 | 23 -> never stops | no |
| B | 1 | 6 | 3 | 1 | field error | 0 | 2.5 % | 6000 | 0.6 % | 3 / 1 | 6000 - 23500 | 0 | 0 | 23 -> 23 | yes |
| B | 1 | 9 | 1 | 1 | field error | 0 | 2.1 % | 19500 | 0.8 % | 2 / 1 | 7500 - 36000 | 26 | 0 | 25 -> 25 | yes |
| B | 1 | 20 | 3 | 1 | field error | 0 | 1.8 % | 35500 | 0.3 % | 2 / 1 | 26500 - 36000 | 0 | 0 | not grown (under 2 %) |  |
| B | 1 | 25 | 3 | 1 | field error | 0 | 1.7 % | 35000 | 0.2 % | 2 / 1 | 32500 - 36000 | 674 | 0 | not grown (under 2 %) |  |
| B | 1 | 10 | 1 | 1 | blocked-mode error | 1 | 1.1 % | 13000 | 0.2 % | 2 / 1 | 9500 - 20500 | 0 | 0 | not grown (under 2 %) |  |
| B | 2 | 13 | 3 | 1 | field error | 0 | 10.2 % | 16500 | 3.4 % | 11 / 4 | 13500 - 36000 | 2536 | 0 | 23 -> 21 | no |
| B | 2 | 5 | 2 | 1 | field error | 0 | 6.1 % | 15000 | 2.9 % | 4 / 2 | 6000 - 36000 | 3973 | 0 | 21 -> 22 | no |
| B | 2 | 17 | 1 | 1 | field error | 0 | 3.5 % | 31000 | 1.1 % | 3 / 2 | 21000 - 36000 | 835 | 0 | 25 -> 17 | no |
| B | 2 | 19 | 3 | 1 | field error | 0 | 2.7 % | 36000 | 0.6 % | 3 / 1 | 23500 - 36000 | 0 | 0 | 23 -> 23 | yes |
| B | 2 | 4 | 3 | 1 | field error | 0 | 2.5 % | 25000 | 1.1 % | 1 / 1 | 6000 - 36000 | 233 | 0 | 23 -> 19 | no |
| B | 2 | 7 | 3 | 1 | blocked-mode error | 1 | 2.4 % | 13000 | 0.9 % | 4 / 1 | 7000 - 35500 | 2437 | 1 | 23 -> 23 | yes |

Every new plan that carries a changed blocked mode and was seen at a sample (the plans measure 3 is about):

| arm | seed | plan | founder plan | last error | changed blocked modes | peak share | at step | mean share | seen from - to | times found blocked | with a changed blocked mode (B: mode changes) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 10 | 1 | blocked-mode error | 1 | 1.1 % | 13000 | 0.2 % | 9500 - 20500 | 0 | 0 |
| A | 1 | 24 | 3 | blocked-mode error | 1 | 0.6 % | 33500 | 0.1 % | 32000 - 36000 | 746 | 0 |
| A | 1 | 26 | 2 | blocked-mode error | 1 | 0.2 % | 36000 | 0.0 % | 34000 - 36000 | 0 | 0 |
| A | 1 | 22 | 3 | blocked-mode error | 1 | 0.2 % | 35500 | 0.0 % | 30500 - 35500 | 0 | 0 |
| A | 2 | 7 | 3 | blocked-mode error | 1 | 2.4 % | 13000 | 1.1 % | 7000 - 34500 | 3780 | 1226 |
| A | 2 | 29 | 3 | blocked-mode error | 1 | 1.1 % | 35000 | 0.1 % | 32000 - 36000 | 0 | 0 |
| A | 2 | 22 | 3 | blocked-mode error | 1 | 0.5 % | 36000 | 0.1 % | 26500 - 36000 | 0 | 0 |
| A | 2 | 8 | 1 | blocked-mode error | 1 | 0.5 % | 10000 | 0.1 % | 7000 - 12500 | 0 | 0 |
| A | 2 | 17 | 3 | field error | 1 | 0.2 % | 26000 | 0.0 % | 21500 - 26500 | 0 | 0 |
| B | 1 | 10 | 1 | blocked-mode error | 1 | 1.1 % | 13000 | 0.2 % | 9500 - 20500 | 0 | 0 |
| B | 1 | 24 | 3 | blocked-mode error | 1 | 0.6 % | 33500 | 0.1 % | 32000 - 36000 | 746 | 0 |
| B | 1 | 26 | 2 | blocked-mode error | 1 | 0.2 % | 36000 | 0.0 % | 34000 - 36000 | 0 | 0 |
| B | 1 | 22 | 3 | blocked-mode error | 1 | 0.2 % | 35500 | 0.0 % | 30500 - 35500 | 0 | 0 |
| B | 2 | 7 | 3 | blocked-mode error | 1 | 2.4 % | 13000 | 0.9 % | 7000 - 35500 | 2437 | 1 |
| B | 2 | 8 | 1 | blocked-mode error | 1 | 0.5 % | 10000 | 0.1 % | 7000 - 12500 | 0 | 0 |

The same, summed per run:

| arm | seed | such plans seen at a sample | best peak share | ever 2 % | sum of their mean shares | field-error-only new plans seen | their best peak | sum of their mean shares |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 4 | 1.1 % | 0 | 0.3 % | 18 | 3.6 % | 3.4 % |
| A | 2 | 5 | 2.4 % | 1 | 1.4 % | 23 | 10.2 % | 10.7 % |
| B | 1 | 4 | 1.1 % | 0 | 0.3 % | 18 | 3.6 % | 3.4 % |
| B | 2 | 2 | 2.4 % | 1 | 0.9 % | 21 | 10.2 % | 10.2 % |

Lineages of the new plans that ever held 2 % of cells:

- A seed 1, plan 15 (peak 3.6 % at 34500), from founder plan 3:
  - plan 3 -> 15: field error. mode 15: act 8->1. Grown alone: 23 -> never stops (cell limit reached) cells, outline changed.
- A seed 1, plan 6 (peak 2.5 % at 6000), from founder plan 3:
  - plan 3 -> 6: field error. mode 14: child 0->7. Grown alone: 23 -> 23 cells, same outline.
- A seed 1, plan 9 (peak 2.1 % at 19500), from founder plan 1:
  - plan 1 -> 9: field error. mode 15: child 0->6. Grown alone: 25 -> 25 cells, same outline.
- A seed 2, plan 13 (peak 10.2 % at 16500), from founder plan 3:
  - plan 3 -> 13: field error. mode 1: next 5->6. Grown alone: 23 -> 21 cells, outline changed.
- A seed 2, plan 5 (peak 6.1 % at 15000), from founder plan 2:
  - plan 2 -> 5: field error. mode 4: child 7->6. Grown alone: 21 -> 22 cells, outline changed.
- A seed 2, plan 4 (peak 2.7 % at 24500), from founder plan 3:
  - plan 3 -> 4: field error. mode 0: next 5->9. Grown alone: 23 -> 19 cells, outline changed.
- A seed 2, plan 7 (peak 2.4 % at 13000), from founder plan 3:
  - plan 3 -> 7: blocked-mode error. mode 12: blocked mode 12->5 (was the old wait); mode 12 is (act 4 child 0 next 12 kind 0 tough 0), mode 5 is (act 1 child 7 next 6 kind 0 tough 0). Grown alone: 23 -> 23 cells, same outline.
- B seed 1, plan 15 (peak 3.6 % at 34500), from founder plan 3:
  - plan 3 -> 15: field error. mode 15: act 8->1. Grown alone: 23 -> never stops (cell limit reached) cells, outline changed.
- B seed 1, plan 6 (peak 2.5 % at 6000), from founder plan 3:
  - plan 3 -> 6: field error. mode 14: child 0->7. Grown alone: 23 -> 23 cells, same outline.
- B seed 1, plan 9 (peak 2.1 % at 19500), from founder plan 1:
  - plan 1 -> 9: field error. mode 15: child 0->6. Grown alone: 25 -> 25 cells, same outline.
- B seed 2, plan 13 (peak 10.2 % at 16500), from founder plan 3:
  - plan 3 -> 13: field error. mode 1: next 5->6. Grown alone: 23 -> 21 cells, outline changed.
- B seed 2, plan 5 (peak 6.1 % at 15000), from founder plan 2:
  - plan 2 -> 5: field error. mode 4: child 7->6. Grown alone: 21 -> 22 cells, outline changed.
- B seed 2, plan 17 (peak 3.5 % at 31000), from founder plan 1:
  - plan 1 -> 17: field error. mode 5: next 6->12. Grown alone: 25 -> 17 cells, outline changed.
- B seed 2, plan 19 (peak 2.7 % at 36000), from founder plan 3:
  - plan 3 -> 19: field error. mode 10: act 8->5. Grown alone: 23 -> 23 cells, same outline.
- B seed 2, plan 4 (peak 2.5 % at 25000), from founder plan 3:
  - plan 3 -> 4: field error. mode 0: next 5->9. Grown alone: 23 -> 19 cells, outline changed.
- B seed 2, plan 7 (peak 2.4 % at 13000), from founder plan 3:
  - plan 3 -> 7: blocked-mode error. mode 12: blocked mode 12->5 (was the old wait); mode 12 is (act 4 child 0 next 12 kind 0 tough 0), mode 5 is (act 1 child 7 next 6 kind 0 tough 0). Grown alone: 23 -> 23 cells, same outline.

| arm | seed | cells: mean / end | bodies: mean / end | bodies of 6+ cells: mean | largest: mean / max / end | mean body: mean / end | divisions | releases | partings (splits) | releases held | live plans: mean / end | residual, max abs | wall s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 577.0 / 563 | 121.7 / 136 | 41.5 | 14.8 / 20 / 14 | 4.87 / 4.14 | 4014 | 88 | 226 | 12748 | 7.9 / 12 | 0 (360 checks) | 250 |
| A | 2 | 531.8 / 559 | 110.1 / 142 | 36.7 | 16.2 / 22 / 13 | 4.95 / 3.94 | 3613 | 100 | 195 | 28978 | 11.0 / 15 | 0 (360 checks) | 232 |
| B | 1 | 577.0 / 563 | 121.7 / 136 | 41.5 | 14.8 / 20 / 14 | 4.87 / 4.14 | 4014 | 88 | 226 | 12748 | 7.9 / 12 | 0 (360 checks) | 246 |
| B | 2 | 533.2 / 560 | 111.3 / 140 | 37.3 | 16.2 / 22 / 20 | 4.91 / 4.00 | 3489 | 88 | 183 | 23343 | 10.7 / 12 | 0 (360 checks) | 206 |

Thirds of the run (mean cells / mean bodies / mean largest / releases in the third / partings in the third), from the samples:

| arm | seed | steps 6,000-16,000 | 16,500-26,000 | 26,500-36,000 |
| --- | --- | --- | --- | --- |
| A | 1 | 507 / 92 / 16.3 / 22 / 76 | 579 / 131 / 13.4 / 25 / 76 | 648 / 144 / 14.6 / 23 / 67 |
| A | 2 | 426 / 82 / 17.0 / 30 / 63 | 563 / 123 / 16.1 / 40 / 55 | 612 / 127 / 15.3 / 18 / 68 |
| B | 1 | 507 / 92 / 16.3 / 22 / 76 | 579 / 131 / 13.4 / 25 / 76 | 648 / 144 / 14.6 / 23 / 67 |
| B | 2 | 426 / 82 / 17.0 / 30 / 63 | 568 / 121 / 16.4 / 34 / 61 | 610 / 133 / 15.2 / 13 / 55 |
