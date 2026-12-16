import type { Mover } from "./model";
type C = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;
const tau = 2 * Math.PI;
const { sin, cos } = Math;
const paths = new Map<string, Path2D>();
function shape(d: string) {
  let p = paths.get(d);
  if (!p) {
    p = new Path2D(d);
    paths.set(d, p);
  }
  return p;
}
function fill(c: C, d: string, col: Ink) {
  c.fillStyle = col;
  c.fill(shape(d));
}
function stroke(c: C, d: string, col: Ink, w = 1) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke(shape(d));
}
function wash(c: C, top: number, base: number, ...cols: string[]) {
  const g = c.createLinearGradient(0, top, 0, base);
  cols.forEach((v, i) => g.addColorStop(i / (cols.length - 1), v));
  return g;
}
function dot(c: C, x: number, y: number, r: number, col: Ink) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = col;
  c.fill();
}
function eye(c: C, x: number, y: number, r: number) {
  dot(c, x, y, r * 1.1, "#102536");
  dot(c, x, y, r, "#ffd26a");
  dot(c, x + 0.07 * r, y, r * 0.79, "#081830");
  dot(c, x + 0.1 * r, y + 0.3 * r, r * 0.38, "#153148");
  dot(c, x + 0.29 * r, y - 0.41 * r, r * 0.25, "#ffffff");
}
const blade = "M -53 -9 Q -71 -9 -99 -34 Q -92 -1 -99 33 Q -75 14 -51 9 Z";
const body =
  "M -62 -10 C -30 -43 -14 -53 20 -49 C 50 -46 59 -28 78 -17 Q 86 -10 98 -6 L 94 1 Q 100 8 86 9 C 51 18 47 45 9 46 Q -21 49 -62 10 Z";
