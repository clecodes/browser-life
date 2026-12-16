// What a Bask body looks like. Every drawn feature is a smooth function of
// one stored quantity, with no threshold, so the drawing cannot make a kind
// that the numbers do not hold.
//   length: the cube root of its oil, to scale.
//   mouth: its gape, the inherited share of its girth, to scale.
//   sail: the share of its surface that catches light, which is what its
//     mouth leaves. A body that is all mouth has almost none.
//   body colour: what it has made itself of in its own life, by where the
//     oil came from (light, scraps, other bodies). A newborn is pale. This
//     is how a body has lived, not what it inherited.
//   tail fin and bands: `mark`, an inherited number that nothing else
//     reads, so relatives can be followed.
//   girth: how hard it has swum over about half a day. Drifters are round.
//   belly: its oil against its adult size. A starving body is hollow.
import { need, type Body, type Food } from "./model";
import { clip } from "../../tidepool/water";
type C = CanvasRenderingContext2D;
const { PI, sin, cbrt, round } = Math;

// The colour of matter by where it came from.
export const ORIGIN: Record<Food, [number, number, number]> = {
  bloom: [226, 240, 132],
  scrap: [232, 164, 92],
  light: [96, 214, 150],
  flesh: [255, 96, 88],
};
const PALE = [236, 240, 232];
export const css = ([r, g, b]: number[], a = 1) =>
  "rgba(" + round(r) + "," + round(g) + "," + round(b) + "," + a + ")";
const ORDER = ["bloom", "scrap", "light", "flesh"] as const;
const blend = (v: number[]) => {
  const sum = v[0] + v[1] + v[2] + v[3];
  if (!sum) return PALE;
  const mix = [0, 0, 0];
  ORDER.forEach((f, i) => {
    for (let k = 0; k < 3; k++) mix[k] += (ORIGIN[f][k] * v[i]) / sum;
  });
  return mix;
};
// What it has eaten lately, as one colour (handed on by halves at birth).
export const diet = (m: Body) => blend(m.ate);
// How it has lived, as one colour. It comes in over the body's first eight
// units, so the newborn of any parent starts pale.
export function lived(m: Body) {
  const sum = m.life[0] + m.life[1] + m.life[2] + m.life[3];
  if (!sum) return PALE;
  const k = Math.min(1, sum / 8),
    mix = blend(m.life);
  return [0, 1, 2].map((c) => PALE[c] * (1 - k) + k * mix[c]);
}
// The family colour: a hue read from the inherited mark. One step of
// the mark turns the hue a little, so close relatives are close in colour.
export function tint(m: Body) {
  const h = ((m.mark * 17) % 360) / 60,
    x = 1 - Math.abs((h % 2) - 1);
  const [r, g, b] = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : h < 4 ? [0, x, 1] : h < 5 ? [x, 0, 1] : [1, 0, x];
  return [r, g, b].map((v) => 96 + 150 * v);
}

// Length goes as the cube root of oil with nothing added, so that sizes on
// the glass are in proportion. At this scale a particle drawn 3 pixels in
// radius is as wide against a body as the rules say it is.
export const lengthOf = (m: Body) => 0.0099 * cbrt(Math.max(1, m.oil));
export const beatOf = (m: Body) => 3 + clip(m.swum, 0, 60) / 6;
export const SPECK = 3;
// Girth in the drawing box, where a body is 200 long: from 48 for a body
// that drifts to 34 for one that has swum at a thrust of 30 or more.
const girth = (m: Body) => 48 - 14 * clip(m.work / 256 / 30, 0, 1);

// `held`: a body being swallowed, as a share of this body's girth (its
// width over this body's width), and how much of it is still to go (1 to 0).
// `sail`: the share of its surface that catches light, 0 to 1, and how
// bright the water is where it swims, 0 to 1. Zero where no body catches light.
export function paint(c: C, m: Body, phase: number, bite: number, sail: { share: number; lit: number }, held?: { size: number; left: number; colour: number[] }) {
  // From 0 at the oil it starves below to 1 at the oil it divides at.
  const floor = need(m.adult);
  const full = clip((m.oil - floor) / Math.max(1, m.adult - floor), 0, 1);
  const half = girth(m);
  // The belly: drawn in as the body empties.
  const belly = half * (0.62 + 0.7 * full);
  const colour = lived(m),
    kin = tint(m);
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
  c.fillStyle = css(kin, 0.62);
  c.beginPath();
  c.moveTo(8, 0);
  c.quadraticCurveTo(-tail * 0.5, -tail * 0.7, -tail, -tail * 0.62);
  c.quadraticCurveTo(-tail * 0.58, 0, -tail, tail * 0.62);
  c.quadraticCurveTo(-tail * 0.5, tail * 0.7, 8, 0);
  c.fill();
  c.restore();

  // The sail: a lit membrane along the back, as tall as the share of the
  // surface that catches light. It brightens with the light it stands in.
  if (sail.share > 0) {
    const tall = half * 2.1 * sail.share,
      sway = sin(phase * 0.5) * 6;
    const fin = new Path2D();
    fin.moveTo(nose - 34, -half * 0.9);
    fin.bezierCurveTo(nose - 50 + sway, -half - tall * 1.25, rear + 34 + sway, -half - tall * 1.25, rear + 8, -half * 0.3);
    fin.closePath();
    const glow = c.createLinearGradient(0, -half - tall, 0, -half * 0.4);
    glow.addColorStop(0, css([150 + 90 * sail.lit, 255, 170], 0.3 + 0.5 * sail.lit));
    glow.addColorStop(1, css([40, 150, 96], 0.5));
    c.fillStyle = glow;
    c.fill(fin);
    c.strokeStyle = css([190, 255, 200], 0.25 + 0.5 * sail.lit);
    c.lineWidth = 2.5;
    c.stroke(fin);
  }

  // Flesh. A narrow mouth gives a pointed head and a wide one a blunt head.
  const flesh = new Path2D();
  flesh.moveTo(nose, -lip);
  flesh.bezierCurveTo(nose - 26, -half * 1.3, -20, -half * 1.32, rear, -6);
  flesh.bezierCurveTo(-20, belly, nose - 26, belly, nose, lip);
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
  c.strokeStyle = css(kin.map((v) => v * 0.5), 0.3);
  c.lineWidth = 7;
  for (let j = 0; j < bands; j++) {
    const x = 40 - (j * 92) / bands;
    c.beginPath();
    c.moveTo(x - half * lean * 4, -half);
    c.lineTo(x + half * lean * 4, half);
    c.stroke();
  }
  // The gut: a glow the colour of what it has eaten lately.
  const gut = diet(m);
  const drop = c.createRadialGradient(8, half * 0.12, 0, 8, half * 0.12, half * 0.75);
  drop.addColorStop(0, css(gut, 0.85));
  drop.addColorStop(1, css(gut, 0));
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
