# Loom · when the result rewires the next step

**A connection can become a building material.** On a grid that starts without a single wire, two short wires contributed to longer ones. Some of those longer wires subsequently helped build yet more wires. The strongest effect was a change in direction. Letting an operation buy a contact a quarter turn away from the partner it just used led to greater reach on six fresh seeds. The long runs also show a ceiling.

[Results, controls and reproduction scripts](RESULTS.md) · [Design and decisions](PLAN.md) · [Prior Cascade geometry experiment](../recursive-2026-12-12/cascade/ANGLES.md) · [Kernel](../../apps/lab/src/loom/kernel.ts)

Run `pnpm install --frozen-lockfile` and `pnpm dev` in this checkout. Open [Loom](http://localhost:5173/loom/), [its ancestry viewer](http://localhost:5173/loom/?trace) or [the paired trial](http://localhost:5173/loom/?trial=73). These are dev pages. A trial actually computes 32,768 steps per world, then pauses. Use Stop to inspect it earlier. [Sideways growth alone](http://localhost:5173/loom/?sideways) starts at tick 1,024.

![Live and sideways wiring on seed 73](trial.jpg)

## Try three things

1. Choose **Find bridge**. The probe finds a wire built through two shorter wires and used to make a subsequent product. The gold line is the new contact. The two original inputs met at the white ring. Drag the generations slider to reveal older connections, including ones that have disappeared. In sideways mode the new contact can point away from one of the original inputs.
2. Save a moment. Choose **Same rules**, compare and cut wires in B. It takes time for their absence to affect the printed routes. Restore to repeat from the same state. A cut disconnects the readers in a disc. It leaves charge, tile marks and wires owned outside that disc intact. The inspector follows A.
3. Compare with **No renewal** or **Grow sideways**. Watch reach and reuses. They can move in opposite directions to coverage or total activity. The last three readings use a trailing window of up to 1,024 ticks, including any shared past. The chart shows the longest surviving wire ever used productively and the mean span of all live wires in A over up to 65,536 ticks.

## One rule at several scales

A tile bearing amber → jade can combine with jade → ice to make amber → ice at a third site. A product is a changed output distinct from both donor marks with no mutation. Reuse means at least one donor's current mark was itself made as a product. A later write resets that mark's provenance, even if the colour code stays the same. Identical functions can recur.

The receiver pays with its existing Cascade charge. It simultaneously resets its own timer, makes a mark, lets contributing wires recover some lease time, and can offer one connection between the two donors. A keyed bit chooses which donor will read the other. The chosen reader has two sockets. One proposal per reader wins by keyed priority before installation. Duplicates, contacts within one step, and attempts to build at full readers fail. The old graph is read throughout the sweep. A connection can earn time on its last tick. Installation precedes expiry, so a dying connection still occupies its socket during that sweep. New wires first participate next tick.

Each occupied socket has a 248/256 chance to replace its corresponding local input with the other endpoint's previous mark and light state. Blank contacts leave the local input in place. The site still has to satisfy Cascade's compatibility, light and charge gates. Short-range fallback uses the balanced geometry. Material is the 9,216 fixed tiles, including blanks. External energy supports the writes. Wires are finite settings of the tiles, with no new material. A distance cost acts through the integer lease in the [plan](PLAN.md). The model assumes one tick for every read regardless of distance.

Distance counts the minimum number of eight-neighbour lattice steps on the wrapped grid, at most 48. A first-generation wire spans two steps. Two wired inputs can build a direct link between their sources. A working bridge must have used two actual parent wires, be longer than both, and have helped make another product. The observer stores parent serial numbers before socket reuse. It keeps the latest 131,072 births and shows at most 1,024 distinct ancestors per trace. A recorded depth follows the longest parent chain. It can stay large while most contributors have disappeared. It is not a count of organisms or of simultaneous levels of organisation.

Mutations and edits apply immediately. Restart uses the selected settings, with no intervention history. Save and Restore preserve the exact state in this tab. A sideways toggle only affects newly built wires. In the paired view the alternative geometry is always opposite to A's. A frozen graph cannot produce new wires. The turned arm borrows A's schedule and has no independent lease history.