function reefFish(c: C, id: number, t: number, bite: number) {
  const blue = id % 3 === 1,
    white = id % 3 === 2;
  const gold = blue ? "#ffd438" : white ? "#f9ad37" : "#ff9135";
  const top = blue ? "#3379e1" : white ? "#ebebd3" : "#ffd748";
  const dark = "#09253e";
  const flap = sin(t);
  // Flexible, rayed caudal fan and paired dorsal and anal fins.
  c.save();
  c.translate(-53, 0);
  c.transform(0.88 + 0.12 * cos(t), 0.19 * flap, 0, 1, 0, 0);
  c.translate(53, 0);
  fill(c, blade, wash(c, -33, 34, gold, "#fff19a", gold));
  stroke(c, blade, "#d5ffec80", 1.7);
  c.save();
  c.clip(shape(blade));
  c.strokeStyle = "#9d431866";
  c.lineWidth = 1;
  for (let j = -7; j <= 7; j++) {
    c.beginPath();
    c.moveTo(-51, j * 0.5);
    c.lineTo(-99, 4.8 * j);
    c.stroke();
  }
  stroke(c, "M-89 -33 Q-82 0 -89 35", dark, 6);
  c.restore();
  c.restore();
  const dorsal =
    "M -54 -10 Q -70 -38 -28 -65 Q -37 -65 -51 -82 Q -7 -75 28 -44 L 19 -33 Z";
  fill(c, dorsal, wash(c, -82, -17, "#fefbbf", gold, blue ? dark : "#9e4727"));
  stroke(c, dorsal, "#fffbb782", 1.6);
  c.save();
  c.clip(shape(dorsal));
  c.strokeStyle = "#772f383d";
  c.lineWidth = 1.7;
  for (let j = 0; j < 12; j++) {
    c.beginPath();
    c.moveTo(-50 + j * 6, -28);
    c.lineTo(-92 + 7 * j, -76);
    c.stroke();
  }
  c.restore();
  fill(
    c,
    "M-56 9 Q-73 37 -54 47 Q-25 57 15 42 L-11 20Z",
    wash(c, 21, 50, dark, gold, "#fffcc2"),
  );
  fill(c, "M17 33 Q 15 58 -21 66 L 1 40Z", gold);
  const gradient = blue
    ? wash(c, -50, 48, "#9bedff", "#327edb", "#1c4cb0", "#39b9d5", "#e0fcdb")
    : white
      ? wash(c, -50, 48, "#fffec6", "#fffce2", "#f3e7c9", "#a5c5c9")
      : wash(c, -50, 49, "#fffba0", top, "#ffab20", "#ff7729", "#fff2a1");
  fill(c, body, gradient);
  c.save();
  c.clip(shape(body));
  if (blue) {
    fill(
      c,
      "M -60 -23 C -19 -18 8 -82 67 -27 Q12 -36 -2 -11 Q -4 -2 23 6 Q-3 29 -62 5Z",
      dark,
    );
    fill(c, "M-46 -7 Q-12 -22 1 -18 Q-25 -8 -17 4Z", "#22ced2");
  } else {
    fill(
      c,
      "M-55 -21 L-26 -50 Q-44 -9 -19 45 L-54 20 Q-62 -6 -55 -21 M-6 -58 L18 -54 Q -3 -5 22 53 L-2 53 Q-28 -5 -6 -58",
      white ? dark : "#d75b1c",
    );
    if (!white)
      stroke(c, "M-24 -45 Q-39 -10 -16 41 M21 -54 Q1 -4 25 46", "#fff4a4", 5);
  }
  fill(c, "M33 -55 L58 -46 Q52 -15 79 26 L60 34 Q31 -7 33 -55Z", dark);
  stroke(c, "M60 -46 Q53 -13 82 22", "#fffade", 3);
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 9; i++)
      dot(c, -48 + i * 10 + (j & 1) * 4, j * 9 - 28, 1.4, "#fcffec4d");
  stroke(c, "M-43 -26 Q5 -64 52 -35", "#fffcdc95", 6);
  stroke(c, "M30 -10 Q23 10 43 16", "#071c494d", 2.4);
  c.restore();
  stroke(
    c,
    "M-62 -10 C -30 -43 -14 -53 20 -49 C50 -46 59 -28 78 -17",
    "#fffbd2b3",
    1.5,
  );
  eye(c, 56, -10, 9);
  c.save();
  c.translate(26, 4);
  c.rotate(-0.36 + 0.14 * sin(t + 0.5));
  c.scale(0.77 + 0.21 * cos(t), 1);
  fill(
    c,
    "M0 -4 Q-17 -14 -47 -1 Q -35 21 -1 8Z",
    wash(c, -10, 14, "#fff7a9ad", gold + "dd", "#2f496978"),
  );
  stroke(c, "M -2 -2 L-39 0 M-2 1 L-32 6 M-2 5 L-27 10", "#ffffdf8f", 1.5);
  c.restore();
  stroke(c, "M 84 1 Q88 3 97 -1", "#301821a8", 1.8);
  if (bite > 0) dot(c, 95, 2, 4 * bite, "#522c3f");
}
function fry(c: C, school: number, t: number) {
  const gold = school % 2 !== 0,
    tint = gold ? "#ffab57" : "#75fbfd";
  c.save();
  c.translate(-55, 0);
  c.rotate(0.24 * sin(t));
  fill(c, "M0 -4 Q-24 -12 -46 -34 L-37 0 L-46 31 Q-29 16 0 5Z", tint);
  c.restore();
  fill(c, "M-35 -15 L-25 -40 L14 -21 M-16 15 L-29 34 L13 21Z", "#c2f5ec94");
  fill(
    c,
    "M -64 0 Q 27 -52 97 -3 Q 56 48 -64 0",
    wash(c, -24, 24, "#6cd5db", "#11708d", "#1781a7", "#f6ffe6", "#78b1b7"),
  );
  stroke(c, "M -57 0 Q 44 -11 78 -3", tint, 6);
  fill(c, "M-65 3 L-9 4 L-38 12Z", gold ? "#ff7038" : "#efffe5");
  eye(c, 66, -4, 10);
}
function bell(c: C, t: number) {
  const pulse = sin(t);
  c.lineWidth = 1.6;
  for (let i = 0; i < 11; i++) {
    c.beginPath();
    for (let j = 0; j <= 20; j++) {
      const x =
        (i - 5) * 5.5 +
        sin(i + t * 0.8 - j * 0.27) * (1 + 0.56 * j) +
        sin(j * 0.4 - t) * j * 0.74;
      const y = 8 + j * (3.2 + 1.9 * cos(i * 13));
      if (!j) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.strokeStyle = wash(c, 10, 100, "#e3c8ffc2", "#ffcfeb1a");
    c.lineWidth = i % 3 ? 1.1 : 3.8;
    c.stroke();
  }
  c.scale(1 + 0.1 * pulse, 1 - 0.14 * pulse);
  const dome =
    "M -44 8 C -45 -62 45 -62 44 8 Q40 16 29 10 Q23 17 13 11 Q 0 18 -13 11 Q-24 17 -29 10 Q -38 14 -44 8Z";
  fill(
    c,
    dome,
    wash(c, -45, 14, "#fffbfbf2", "#d49bec94", "#aa57e040", "#ffd4ffb4"),
  );
  stroke(c, dome, "#fef0ffb3", 1.4);
  stroke(c, "M-35 -15 Q-31 -29 -15 -36", "#fffaffc9", 3);
  for (let i = -2; i <= 2; i++) {
    c.beginPath();
    c.moveTo(0, -42);
    c.quadraticCurveTo(i * 15, -26, i * 15, 9);
    c.strokeStyle = "#fff1ff60";
    c.lineWidth = 1.4;
    c.stroke();
    dot(c, i * 16, 10, 2, "#fff1ffdf");
  }
  for (let j = 0; j < 4; j++) {
    c.beginPath();
    c.ellipse(
      9 * cos(j * 1.57),
      -14 + 6 * sin(j * 1.57),
      6,
      4,
      j * 1.57,
      0,
      tau,
    );
    c.strokeStyle = "#ffe5ffe0";
    c.lineWidth = 2.3;
    c.stroke();
  }
}
function shrimp(c: C, t: number, bite: number) {
  c.lineWidth = 1.6;
  c.strokeStyle = "#ffbd93";
  for (let j = 0; j < 6; j++) {
    const x = -21 + j * 12,
      b = 9 * sin(t + j * 0.9);
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + 2 + b, 17);
    c.lineTo(x + 17 + b, 33 - bite * 5);
    c.stroke();
  }
  fill(c, "M-51 9Q-75 5 -82 -11L-76 16L-85 26Q-61 30 -51 9", "#ff6d42");
  for (let j = 0; j < 8; j++) {
    const x = 12 * j - 53,
      y = (j - 4) ** 2 * 0.86 - 9;
    dot(c, x, y, 10 + j * 0.48, "#ffca9d");
    dot(c, x + 2, y + 1, 9 + j * 0.46, "#ee4e2e");
  }
  fill(c, "M18 5L25 -12 L66 -13L48 7Z", "#ff7731");
  eye(c, 42, -8, 6);
  c.strokeStyle = "#ffdfb3bd";
  c.lineWidth = 1.25;
  for (let j = 0; j < 3; j++) {
    c.beginPath();
    c.moveTo(48, -7);
    c.quadraticCurveTo(
      82,
      -62,
      115 + 10 * sin(t + j),
      -22 + j * 15 + 7 * sin(t),
    );
    c.stroke();
  }
}
function lancer(c: C, t: number, bite: number) {
  const flame = wash(c, -30, 30, "#ffde7c", "#fe7438", "#ffb351");
  c.save();
  c.translate(-62, 0);
  c.rotate(0.22 * sin(t));
  fill(c, "M4 -4 Q-14 -8 -40 -32 L-30 0 L-40 31 Q-13 8 4 4Z", flame);
  stroke(c, "M-33 -29 L-24 0 L-33 27", "#102e46", 3);
  c.restore();
  fill(c, "M-29 -14 Q-18 -22 2 -34 L-1 -14 M-49 12 L-56 24 L-21 12Z", flame);
  const d =
    "M-67 -5 Q-27 -24 9 -22 Q43 -22 99 -3 L89 6 Q42 25 -3 20 Q-31 17 -67 5Z";
  fill(
    c,
    d,
    wash(c, -22, 22, "#125872", "#28abb5", "#b4f7ec", "#fbffe0", "#7eabb4"),
  );
  c.save();
  c.clip(shape(d));
  c.strokeStyle = "#0d3b55";
  c.lineWidth = 4;
  for (let k = -5; k < 5; k++) {
    c.beginPath();
    c.moveTo(k * 10, -23);
    c.lineTo(k * 10 - 6, -6 + 3 * sin(19 * k));
    c.stroke();
  }
  stroke(c, "M-71 0 Q-12 -8 57 0", "#063852", 3);
  stroke(c, "M-61 3 Q-7 -4 48 3", "#ffde55", 2);
  c.restore();
  fill(c, "M27 1 L-2 20 L4 9Z", "#cb5428");
  eye(c, 57, -5, 6);
  stroke(c, "M75 3 L98 -2", "#09243d", 1.8);
  if (bite > 0) dot(c, 95, 0, 3 * bite, "#0b2740");
}
// During yaw, the eyes and paired fins become visible on both sides of
// the head. The edge-on tail disappears behind it.
export function headOn(c: C, m: Mover, phase: number) {
  const deep = m.kind === "grazer",
    blue = deep && m.id % 3 === 1;
  const radius = deep ? 24 : 12,
    h = deep ? 49 : 20;
  const tint = deep
    ? blue
      ? "#2251b9"
      : m.id % 3 === 2
        ? "#f5eace"
        : "#ffb436"
    : "#208bac";
  const flick = sin(phase + m.id * 2.399);
  for (const d of [-1, 1]) {
    c.save();
    c.scale(d, 1);
    c.rotate(0.2 * flick);
    c.beginPath();
    c.moveTo(0.4 * radius, 0);
    c.quadraticCurveTo(radius * 1.6, 2, radius * 2.15, h * 0.47);
    c.quadraticCurveTo(radius * 1.3, h * 0.35, 0, h * 0.35);
    c.fillStyle = deep ? "#ffc965" : "#b8ebe5";
    c.fill();
    c.restore();
  }
  c.beginPath();
  c.ellipse(0, 0, radius, h, 0, 0, tau);
  c.fillStyle = wash(c, -h, h, "#fcffe0", tint, "#d1f6f4");
  c.fill();
  for (const d of [-1, 1]) eye(c, d * radius * 0.78, -h * 0.13, deep ? 6 : 4);
  c.beginPath();
  c.ellipse(0, h * 0.1, radius * 0.34, 1.5, 0, 0, tau);
  c.fillStyle = "#1a263f";
  c.fill();
}
export function drawAnimal(c: C, m: Mover, age: number, bite: number) {
  c.lineJoin = "round";
  c.lineCap = "round";
  const t = age + m.id * 2.399;
  if (m.kind === "grazer") reefFish(c, m.id, t, bite);
  else if (m.kind === "shoal") fry(c, m.school, t);
  else if (m.kind === "jelly") bell(c, t);
  else if (m.kind === "hunter") lancer(c, t, bite);
  else shrimp(c, t, bite);
}
