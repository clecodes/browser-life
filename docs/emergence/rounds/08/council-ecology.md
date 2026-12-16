# council-ecology · Claude Opus 5.5

## Round 8: sails drag

**Mechanism.** Leave the light rule alone, but make the surface that catches light cost something to move. Today a body's swimming cost is thrust³ × its whole surface, whatever its mouth (`model.ts:855-856`). In `sail`, the lit surface (`frond`) drags three times as hard as the mouth surface:

`dragArea = area16[mass] × (mouth + 3·(16−mouth)) / D`

`D` is set so that a body with the founder's mouth of 11 pays what it pays now. Nothing else changes. What is burnt still becomes spent matter, so matter stays exactly counted. The inherited numbers and their ranges stay as they are, and no rule names a diet.

**Why one generalist can't win.** At present the trade-off is linear: each sixteenth of mouth costs one sixteenth of light. A middle mouth (9–10) gets half of each, and the census shows that is where the wide eaters went. Drag makes the middle a bad place to be. A body that lives on light hardly swims, so drag costs it little and big sails are cheap. A hunter has to chase, so every sixteenth of sail costs it on every chase. A body with mouth 9 carries seven sixteenths of sail through every chase and still catches only seven sixteenths of the light. It loses to both ends. This is the standard sit-still-and-photosynthesise versus forage-actively trade-off. It also slows the escape route the census points to: prey that grow larger do so with big sails, and those are now costly to move.

**What a viewer would see, without overlays.** Wide-sailed bodies hanging still under the surface and drifting with the current. Slim bodies with almost no sail, all mouth, darting among them and lower down. Two shapes that move differently. Today's picture is one band of similar shapes.

**Removed and kept.** It removes the supplied rule that thrust costs the same for any body shape: cost now follows the shape the body inherited. It keeps the light rule and its yield, the 1-to-12 mouth range, the fit rule, the four senses, and newborns appearing beside the parent.

**Experiment.** Eight fresh seeds, two arms:
- `sail`
- `smooth`, the control: Bask with today's drag, so the new rule cannot act

Copy every tank on day 150 with mutation off. The main count is ten wide eaters on every one of days 701–800. The shape count is grown bodies with mouth ≥11 plus those with mouth ≤4, against those with 6–9.

**What would make me drop it:**
- `sail` keeps eaters in no more than 2 tanks above `smooth`; or
- the middle mouths (6–9) are not outnumbered by the two ends in at least 5 of 8 `sail` tanks on day 800; or
- `sail` keeps eaters only in its mutation-off copies. That would be the round 7 pattern again: lost by evolving, with the trade-off doing nothing.

A side warning: if light-catchers in `sail` collapse into a motionless surface band and the eaters starve, the drag punishes everyone and is not a trade-off.

**Rounds 9 and 10.**
- **If it holds:** the eaters will sit at mouth 12, the top of the range the author wrote, so round 9 removes that limit: a mouth can be up to 16 sixteenths, which means no sail. Round 10 combines this with the inherited split in one tank with drawn sails and visible bites, for watching.
- **If it fails:** round 9 is the targeted test. Stop mutation in adult size alone, then in mouth alone, from the day-150 copies, to find which change costs the eaters. Adult size rose even in tanks where the eaters were already gone, which suggests competition for light is pushing sizes up. If neither single stop keeps eaters, round 10 builds on round 4's world (Veer), where hunters lasted, and adds light there.
