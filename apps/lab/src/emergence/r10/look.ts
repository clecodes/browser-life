// The drawing is round 9's (length from the cube root of oil, the mouth as
// tall as the true gape, body colour from where the oil a body kept in its
// own life came from), with one change made on 2026-12-16: how a swallowed
// body is drawn. No body catches light in this world, so no sail is drawn.
export * from "../r09/look.ts";
import { lengthOf, paint } from "../r09/look.ts";
import type { Body } from "./model";

// Round 9 drew a swallowed body as a small shape in the eater's mouth, in
// the colour of the swallowed body's gut. On the glass that read as a new
// object appearing, not as the body that had been swimming there a moment
// before. Here the swallowed body is drawn as itself: the same painter, its
// own colours and bands, its own length against the eater's.
//
// In the rules a body is swallowed whole on one tick and is gone from the
// water at once; the eater then rests for a time in proportion to the meal.
// The drawing spreads that over the start of the rest: for the first ticks
// the body is shown moving from where it truly was when it was taken to the
// eater's lips, and then it goes in head first until the tail is gone, in
// two seconds of tank time or by the end of the rest if that comes sooner.
// The eater's mouth stays open for as long as it rests. Nothing here is
// read by the rules.
//
// Painted in the eater's box (200 long, facing right, mouth at 96).
// `prey` is the swallowed body as it was on the tick it was taken, `from` is
// where it was then as a place in the eater's box and which way it faced
// there (1 the eater's way, -1 against it) and which side of the eater it
// was on (`side`, 1 or -1, kept from the first frame), `since` and `total` are ticks
// since it was taken and ticks the eater rests for it.
const NOSE = 96;
const REACH = 5; // ticks drawn bringing the body to the lips, at most
const DOWN = 24; // ticks drawn going in, at most
export function swallowing(c: CanvasRenderingContext2D, eater: Body, prey: Body, from: { x: number; y: number; side: number; facing: number } | undefined, since: number, total: number, phase: number) {
  if (since >= total) return;
  const reach = Math.min(REACH, total * 0.3);
  const down = Math.min(DOWN, total - reach);
  if (since >= reach + down) return;
  const s = lengthOf(prey) / lengthOf(eater);
  // Lips: the swallowed body's nose touches the eater's mouth.
  const lips = NOSE + 96 * s;
  // Gone: its tail fin, at its longest and mid-beat, is past the mouth.
  const gone = NOSE - 6 - 160 * s;
  let x = lips,
    y = 0,
    turn = -1;
  c.save();
  if (since < reach && from) {
    const u = since / reach,
      e = u * u * (3 - 2 * u);
    x = from.x + (lips - from.x) * e;
    y = from.y * (1 - e);
    // A body taken from beside or behind the mouth is brought round the
    // eater's head, not across it.
    if (from.x < NOSE) y += from.side * 70 * Math.sin(Math.PI * e);
    // It turns to go in head first, as a body on the glass turns.
    turn = from.facing + (-1 - from.facing) * e;
  } else {
    const u = (since - reach) / Math.max(1e-6, down);
    x = lips + (gone - lips) * u;
    // Only what is still outside the mouth is drawn.
    c.beginPath();
    c.rect(NOSE - 6, -4000, 8000, 8000);
    c.clip();
  }
  c.translate(x, y);
  c.scale(s * (turn < 0 ? -1 : 1) * (0.3 + 0.7 * Math.abs(turn)), s);
  paint(c, prey, phase, 0, { share: 0, lit: 0 });
  c.restore();
}
