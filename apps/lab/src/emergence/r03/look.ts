// What a Gape body looks like. Size and mouth are drawn to scale: a body is
// as long as the cube root of its oil, and the front of its head is as tall
// as its gape, the inherited share of its girth that decides what it can
// swallow. Colour is what it has eaten. The bands read an inherited number
// (`mark`) that does nothing else.
import { type Body, type Food } from "./model";
import { clip } from "../../tidepool/water";
type C = CanvasRenderingContext2D;
const { PI, sin, cbrt, round } = Math;

// The colour of matter by where it came from.
export const ORIGIN: Record<Food, [number, number, number]> = {
  bloom: [226, 240, 132],
  scrap: [222, 158, 96],
  leaf: [72, 196, 140],
  flesh: [255, 104, 96],
};
const PALE = [236, 240, 232];
export const GRIT = [240, 236, 214];
export const css = ([r, g, b]: number[], a = 1) =>
  "rgba(" + round(r) + "," + round(g) + "," + round(b) + "," + a + ")";

export function tint(m: Body) {
  const sum = m.ate[0] + m.ate[1] + m.ate[2] + m.ate[3];
  if (!sum) return PALE;
  const mix = [0, 0, 0];
  (["bloom", "scrap", "leaf", "flesh"] as const).forEach((f, i) => {
    for (let k = 0; k < 3; k++) mix[k] += (ORIGIN[f][k] * m.ate[i]) / sum;
  });
  // A body that has eaten little is still mostly the colour it was born.
  const w = clip(sum / 24, 0.25, 1);
  return mix.map((v, k) => v * w + PALE[k] * (1 - w));
}

// Length goes as the cube root of oil with nothing added, so that sizes on
// the glass are in proportion. At this scale a particle drawn 3 pixels in
// radius is as wide against a body as the rules say it is.
export const lengthOf = (m: Body) => 0.0099 * cbrt(Math.max(1, m.oil));
export const beatOf = (m: Body) => 3 + clip(m.swum, 0, 60) / 6;
export const SPECK = 3;
// Girth in the drawing box, where a body is 200 long.
const HALF = 43;

// `held`: a body being swallowed, as a share of this body's girth (its
// width over this body's width), and how much of it is still to go (1 to 0).
export function paint(c: C, m: Body, phase: number, bite: number, held?: { size: number; left: number; colour: number[] }) {
  const full = clip(m.oil / m.adult, 0.2, 1); // how close to dividing
  const half = HALF;
  const colour = tint(m);
  const wag = sin(phase) * (0.1 + clip(m.swum, 0, 60) / 150);
  const tail = 30 + clip(m.swum, 0, 60) * 0.75; // tail from recent thrust
  // The mouth is the front of the head: as tall as the gape.
  const lip = (half * m.mouth) / 16;
  const nose = 96,
    rear = -62;

  // Tail fin.
  c.save();
  c.translate(rear, 0);
  c.rotate(wag * 1.6);
  c.fillStyle = css(colour, 0.5);
  c.beginPath();
  c.moveTo(8, 0);
  c.quadraticCurveTo(-tail * 0.5, -tail * 0.7, -tail, -tail * 0.62);
  c.quadraticCurveTo(-tail * 0.58, 0, -tail, tail * 0.62);
  c.quadraticCurveTo(-tail * 0.5, tail * 0.7, 8, 0);
  c.fill();
  c.restore();

  // Flesh. A narrow mouth gives a pointed head and a wide one a blunt head.
  const flesh = new Path2D();
  flesh.moveTo(nose, -lip);
  flesh.bezierCurveTo(nose - 26, -half * 1.3, -20, -half * 1.32, rear, -6);
  flesh.bezierCurveTo(-20, half * 1.32, nose - 26, half * 1.3, nose, lip);
  flesh.closePath();
  const shade = c.createLinearGradient(0, -half, 0, half);
  shade.addColorStop(0, css(colour.map((v) => v * 0.78), 0.72));
  shade.addColorStop(0.5, css(colour, 0.72));
  shade.addColorStop(1, css(colour.map((v) => v * 0.6 + 100), 0.66));
  c.fillStyle = shade;
  c.fill(flesh);

  c.save();
  c.clip(flesh);
  // The inherited mark: bands that relatives share.
  const bands = 2 + ((m.mark >> 3) & 3),
    lean = ((m.mark & 7) - 3.5) * 0.06;
  c.strokeStyle = css(colour.map((v) => v * 0.42), 0.34);
  c.lineWidth = 7;
  for (let j = 0; j < bands; j++) {
    const x = 40 - (j * 92) / bands;
    c.beginPath();
    c.moveTo(x - half * lean * 4, -half);
    c.lineTo(x + half * lean * 4, half);
    c.stroke();
  }
  // An oil drop near the middle, brighter the fuller the body is.
  const drop = c.createRadialGradient(4, -half * 0.25, 0, 4, -half * 0.2, half);
  drop.addColorStop(0, "rgba(255,255,236," + 0.5 * full + ")");
  drop.addColorStop(1, "rgba(255,255,236,0)");
  c.fillStyle = drop;
  c.fillRect(-70, -half, 180, half * 2);
  c.restore();

  // The gullet: dark, as tall as the gape, wider while it swallows.
  const open = held ? 1 : bite;
  c.fillStyle = "rgba(20,10,24,0.82)";
  c.beginPath();
  c.ellipse(nose - 3, 0, 5 + 13 * open, lip, 0, 0, PI * 2);
  c.fill();
  c.strokeStyle = css(colour.map((v) => v * 0.45), 0.9);
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(nose - 3, 0, 5 + 13 * open, lip, 0, -PI / 2, PI / 2, true);
  c.stroke();
  // What it is swallowing, to scale, going down as it is handled.
  if (held) {
    // Drawn as a body, tail outward, so a swallowed body does not read as
    // a large particle.
    const r = half * held.size * (0.35 + 0.65 * held.left);
    const at = nose + r * (2 * held.left - 1) * 0.9;
    c.fillStyle = css(held.colour, 0.92);
    c.beginPath();
    c.ellipse(at, 0, r * 1.5, r, 0, 0, PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(at + r * 1.2, 0);
    c.lineTo(at + r * 2.5, -r * 0.85);
    c.lineTo(at + r * 2.5, r * 0.85);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(6,34,46,0.85)";
    c.beginPath();
    c.arc(at - r * 0.8, -r * 0.3, Math.max(1.5, r * 0.16), 0, PI * 2);
    c.fill();
  }

  // Eye.
  const ex = Math.min(62, nose - 26 - lip * 0.2),
    ey = -half * 0.62;
  c.fillStyle = "rgba(255,255,255,0.95)";
  c.beginPath();
  c.arc(ex, ey, 8.5, 0, PI * 2);
  c.fill();
  c.fillStyle = "#06222e";
  c.beginPath();
  c.arc(ex + 2, ey, 4.6, 0, PI * 2);
  c.fill();
}
