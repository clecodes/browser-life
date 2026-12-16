// What a Lime body looks like. Every feature is read from what the body is
// made of, what it has done and what it is short of. Only the bands read an
// inherited number, and that number (`mark`) does nothing else.
import { quota, type Body, type Food } from "./model";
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

export const lengthOf = (m: Body) => 0.0125 * cbrt(m.oil + m.bone) + 0.004;
export const beatOf = (m: Body) => 3 + clip(m.swum, 0, 60) / 6;

export function paint(c: C, m: Body, phase: number, bite: number) {
  const mass = m.oil + m.bone;
  const armour = m.bone / mass; // 0 soft to about 0.5
  const full = clip(m.oil / m.adult, 0.2, 1); // how close to dividing
  const half = 26 + 34 * full; // girth from flesh
  const colour = tint(m);
  const wag = sin(phase) * (0.1 + clip(m.swum, 0, 60) / 150);
  const tail = 30 + clip(m.swum, 0, 60) * 0.75; // tail from recent thrust
  const jaw = clip(m.pitch / 256, -1, 1) * 0.5; // mouth tilts toward its food
  const nose = 100,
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

  // Flesh. Oil is translucent, so a soft body shows the light through it.
  const body = new Path2D();
  body.moveTo(nose, half * 0.1 * -jaw);
  body.bezierCurveTo(70, -half * 1.05, -20, -half * 1.1, rear, -6);
  body.bezierCurveTo(-20, half * 1.1, 70, half * 1.05, nose, half * 0.1 * -jaw);
  const shade = c.createLinearGradient(0, -half, 0, half);
  const glass = 0.6 + 0.4 * clip(armour * 3, 0, 1);
  shade.addColorStop(0, css(colour.map((v) => v * 0.78), glass));
  shade.addColorStop(0.5, css(colour, glass));
  shade.addColorStop(1, css(colour.map((v) => v * 0.6 + 100), glass * 0.9));
  c.fillStyle = shade;
  c.fill(body);

  c.save();
  c.clip(body);
  // The inherited mark: bands that relatives share.
  const bands = 2 + ((m.mark >> 3) & 3),
    lean = ((m.mark & 7) - 3.5) * 0.06;
  c.strokeStyle = css(colour.map((v) => v * 0.42), 0.34);
  c.lineWidth = 7;
  for (let j = 0; j < bands; j++) {
    const x = 52 - (j * 92) / bands;
    c.beginPath();
    c.moveTo(x - half * lean * 4, -half);
    c.lineTo(x + half * lean * 4, half);
    c.stroke();
  }
  // An oil drop near the middle, larger the fuller the body is.
  const drop = c.createRadialGradient(8, -half * 0.25, 0, 8, -half * 0.2, half);
  drop.addColorStop(0, "rgba(255,255,236," + 0.5 * full * (1 - armour) + ")");
  drop.addColorStop(1, "rgba(255,255,236,0)");
  c.fillStyle = drop;
  c.fillRect(-70, -half, 180, half * 2);
  // Bone: one pale plate for each unit held, from the head back. A body
  // short of its recipe shows the empty sockets it has still to fill.
  const plates = Math.min(9, m.bone),
    sockets = Math.min(9, quota(m));
  const cover = clip(armour * 2.4, 0.15, 1);
  for (let j = plates; j < sockets; j++) {
    const x = 74 - (j * 128) / 9;
    c.setLineDash([3, 4]);
    c.strokeStyle = "rgba(250,246,230,0.6)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(x, -half * 0.55, 11, half * 0.62, 0, 0, PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  if (plates) {
    for (let j = 0; j < plates; j++) {
      const x = 74 - (j * 128) / 9;
      const g = c.createLinearGradient(0, -half, 0, half * (cover * 1.6 - 0.6));
      g.addColorStop(0, "rgba(246,240,220,0.95)");
      g.addColorStop(1, "rgba(206,196,170,0.0)");
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, -half * 0.55, 13, half * (0.5 + cover), 0, 0, PI * 2);
      c.fill();
      c.strokeStyle = "rgba(70,62,48," + (0.25 + 0.4 * cover) + ")";
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(x, -half * 0.55, 13, half * (0.5 + cover), 0, -0.2, PI * 0.9);
      c.stroke();
    }
  }
  c.restore();

  // Mouth. A boneless mouth is a soft ring; bone gives it a beak.
  c.save();
  c.translate(nose - 6, half * 0.1 * -jaw);
  c.rotate(-jaw);
  const open = 0.12 + 0.5 * bite;
  if (m.bone > 0) {
    const beak = 10 + clip(m.bone, 0, 40) * 0.55;
    c.fillStyle = "rgba(248,242,222,0.96)";
    c.strokeStyle = "rgba(70,62,48,0.6)";
    c.lineWidth = 1.4;
    for (const side of [-1, 1]) {
      c.save();
      c.rotate(side * open);
      c.beginPath();
      c.moveTo(-beak * 0.9, side * 2);
      c.quadraticCurveTo(beak * 0.2, side * beak * 0.75, beak, side * 1.5);
      c.lineTo(-beak * 0.9, side * 2);
      c.fill();
      c.stroke();
      c.restore();
    }
  } else {
    c.strokeStyle = css(colour.map((v) => v * 0.5), 0.8);
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(2, 0, 4 + 5 * bite, 6 + 7 * bite, 0, 0, PI * 2);
    c.stroke();
  }
  c.restore();

  // Eye.
  const ey = -half * 0.32;
  c.fillStyle = "rgba(255,255,255,0.95)";
  c.beginPath();
  c.arc(66, ey, 8.5, 0, PI * 2);
  c.fill();
  c.fillStyle = "#06222e";
  c.beginPath();
  c.arc(68, ey - jaw * 3, 4.6, 0, PI * 2);
  c.fill();
}
