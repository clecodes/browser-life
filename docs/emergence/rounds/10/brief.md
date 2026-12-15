# Round 10 council brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, fixed diets and depths, no birth or death) into one whose residents were not designed. Each round removes or replaces something an author wrote, and tests the result against controls on unseen seeds. Nine rounds are done. **Round 10 is the last. It must end as one integrated tank worth watching through the glass, with one panel behind it: about 8 fresh seeds, few arms, about two hours, one code review.** After it the programme is written up.

Read only what is attached and the source file named at the end. Do not open `docs/emergence/ROADMAP.md`, `docs/emergence/JOURNAL.md`, `docs/emergence/SCAFFOLD.md` or other files under `docs/emergence/rounds/`: they hold earlier opinions, and your answer is wanted without them. Nothing enforces this but your word. The attached results page and observation note were written by the author of the worlds; treat their numbers as evidence and their readings as one opinion. You have not been told what anyone else proposes, or what the author leans to.

## What is fixed

**The base.** A rule written before round 9's panel chose it: Veer's world as it was. A 13 by 7 by 6 grid of water with sun, tide, heat, currents and seasons driven from outside. Matter is closed and counted exactly in integers: about 4,300 units, 150 to 350 bodies, 960 ticks to a day. Thirty rooted plants at fixed sites turn sediment into one-unit particles 16 wide. No body catches light. Every body is lifted by the same amount.

**A body.** A quantity of oil at a point. Its width is 16 times the cube root of its oil. Its mouth is an inherited share of that width, 1 to 12 sixteenths. A mouth swallows whole anything no wider than itself and no narrower than half of itself. It divides in two at an inherited adult size (8 to 120 units, in steps of 2) and starves below a quarter of it. It steers by inherited weights on four senses and a wandering heading. Each inherited number mutates by one step with a chance of 1 in 16 at a birth. Nothing ages.

**What round 9 found (attached RESULTS-r09.md).** On eight fresh seeds Veer's world kept ten hunters beside ten sippers through days 451 to 550, alive and in a copy with mutation off, in 6 tanks of 8. With light added, 0 of 8. A lift that falls with size earned no name and is left out.

**What the first look of round 10 found (attached observe-r10.md).** Two development seeds, not a panel. The founders every tank has started from since round 3 have a mouth of 11 and can swallow their own starving kin from the first tick; such tanks have ten hunters by day 2 or 3. Founders with a mouth of 9 cannot swallow each other at any size. With mutation off from the first tick they live as about 300 sippers for 600 days and nobody is ever swallowed. With mutation on they make hunters: ten by day 116 and day 44, and from about day 200 the tank reads like Veer's. In every living tank the median mouth ends at 12, the top of the range, in hunters and sippers alike; the two differ in adult size (about 40 against 20).

**The drawing.** A body is drawn to scale: length from the cube root of its oil, the mouth as tall as its true gape, body colour from where the oil it has kept in its own life came from (red from bodies, amber from scraps, pale yellow from particles), tail colour from an inherited mark that does nothing else, a swallowed body shown going down. An overlay puts a ring on each grown body by way of living. Attached frames: `veer-905-day500` plain and with rings, a panel tank of round 9.

## What is asked

1. **The one panel.** The question on the table is "made or given": are Veer's hunters something the tank makes, or something its founders were handed? Design the panel you would run: arms, the control, what is counted, and the result that would make the page say "given, not made". If you think made-or-given is the wrong last question, say what the right one is and design that instead. The look above already shows hunters arising within 120 days by a few steps of one number: say what a panel can add to that, and what would make "made" mean more than "one dial moved back to where the author's founders start".
2. **The tank.** Say what the integrated page should show by default, what a viewer should be able to do with it (it is deterministic: any tank can be replayed, copied, and run with mutation off), and what it must not claim. The page can change no rule.
3. **Your seat's own proposal**, as your seat's instructions ask. If it adds a rule, say so and say why it belongs in the last round and not in the next programme. If you would rather hold a proposal for the next programme, give it anyway and mark it so.

Things on hand and not in the base: light as a food (left out by round 9), the falling lift (left out), an inherited split at division (round 7, never run in Veer's world), a higher top to the mouth's range (asked for by five seats in round 8, never moved), holding on and biting (round 5, cost the tank its hunters).

The model's source, for seats told to inspect it: `apps/lab/src/emergence/r09/model.ts` (round 10 re-exports it unchanged) and the drawing in `apps/lab/src/emergence/r09/look.ts`.
