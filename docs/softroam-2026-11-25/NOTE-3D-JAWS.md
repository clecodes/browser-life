# Soft Roam 3D: jaws are heavy (22 Dec 2026)

Label: **Explored, answer no.** Seen seeds 1 to 4, one run each. Only agents have watched it. Line 2 of `docs/stage2-2026-12-22.md`.

**The sentence it had to earn:** "hunters you can pick out from grazers with all the paint turned off, by their build and how they swim."

**Result: the drag does not earn it.** A mouth that drags works as physics, and hunters end up looking as they did without it: scraps of two or three cells. One tell exists, but it was there before the drag: a lone cell is usually a grazer (68 to 93% of grazers are lone, 6 to 21% of hunters). Calling every body of two to eight cells a hunter is right 79 to 86% of the time with the drag off, 76 to 83% at 16 and 80 to 92% at 128 (the two kinds weighted equally; 50% is guessing). Between bodies of two cells or more, blind readers did not beat guessing.

**The rule.** `mouthDrag` (`CONTRACT-3D.md` section 4.10): a mouth loses speed for each side it shows to the water. It charges no matter; `hunterThrust` and `hunterLeak` stay on in every arm and ignore the build. In planted bodies cruising at one drive, a lone mouth goes from 5.8 tiles per 100 steps to 4.6 (drag 16) or 1.9 (128); one mouth on four cells goes to 5.6 or 4.2. Most sprints still reach the speed cap.

## Numbers

`?size=hunt`, 24,000 steps, means from step 12,000. H hunters, G grazers; speed in tiles per 100 steps, of bodies that kept their cells for 20 steps.

| Drag | Seed | H cells, least / mean | Cells per body, H / G | Mouths per H | Speed, H / G |
|---|---|---|---|---|---|
| off | 1 | 121 / 336 | 2.4 / 14.3 | 1.51 | 6.9 / 10.7 |
| off | 2 | 158 / 409 | 2.6 / 9.7 | 1.31 | 6.8 / 7.9 |
| off | 3 | 283 / 611 | 2.4 / 1.3 | 1.67 | 6.9 / 8.1 |
| off | 4 | 300 / 509 | 2.2 / 1.1 | 1.22 | 8.2 / 13.1 |
| 16 | 1 | 197 / 448 | 2.4 / 10.8 | 1.43 | 6.4 / 9.5 |
| 16 | 2 | 107 / 247 | 2.3 / 19.0 | 1.73 | 7.5 / 9.6 |
| 16 | 3 | 472 / 728 | 2.7 / 1.4 | 1.27 | 6.8 / 8.2 |
| 16 | 4 | 405 / 635 | 2.7 / 5.9 | 1.21 | 6.8 / 8.5 |
| 128 | 1 | 382 / 625 | 2.3 / 4.5 | 1.29 | 6.6 / 9.6 |
| 128 | 2 | 55 / 332 | 2.6 / 17.1 | 1.19 | 5.9 / 7.8 |
| 128 | 3 | 587 / 749 | 2.2 / 1.4 | 1.28 | 6.3 / 11.2 |
| 128 | 4 | 0 / 363 | 2.2 / 1.4 | 1.19 | 5.6 / 12.4 |

- **Mouth count can change by copy error:** with the drag off, 63% of late hunters on seed 1 had two mouth-making steps in their plan (founders have one).
- **The strong drag trims mouths, a little:** plans with extra mouth steps are nearly gone on all four seeds, and mouths trail the body by 0.03 to 0.10 tiles. Nearly all hunters come from one founder family, so part of this may be chance.
- **Hunters lasted** on 4, 4 and 3 of 4 seeds (off, 16, 128). On seed 4 at 128 the grazers crashed too, so one run cannot say the drag priced hunters out.

## Blind check

Grey crops at step 24,000, half hunters, **lone cells left out**; three fresh `codex exec` readers per picture, who are not independent of each other.

| Picture | Drag off | Drag 128 |
|---|---|---|
| Still, 40 bodies, seeds 1 to 3 (guessing gives 20) | 26, 26, 18 | 16, 16, 16 |
| Four moments, same bodies (20) | 18, 24, 24 | 18, 20, 16 |
| Four moments, 32 bodies that stayed whole, seeds 1 and 2 (16) | 16, 16, 16 | 12, 12, 12 |

Seed 4 was dropped before any reader saw a picture: no hunters were left at 128. The third row was added after scoring, because most grazers in the second had broken up before the fourth moment.

## What was not seen

No body built around its jaws, no large hunter, no slow heavy-jawed kind beside a quick light one. Not tested: unseen seeds, longer runs, drags 64 and 192, a drag that bites in a sprint, and whether the dense crowds hunters form over food (both films) can be read in grey.

**A guess at why:** a two-cell hunter already eats what it touches, so nothing pays for the body that would carry a heavier jaw.

## See it

`pnpm dev`, then `/softroam3d/?size=hunt&seed=1&jaws=128&paint=off` (development build only; `jaws=0` is the arm without drag). To repeat: `experiments/softroam/jaws.ts`, `jaws-report.ts`, `jaws-view.ts`.
