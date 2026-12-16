# council-ecology · Claude Opus 5.5

## Seat: Ecology and animal behaviour. The mechanism is sails that drag.

**Mechanism.** Add one inherited number, `spread`, from 0 to 16 in steps of 1, with founders at 8. It is the share of a body's non-mouth surface held out as a sail.
- **Light:** lit surface = `frond(oil, mouth) × spread >> 4`. That replaces today's fixed rule, where all non-mouth surface catches light. The same term feeds `field.shade`, so a spread body darkens the water below it.
- **Drag:** the oil burned on thrust is multiplied by `(16 + k·spread) >> 4`, with k = 2. The burn goes to spent matter as now, so matter accounting is untouched and it stays integer.
- Everything else is unchanged: the fit rule, the mouth's range, one particle size, thirty plants, the yield.

**Why one generalist should not win.** Light pays only in the top cells, and the sail's own shade makes crowding there self-limiting. Particles sink toward the plants, and bodies have to be caught. Drag makes the cost of moving rise with sail, so a half-spread body gets half the light and still pays most of the swimming cost. That intermediate loses to a full sail drifting at the surface and to a furled body working the plants or chasing. Today's `both` arm has no such penalty, so a mixed diet wins there (most bodies on a mix, wide eaters dwindling from about 25 to 6). This removes that free mix.

**Removed:** the authored rule that all non-mouth surface catches light. **Kept:** the yield, the cost of living, the four senses, the founders' mouth of 11. That mouth stays given: founders with mouth 6 die wherever there are plants.

## Round 9

- **World:** the `both` arm (plants and light), 8 fresh seeds, 550 days.
- **Arms:**
  - `sail`: k = 2.
  - `free-sail`: spread is inherited and mutates, but k = 0, so the drag cannot act. This is the control.
  - `sail-stop`: `sail` copied on day 300 with all mutation stopped.
- **Count:** two ways of living means at least 10 grown bodies with spread ≥ 11 and at least 10 with spread ≤ 4, on every day from 451 to 550.
- **Forecast:** this holds in `sail` on at least 5 of 8 seeds and in its `sail-stop` copy on at least 4 of those. In `free-sail`, spread should rise toward 16 in at least 6 of 8.
- **Drop it if** `sail` beats `free-sail` by 2 seeds or fewer. Round 8 showed a gap of 2 with nothing behind it. Also drop it if the low-spread mode dies when mutation stops.

## Round 10

- **If it holds:** `both` with sails.
- **If it fails:** I would stake on Veer's world (`inert`). It is the only world whose two forms lasted 12 tanks of 12 with mutation on, and its hunters lasted in 11 of 12 with mutation off. I would not use Bask: its eaters are lost by evolving (0 of 16 living tanks) and look given by the founders.

## Through the glass

- **Sails:** draw spread as a translucent fan with area proportional to `spread`. Fanned bodies would hang in a sunlit layer and cast shadow onto the water beneath. Furled bodies would be dark, quick darts around the plant beds, turning when they meet prey.
- **Mouth:** draw it as a notch in the outline sized by gape, so a hunter in Veer's world reads as big-jawed and large.
- **Skin:** tint by the last 100 days' diet, green for light, amber for particles, red for bodies. Round 8 found that nobody could tell who eats what from the frames; this answers that.
- **Motion:** a short wake from thrust, so drifters and swimmers differ in how they move, not only in colour.

None of these changes a rule. They only make visible numbers that are already inherited.
