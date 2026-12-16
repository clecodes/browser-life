import { filament } from "./filament";
import { angles, instruction, type Body } from "./model";
import { clip } from "../tidepool/water";

type Ink = string | CanvasGradient;
type C = CanvasRenderingContext2D;
const { sin, cos, PI, abs } = Math;
export const pigment = {
  scale: "#ff8368",
  bloom: "#ffef86",
  leaf: "#bfff70",
  feed: "#ffba51",
  waste: "#d89c71",
};

// One illustrated anatomy. Its ornament is a visual encoding of state.
// The eye, rays, glow and trailing filaments have no independent physics.
export function swimmer(
  c: C,
  m: Body,
  yaw: number,
  phase: number,
  bite: number,
  night: number,
  materials = false,
) {
  if (m.fabric) return filament(c, m, yaw, phase, bite, night);
  const charge = clip(m.energy / 1400, 0, 1);
  const pressure = m.lift ?? m.b;
  const lift = clip((pressure + 8) / 16, 0, 1);
  const grip = clip(m.a / 16, 0, 1);
  const beat = 0.18 + 0.82 * clip(m.drive / 16, 0, 1);
  const side = abs(yaw);
  const crest = 11 + 28 * lift;
  const hue = 28 - 11 * pressure;
  const fin = 204 + grip * 134;
  const gut = m.lastFood ? pigment[m.lastFood.source] : "#fff6d9";
  const glint = "rgba(242,255,250,0.87)";
  const edge = "#a6ffffac";
  const ink = "#082644";
  function paint(color: Ink, outline?: Ink, width = 1.35) {
    c.fillStyle = color;
    c.fill();
    if (outline) stroke(outline, width);
  }
  function stroke(color: Ink, width: number) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function dot(
    x: number,
    y: number,
    w: number,
    h: number,
    color: Ink,
    angle = 0,
  ) {
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, 2 * PI);
    paint(color);
  }
  function band(start: number, end: number, ...colors: string[]) {
    const grad = c.createLinearGradient(0, start, 0, end);
    colors.forEach((col, i) => grad.addColorStop(i / (colors.length - 1), col));
    return grad;
  }
  function eye(x: number) {
    dot(x, -6, 10.2, 10.2, glint);
    dot(x, -6, 9, 9, ink);
    dot(x + 0.6, -6, 7.7, 7.7, "#ffba4b");
    dot(x + 1, -6.8, 6.75, 6.75, "#04172d");
    dot(x + 3, -10, 2.65, 2.65, "#ffffff");
    dot(x - 2, -3, 1.15, 1.15, "#6afff6");
  }
  c.lineCap = "round";
  c.lineJoin = "round";
  if (night > 0.1) {
    const lum = c.createRadialGradient(0, 0, 4, 0, 0, 83);
    lum.addColorStop(0, `hsla(${fin},94%,73%,${night * charge * 0.6})`);
    lum.addColorStop(1, "#70caff00");
    dot(0, 0, 84, 84, lum);
  }
  c.scale(yaw < 0 ? -1 : 1, 1);
  if (m.word) {
    // Each link joins successive material centers. Foreshortening is a
    // projection of the whole chain. Only the soft tissue oscillates.
    const shellHue = 194 + 7 * pressure;
    const shell = band(
      -18,
      18,
      "#fafff8",
      `hsla(${shellHue},94%,65%,.93)`,
      "#193856de",
      `hsla(${shellHue + 35},87%,64%,.94)`,
    );
    const sail = band(
      -63,
      -6,
      "#faff9d",
      "#8dfcb0dc",
      "#32cf98ce",
      "#055a69c9",
    );
    const vane = band(7, 56, "#923f8ade", "#ff7c99e0", "#ffbb93d6", "#fff7ca");
    const iridescent = "#d8fff9df";
    const silk = materials
      ? band(-60, 52, "#f2dbff", "#bd85ff", "#8653cf", "#f7a5f5")
      : vane;
    const joints = [];
    let x = 0,
      y = 0;
    for (const angle of angles(m)) {
      const turn = (angle * PI) / 180;
      joints.push({ x, y, turn });
      x -= 33 * cos(turn);
      y -= 33 * sin(turn);
    }
    c.save();
    c.scale(0.36 + 0.64 * side, 1);
    for (let i = joints.length - 1; i >= 0; i--) {
      const j = joints[i];
      const soft = materials && instruction(m, i) > 2;
      const wave = (sin(phase - i * 0.55) * m.drive) / 16;
      c.save();
      c.translate(j.x, j.y);
      c.rotate(j.turn);
      c.save();
      c.translate(-20, 0);
      if (m.lobes[i]) {
        // A thin sail with a central vein, rooted on this particular plate.
        c.rotate(0.065 * wave);
        c.beginPath();
        c.moveTo(8, -9);
        c.bezierCurveTo(17, -34, 0, -53, -18, -64);
        c.bezierCurveTo(-14, -47, -33, -30, -6, -10);
        paint(sail, "#d7ffbf", 1.7);
        c.beginPath();
        c.moveTo(0, -9);
        c.quadraticCurveTo(-1, -45, -16, -59);
        c.moveTo(-3, -26);
        c.quadraticCurveTo(-11, -29, -15, -41);
        stroke("#efffa7cf", 1.9);
      } else {
        // Paddle membranes rock around their sockets. Drive is paid in the model.
        c.rotate(0.28 * wave - (0.27 * m.tilt * PI) / 180);
        c.beginPath();
        c.moveTo(6, 8);
        c.bezierCurveTo(14, 31, 8, 45, -9, 57);
        c.quadraticCurveTo(-10, 51, -17, 52);
        c.quadraticCurveTo(-18, 45, -27, 45);
        c.bezierCurveTo(-25, 27, -11, 18, -6, 8);
        paint(vane, "#ffe9df", 1.7);
        c.beginPath();
        for (let k = 0; k < 3; k++) {
          c.moveTo(0, 12);
          c.quadraticCurveTo(4 - k * 8, 33, -9 - 8 * k, 54 - 5 * k);
        }
        stroke("#fff4dec4", 1.6);
      }
      c.restore();
      const half = 18 - i * 1.3;
      c.beginPath();
      c.moveTo(1, 0);
      c.bezierCurveTo(-4, -half * 1.4, -23, -half * 1.3, -37, -half * 0.52);
      c.quadraticCurveTo(-29, 0, -36, half * 0.62);
      c.bezierCurveTo(-17, half * 1.25, -7, half, 1, 0);
      paint(soft ? silk : shell, iridescent, 1.8);
      c.beginPath();
      c.moveTo(-4, 0);
      c.lineTo(-32, 0);
      stroke("#102f54d9", 6.5);
      stroke("#8dfbffc9", 2);
      c.beginPath();
      c.moveTo(-20, -half);
      c.quadraticCurveTo(-13, 0, -21, half * 0.86);
      stroke("#092d5699", 6);
      stroke("#d7feffcf", 1.7);
      if (soft) {
        dot(-6, 0, 9, half + 4, "#542c8c");
        dot(-6, 0, 6, half + 1, "#c697ff");
        dot(-6, 0, 2, half, "#ffeaff");
      }
      if ((m.resin?.[i] ?? 0) & 2) {
        dot(-5, 0, 10, 11, "#805637");
        dot(-5, 0, 8, 10, "#ffbb46");
        dot(-5, 0, 4, 9, "#fff6ad");
      }
      if (m.repeat && i > 0 && i % m.word.length === 0) {
        c.beginPath();
        c.moveTo(-12, -half);
        c.quadraticCurveTo(-2, 0, -12, half);
        stroke("#194365", 9);
        stroke("#fffef3", 5);
      }
      const load = (m.fatigue?.[i] ?? 0) / 13000;
      if (load > 0.12) {
        dot(
          -4,
          0,
          6 + 8 * load,
          6 + 8 * load,
          "rgba(255,100,94," + load * 0.69 + ")",
        );
        dot(-4, 0, 2.3 + load * 3, 2.3 + load * 3, "#fff2c9");
      }
      dot(-27, -half * 0.58, 4.8, 1.75, glint, -0.32);
      c.restore();
    }
    if (joints.length) {
      dot(x, y, 8, 8, ink);
      dot(x, y, 6, 6, iridescent);
      dot(x, y, 3.8, 3.8, m.lobes.at(-1) ? "#3ce19a" : "#ff946c");
    }
    c.restore();

    // The bud keeps its pearl after growth. Its crop shows the most recent
    // meal and current reserve, and the paired cirri encode adhesion.
    const carapace = c.createRadialGradient(-10, -18, 2, 0, 0, 32);
    carapace.addColorStop(0, "#ffffff");
    carapace.addColorStop(0.32, `hsla(${shellHue},99%,83%,.94)`);
    carapace.addColorStop(0.68, `hsla(${shellHue + 24},84%,59%,.67)`);
    carapace.addColorStop(0.91, "#192656e0");
    carapace.addColorStop(1, "#bcfff9");
    const face = 10 + 9 * side;
    for (const sign of [-1, 1]) {
      const tx =
        face +
        (14 + 23 * grip) * (side * 0.65 + 0.35) +
        3 * sin(phase * 0.45 + sign);
      const ty = sign * (23 + 10 * grip) + 3 * cos(phase * 0.45);
      c.beginPath();
      c.moveTo(face, sign * 8);
      c.quadraticCurveTo(tx + 1, sign * 6, tx, ty);
      stroke(iridescent, 1.9);
      dot(tx, ty, 3.5, 3.5, "#fff8bc");
    }
    if (m.lift !== undefined) {
      const radius = 33 + lift * 21;
      const foam = c.createRadialGradient(0, 0, 31, 0, 0, radius);
      foam.addColorStop(0, "#336b9699");
      foam.addColorStop(0.76, "#95f8e747");
      foam.addColorStop(1, "#b7fff8be");
      dot(0, 0, radius, radius, foam);
      stroke("#e4fff4", 1.5 + 2 * lift);
      c.beginPath();
      c.arc(0, 0, radius - 4, 3.68, 4.82);
      stroke("#ffffffdf", 3.6);
    }
    dot(0, 0, 32, 31, carapace);
    if (materials && m.lobes.length && instruction(m, 0) > 2) {
      c.beginPath();
      c.arc(0, 0, 31, PI * 0.58, PI * 1.42);
      stroke("#68338d", 11);
      stroke("#c18eff", 8);
      stroke("#fee1ff", 2);
    }
    if ((m.resin?.[0] ?? 0) & 2) {
      c.beginPath();
      c.arc(0, 0, 31, PI * 0.58, PI * 1.42);
      stroke("#bd671e", 9);
      stroke("#ffcd50", 6);
      stroke("#fff3ac", 2);
    }
    dot(-5, 6, 17, 16, "#102344d6");
    dot(-5, 6, 4 + 11 * charge, 3 + 11 * charge, gut);
    dot(-8, 2, 2.5 + charge * 3, 2, glint, -0.45);
    dot(-11, -21, 10, 2.7, glint, -0.43);
    for (let i = 0; i < m.pigment / 4; i++) {
      const t = 3.7 - 0.35 * i;
      dot(24 * cos(t), 24 * sin(t), 3.1, 3.1, "#ceff7e");
    }
    if (side < 0.5) {
      c.save();
      c.globalAlpha *= 1 - side * 2;
      eye(-12 + side * 14);
      c.restore();
    }
    if (m.wound) {
      c.beginPath();
      c.arc(0, 0, 36, -2.4, -0.68);
      stroke("#fff7c9", 5);
      dot(0, -37, 4, 4, "white");
    }
    eye(face);
    dot(11 + 17 * side, 7, 3.1, 1.8 + 4 * bite, ink, -0.25);
    return;
  }
  const membrane = band(
    -26,
    30,
    `hsla(${fin},98%,75%,.9)`,
    "#c8fffbbb",
    `hsla(${fin + 35},98%,62%,.84)`,
  );
  if (m.juvenile) {
    const pearl = band(-32, 32, "#f7ffe4", "#69e9ca99", "#1974b9af", "#815598");
    dot(0, 0, 34, 31, pearl);
    dot(0, 0, 28, 25, "#1937588f");
    dot(0, 4, 7 + 14 * charge, 5 + 13 * charge, gut);
    dot(10, -10, 7, 7, glint);
    dot(11, -9, 5, 5, ink);
    dot(-11, -18, 10, 3, glint, -0.4);
    return;
  }
  const pulse = beat * sin(phase);
  // Draw only the outgrowths present in the body. The whole surface folds with yaw.
  c.save();
  c.scale(0.38 + 0.62 * side, 1);
  let leaf = 0,
    tail = 0;
  for (const k of m.lobes) {
    c.save();
    if (k) {
      c.translate(12 - leaf * 10, -17);
      c.rotate(-0.14 - leaf * 0.23 + 0.08 * sin(phase - leaf));
      const h = 48 + 8 * m.sails - 4 * leaf;
      const film = band(-h, 0, "#f6ffa9", "#4feab8e8", "#0d988dcc", "#045678");
      c.beginPath();
      c.moveTo(-7, 2);
      c.bezierCurveTo(-24, -h * 0.43, 3, -h * 0.81, 0, -h);
      c.bezierCurveTo(11, -h * 0.63, 22, -h * 0.45, 4, 3);
      paint(film, "#d6ffcf");
      c.beginPath();
      c.moveTo(0, 1);
      c.quadraticCurveTo(-5, -h * 0.4, 0, -h * 0.86);
      stroke("#eeffba", 1.6);
      leaf++;
    } else {
      c.translate(-31, 3);
      const n = m.lobes.length - m.sails;
      const h = 84 + n * 10;
      c.rotate((tail - (n - 1) * 0.5) * 0.21 + 0.1 * sin(phase - tail * 0.6));
      c.beginPath();
      c.moveTo(0, -10);
      c.bezierCurveTo(
        -h * 0.35,
        -24,
        -h * 0.62,
        12 * pulse - 8,
        -h,
        14 * pulse,
      );
      c.bezierCurveTo(-h * 0.88, 6 + 19 * pulse, -h * 0.69, 22, -h * 0.45, 9);
      c.lineTo(-10, 6);
      paint(band(-14, 16, "#ffda85", "#ff777edf", "#612ebdbb"), "#ffdfbd");
      c.beginPath();
      c.moveTo(0, -6);
      c.quadraticCurveTo(-h * 0.5, -8, -h * 0.95, 13 * pulse);
      stroke(glint, 1.4);
      tail++;
    }
    c.restore();
  }
  c.restore();
  const roll = sin(phase - 0.83) * beat;
  c.save();
  c.scale(0.16 + side * 0.84, 1);
  // Lobed caudal veil lags the abdominal stroke.
  c.translate(-36, pulse * 5);
  c.rotate(-0.27 * roll);
  c.beginPath();
  c.moveTo(8, -10);
  c.quadraticCurveTo(-10, -5, -25, -3);
  c.bezierCurveTo(-42, -18, -52, -25, -68, -22 - 7 * pulse);
  c.quadraticCurveTo(-54, -6, -60, 0);
  c.quadraticCurveTo(-55, 10, -73, 27 - 9 * pulse);
  c.bezierCurveTo(-45, 23, -39, 10, -25, 3);
  c.lineTo(9, 10);
  paint(membrane, edge);
  for (let i = -2; i <= 2; i++) {
    c.beginPath();
    c.moveTo(-22, i * 1.2);
    c.quadraticCurveTo(-45, i * 10, -57 - abs(i) * 3, i * 10 - 5 * pulse);
    stroke(i === 0 ? ink : glint, i === 0 ? 3.2 : 1);
  }
  c.restore();
  // Dorsal crest follows inherited buoyancy. Foreshortening reveals
  // both eyes and both paddles when the view goes head on.
  c.save();
  c.scale(0.61 + side * 0.39, 1);
  c.beginPath();
  c.moveTo(22, -17);
  c.bezierCurveTo(12, -28 - crest, -23, -20 - crest, -47, -22 - 3 * roll);
  c.quadraticCurveTo(-25, -18, -40, -6);
  paint(membrane, edge);
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.moveTo(10 - i * 8, -16);
    c.quadraticCurveTo(
      7 - i * 7,
      -23 - crest * 0.65,
      -7 - i * 8,
      -22 - crest * (0.65 - i * 0.13),
    );
    stroke("#fafffbbf", 1.18);
  }
  for (let j = 0; j < m.pigment / 4; j++) {
    dot(9 - j * 12, -26 - crest * 0.32, 5.6, 9, "#003f4b", 0.32);
    dot(9 - j * 12, -27 - crest * 0.32, 4.4, 7.4, "#79ffac", 0.32);
    dot(9 - j * 12, -30 - crest * 0.32, 2, 3, glint);
  }
  const shell = band(
    -27,
    26,
    "#edffff",
    `hsl(${hue + 17},95%,68%)`,
    `hsla(${hue},93%,51%,.96)`,
    "#153256",
    "#fff4cd",
  );
  c.beginPath();
  c.moveTo(55, 5);
  c.bezierCurveTo(48, -37, -15, -35, -50, -5 + 5 * pulse);
  c.lineTo(-52, 6 + 5 * pulse);
  c.bezierCurveTo(-25, 18, 14, 39, 55, 5);
  paint(shell, "#ccfffacc", 1.8);
  c.beginPath();
  c.moveTo(-41, -7);
  c.quadraticCurveTo(-4, -33, 30, -19);
  stroke(glint, 2.5);
  // Translucent cuticle and the energy reservoir.
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-38 + i * 13, -10 - i * 3.4);
    c.quadraticCurveTo(-25 + i * 13, -4, -36 + i * 12, 10 + i * 3);
    stroke("#15335496", 6 - i * 0.6);
    stroke("#cffff691", 1);
  }
  dot(2, 6, 24, 13.4, "#06274aac");
  dot(2, 6, 18.5, 10.5, "#fffdd54f");
  dot(2, 6, 4 + 14 * charge, 2 + 8 * charge, gut);
  dot(6, 3, 3 + 6 * charge, 1.6, glint, 0.12);
  for (let i = 0; i < 6; i++)
    dot(
      -40 + 10 * i,
      -3 - 5 * sin(i * 0.58),
      1.3 + 1.3 * charge,
      1.4 + charge,
      glint,
    );
  c.restore();
  const face = 16 + 18 * side;
  if (side < 0.42) {
    c.save();
    c.globalAlpha *= 1 - side / 0.42;
    eye(-16 + side * 24);
    c.restore();
  }
  eye(face);
  dot(9 + 41 * side, 7, 5, 1.5 + bite * 4, ink, -0.36 * side);
  function paddle(direction: number) {
    c.save();
    c.translate(direction * 16, 11);
    c.scale(direction, 1);
    c.rotate((0.34 * pulse - 0.25 - (m.tilt * PI) / 180) * direction);
    const reach = 19 + 22 * grip;
    for (let j = 0; j < 3; j++) {
      const u = sin(phase - j * 0.4) * beat;
      const x = 4 + 10 * j + u * 6;
      const y = reach - 4 * j + 3 * cos(phase);
      c.beginPath();
      c.moveTo(1, 0);
      c.bezierCurveTo(18, 8, x - 8 * roll, y - 7, x, y);
      stroke(edge, 1.75);
      dot(x, y, 1.5 + grip, 2 + grip, glint);
    }
    c.beginPath();
    c.moveTo(-6, -2);
    c.bezierCurveTo(0, -14, 34, -4, 43, 12 + pulse * 6);
    c.bezierCurveTo(23, 20, 5, 12, -6, -2);
    paint(membrane, glint);
    c.beginPath();
    c.moveTo(-3, -2);
    c.quadraticCurveTo(18, 0, 36, 10 + 3 * pulse);
    stroke("#faffffc0", 1.55);
    c.restore();
  }
  if (side < 0.58) {
    c.save();
    c.globalAlpha *= 1 - side / 0.58;
    paddle(1);
    c.restore();
  }
  paddle(-1);
}
