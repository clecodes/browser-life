## 1. Rules

Start in 2D with four materials. **W** is a closed chain of wall beads, **A** and **B** are grains, and **F** starts as free grains that can join fibers. Use unit grain spacing and unit bond rest length. Store position, material, stable ID and up to two bond neighbors per particle. Give W links an orientation so their inward face is locally identifiable.

For unbonded A/B/F pairs, use radial force \(8(1-r)\) outward at \(r<1\), and \(a\,4(r-1)(1.5-r)/0.5^2\) inward at \(1\le r<1.5\). Set \(a_{AA}=a_{BB}=0.5\), \(a_{AF}=0.2\), and all other entries to zero. Give grains a weak deterministic jitter. W interacts through segments. Push a grain at gap \(g<0.9\) away with force \(8(0.9-g)\), distributing the reaction to the segment endpoints by interpolation. Use the same contact law for nonincident chain segments.

Use stretch energy \(4(\ell-1)^2\) and bend energy \(b(1-\hat t_1\cdot\hat t_2)\), with \(b=1\) for W and \(4\) for F. Take overdamped steps capped at 0.05. Two free F grains within 1.15 can nucleate a dimer if their link clears existing barriers. Grow F and W by splitting an existing bond at its midpoint, spending one local food unit. Attempt splits on bonds at least 0.9 long, so each accepted birth adds one unit of relaxed length and creates compression. Check clearance before spending. F stays open and unbranched.

Enforce 0.55 grain-to-wall clearance and prohibit chain crossings. Compute forces from a snapshot, then accept moves in a reproducible rotating order. A moving bead sweeps its incident segments through triangles. Check those triangles against grains and nonincident segments using a padded spatial hash. Apply equivalent clearance checks to grain moves and topology edits. Dissolved food and waste diffuse freely across W. Vesicle already supplies the insertion and pinch patterns and documents the wall-sweeps-over-grain failure. [Vesicle rules](docs/vesicle-2026-11-18/RULES.md)

## 2. Matter and energy ledger

One particle or one dissolved food or waste unit counts as one unit of matter. Bonds carry zero. A/B grains bud into a clear position near a parent, using one food unit from the birth cell. W/F insertions spend food from the midpoint cell. Commit the debit and birth together. Death credits one waste per particle removed. Fiber death cuts its incident links. Use Vesicle’s sustained-strain rupture to dissolve W into waste. Assert `live particles + sum(food + waste) == initial matter` at every test step.

Use a finite preloaded food stock for mechanics. Attempt growth every 32 steps, starting around 1% per eligible site with food available. Sweep the W-to-grain rate ratio at fixed total food. For ecology, light converts waste to food in lit grid cells. Food drives growth, and overdamped motion dissipates mechanical work.

## 3. Where form comes from

- **Folds.** Dense contents resist area loss while W insertion adds relaxed perimeter. Use a weak inward ambient load, initially 0.02 force per unit length. Track \(4\pi A/L^2\) to see whether added perimeter actually accumulates at comparable area. Give insertion a baseline under compression. Vesicle’s tension-favored insertion would weaken this test.
- **Inner compartments.** A/B cohesion should give composition domains. For chambers that physically block grains, let inward-facing W segments at gaps of 0.75–1.0 form one reversible tether per segment. Use a spring of stiffness 2 and rest gap 0.85, breaking above 1.4. A sustained gap below 1.1 can seal a neck to grain centers.
- **Appendages.** An F chain growing against the inner wall can push out a finger if it has enough room to transmit compression before buckling. I would score that as exploratory. Exterior hairs need a local anchoring and feeding mechanism.
- **Scales.** Grain spacing sets the lower scale. Bending stiffness and confinement should set a larger fold spacing, while F can develop a separate coil radius.

The most likely failure is **coarsening into one globule per phase inside a smooth or single-necked bag**. Check early whether reduced area falls while the number of deep bays stays at zero or one. If so, test neck stabilization before funding a broader material sweep.

## 4. Heredity and division without declaring organisms

Put two mutable bytes on each W bead, encoding its insertion rate and bend stiffness over bounded ranges. An insertion copies both bytes from one randomly chosen endpoint and independently mutates each by one bin with probability 1/256. A/B/F properties start fixed. Use step- and ID-keyed draws and fixed force accumulation order.

Enable fission only after chamber measurements. A same-loop, inward-facing neck that holds grain-blocking clearance for 64 steps can try Vesicle’s local two-link reconnection. Require two positive-area loops with at least 24 beads and area 40 each. Reject crossing replacement links or a swept cut region occupied by grains or fibers. Beads and cargo stay where they are. Under patchy food renewal, selection can favor wall variants whose descendants repeatedly feed, divide and survive. Measure parent–daughter trait resemblance and viable granddaughter output against a neutral-byte control. [Vesicle pinch implementation](apps/lab/src/vesicle/model.ts:439)

## 5. Measures and bars

Treat these as provisional gates. Require persistence for 500 steps in four of five seeds. Match final biomass across controls where practical.

| Measure | Starting bar and control |
|---|---|
| Deep inward bays | At least two distinct wall arcs reaching three grain spacings inside their convex-hull chords. Balanced perimeter and area growth should fail. |
| Grain-blocking chambers | Rasterize the interior eroded by grain clearance. At least two connected regions each hold ≥10% of grain centers. A tether-disabled run should fail if tethering drives compartment formation. |
| Scale separation | Median deep-bay mouth spans ≥5 median grain nearest-neighbor distances. A smooth vesicle or bead-scale corrugation should fail. |
| Interior differentiation | Among A/B pairs within 1.5, same-type contacts exceed the shuffled-label expectation by ≥0.20. Equalizing A/B affinities should fail. |

## 6. Build order

1. **Confinement.** Push one grain against a wall that is moving toward it. Exercise split, rupture and pinch in tiny fixtures. Check zero ledger residual, legal topology and identical replay hashes.
2. **Differential growth.** At roughly 1,000 particles, compare wall-led, balanced and grain-led growth with A/B. Check bays and segregation before adding F. Toggle neck tethers to test chamber retention.
3. **Fibers and cost.** Compare growing F against equal-mass unbonded F. Check for coils or protrusions that survive when growth stops. Time a short dense run at 5,000 particles before committing to longer sweeps.
4. **Evolution.** Start with a few rings and two fixed wall variants. Require repeated viable daughter division and a repeatable difference in descendant output before enabling mutation.

## 7. One cut and one addition

**Cut** the full inherited material parameter set. Two wall traits are enough to test whether form is transmissible.

**Add** reversible inner-face tethers. They let a fold become a persistent chamber before the same close contact is allowed to trigger division.