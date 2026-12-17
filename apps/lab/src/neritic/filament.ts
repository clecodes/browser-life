import { angles, instruction, type Body } from "./model";
import { strength } from "./strain";

type Ink = string | CanvasGradient;
const { PI, sin, cos } = Math;
const unit = (x: number) => Math.max(0, Math.min(1, x));
// Keep an end-on plate wide enough to resolve its two membrane edges.
export const profile = (yaw: number) =>
  (yaw < 0 ? -1 : 1) * (0.56 + 0.44 * unit(Math.abs(yaw)));
const meal = {
  leaf: "#bbff75",
  scale: "#ff876f",
  bloom: "#ffef86",
  waste: "#d89c71",
  feed: "#ffba51",
};

// The plate centres stay on the measured chain. Only membrane and bristle
// outlines flutter. The lumen and pits are visual encodings of shared state.
export function filament(
  c: CanvasRenderingContext2D,
  m: Body,
  yaw: number,
  phase: number,
  bite: number,
  night: number,
): void {
  function stroke(ink: Ink, width: number) {
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.stroke();
  }
  function fill(ink: Ink) {
    c.fillStyle = ink;
    c.fill();
  }
  function spot(
    x: number,
    y: number,
    a: number,
    b: number,
    ink: Ink,
    angle = 0,
  ) {
    c.beginPath();
    c.ellipse(x, y, a, b, angle, 0, 2 * PI);
    fill(ink);
  }
  function wash(top: number, bottom: number, ...colors: string[]) {
    const g = c.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, i) =>
      g.addColorStop(i / (colors.length - 1), color),
    );
    return g;
  }

  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  if (!m.lobes.length) {
    c.beginPath();
    c.moveTo(-8, 2);
    c.lineTo(-3, -2);
    c.lineTo(-4, -6);
    c.quadraticCurveTo(0, -4, 5, -5);
    c.lineTo(4, -1);
    c.lineTo(7, 3);
    c.lineTo(1, 3);
    c.lineTo(-3, 6);
    c.closePath();
    fill("#85b7b8bb");
    stroke("#d6eee2b5", 1.6);
    c.restore();
    return;
  }

  const side = unit(Math.abs(yaw));
  c.scale(
    m.braid ? profile(yaw) : (yaw < 0 ? -1 : 1) * (0.42 + 0.58 * side),
    1,
  );
  const charge = unit(m.energy / 1400);
  const food = m.lastFood ? meal[m.lastFood.source] : "#fff6c9";
  const flash = m.lastFood ? unit(bite) : 0;
  const stain = m.graded
    ? m.sails / (4 * m.lobes.length)
    : unit(m.pigment / 16);
  const drive = unit(m.drive / 16);
  const light = unit(night) * charge;
  const pearl = "#f5fff3";
  const ink = "#072444";
  const shell = m.braid
    ? wash(-20, 20, "#ebfffa", "#38e3dc", "#0877b4", "#103870", "#8ff3f6")
    : wash(
        -18,
        18,
        "#e0fffbe8",
        "#58e7e4c2",
        "#1670a0a6",
        "#13376dc9",
        "#70bfe9d0",
      );
  const silk = m.braid
    ? wash(-20, 20, "#fff4ff", "#dda5ff", "#8b56d6", "#472781", "#febbe9")
    : wash(
        -18,
        18,
        "#fff4ffed",
        "#d895ffcf",
        "#9866dab5",
        "#41247ecf",
        "#e7b5f6dd",
      );
  const leaf = m.braid
    ? wash(-70, -8, "#fff89d", "#abf55b", "#25de94ee", "#068d84dd", "#074372")
    : wash(
        -70,
        -8,
        "#fffec1",
        "#beff8edc",
        "hsla(" + (162 - 57 * stain) + ",87%,57%,.75)",
        "#16966eaa",
        "#124e6eb3",
      );
  const fan = m.braid
    ? wash(8, 65, "#7c3277", "#ec447b", "#ff6d52ef", "#ffb450cf", "#fff5bb")
    : wash(
        8,
        65,
        "#713880c4",
        "#e44f92b3",
        "#ff8879cb",
        "#ffc494d8",
        "#fff8db",
      );

  let x = 0,
    y = 0;
  const plates = angles(m).map((deg, i) => {
    const angle = (deg * PI) / 180;
    const plate = {
      x,
      y,
      angle,
      soft: instruction(m, i) > 2,
      hard: !!((m.resin?.[i] ?? 0) & 2),
      load: unit((m.fatigue?.[i] ?? 0) / strength),
      wave: drive * sin(phase - (m.vaned ? PI / 6 : 0.51) * i),
    };
    x -= 35 * cos(angle);
    y -= 35 * sin(angle);
    return plate;
  });

  // A broad folded lamina. Its return edge curls back across the central rib.
  function sail(wave: number) {
    c.rotate(0.09 * wave);
    const tip = m.braid ? -33 + 11 * wave : -22 + 7 * wave;
    c.beginPath();
    c.moveTo(9, -8);
    c.bezierCurveTo(27, -42, 2, -55, tip, -71);
    c.bezierCurveTo(tip + 8, -49, -42, -39, -8, -9);
    c.closePath();
    fill(leaf);
    stroke("#e7ffbecf", m.braid ? 1.3 : 2.2);
    c.beginPath();
    c.moveTo(-5, -14);
    c.bezierCurveTo(-30, -40, tip + 10, -46, tip, -68);
    c.quadraticCurveTo(10, -42, -5, -14);
    fill(m.braid ? "#086b705b" : "#b3ffb636");
    c.beginPath();
    c.moveTo(0, -9);
    c.bezierCurveTo(6, -33, 0, -48, tip, -69);
    c.moveTo(1, -23);
    c.quadraticCurveTo(-11, -29, -15, -42);
    c.moveTo(1, -33);
    c.quadraticCurveTo(9, -38, 6, -46);
    c.moveTo(-3, -44);
    c.quadraticCurveTo(-12, -48, tip + 5, -57);
    stroke("#f0ffb9d6", m.braid ? 1.4 : 1.9);
    spot(11, -31, 1.7, 5, "#ffffe4e8", 0.13);
  }

  // All the fine rays share one paddle and one stroke, with a trailing edge
  // that lags the leading spar. There are no additional actuators here.
  function paddle(wave: number, i: number) {
    if (m.braid) {
      // The downstroke opens the membrane. The opposite side of the
      // cycle folds it back, at the same phase lag as the measured drive.
      c.scale(1, 0.78 + 0.22 * wave);
    } else if (m.vaned) c.scale(1, 0.67 + 0.33 * Math.max(0, wave));
    c.rotate((m.vaned ? 0.91 : 0.41) * wave - (m.tilt * PI) / 570);
    const curl = 9 * drive * cos(phase - (m.vaned ? PI / 6 : 0.51) * i);
    c.beginPath();
    c.moveTo(7, 8);
    c.bezierCurveTo(17, 27, 7, 46, -9 + curl, 60);
    c.quadraticCurveTo(-12 + curl, 52, -19 + curl, 55);
    c.quadraticCurveTo(-21 + curl, 47, -28 + curl, 49);
    c.quadraticCurveTo(-30 + curl, 41, -37 + curl, 40);
    c.bezierCurveTo(-21, 34, -11, 26, -7, 8);
    c.closePath();
    fill(fan);
    stroke("#ffb8b5d4", 1.8);
    c.beginPath();
    const rays = m.braid ? 4 - m.lobes[i] : 6;
    for (let j = 0; j < rays; j++) {
      const k = rays === 1 ? 2.5 : (5 * j) / (rays - 1);
      c.moveTo(3 - k * 1.6, 12);
      c.bezierCurveTo(
        10 - k * 2,
        29 - k,
        4 - 5 * k,
        42 - k,
        -11 + curl - k * 6,
        65 - k * 4.4,
      );
    }
    stroke("#ffe5c6db", m.braid ? 2 : 1.65);
    c.beginPath();
    c.moveTo(5, 10);
    c.bezierCurveTo(30, 47, -21 + curl, 57, -19 + curl * 1.8, 81);
    stroke("#ff917dc7", 3.5);
    stroke("#fff6dcef", 1.5);
  }

  // Paint the whole fan behind the shell so a bent chain stays legible.
  for (let i = plates.length - 1; i >= 0; i--) {
    const p = plates[i];
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.angle);
    if (light > 0.035) {
      const glow = c.createRadialGradient(0, 0, 2, 0, 0, 48);
      glow.addColorStop(0, "rgba(87,255,234," + 0.53 * light + ")");
      glow.addColorStop(1, "#52e3ff00");
      spot(0, 0, 48, 48, glow);
    }
    if (m.graded) {
      const green = m.lobes[i] / 4,
        muscle = 1 - green;
      if (green) {
        c.save();
        if (m.braid) c.translate(0, -7);
        c.scale(Math.sqrt(green), Math.sqrt(green));
        sail(p.wave);
        if (m.rays) {
          const n = m.rays[i];
          for (let k = 0; k < m.lobes[i]; k++) {
            if (m.braid) spot(-9 - k, -26 - k * 5.5, 2.2, 2.2, "#003e52cf");
            else spot(-7 + k * 4, -35 - k * 5, 2.1, 3.1, "#186754bb", -0.3);
          }
          if (n) {
            const radius = m.braid ? 17 : 25;
            const sun = c.createRadialGradient(-8, -51, 1, -8, -51, radius);
            sun.addColorStop(0, "#ffffce");
            sun.addColorStop(0.34, "#ffdc4ac7");
            sun.addColorStop(1, "#ffc40000");
            if (m.braid) c.translate(-3, 1);
            spot(-8, -51, radius, radius, sun);
            if (m.braid) spot(-8, -51, 2 + n, 5 + n, "#fffad1", -0.67);
            else spot(-8, -51, 3 + n, 8 + n, "#fffce6", -0.43);
          }
        }
        c.restore();
      }
      if (muscle) {
        c.save();
        if (m.braid) c.translate(0, 7);
        c.scale(Math.sqrt(muscle), Math.sqrt(muscle));
        paddle(p.wave * muscle, i);
        c.restore();
      }
    } else if (m.lobes[i]) sail(p.wave);
    else paddle(p.wave, i);
    c.restore();
  }

  // In the later plates, neighbouring shells share a curved seam.
  // Its control point lies on the link between the measured centres.
  // A taper along the whole strand keeps the front and cut end distinct.
  const radius = (i: number) => 17 - 10 * (i / plates.length) ** 2;
  function mantle(i: number, half: number, dx: number, dy: number) {
    const p = plates[i];
    const tail = i === plates.length - 1;
    const a = radius(i),
      b = radius(i + 1);
    const h = (a + b) / 2 + 3.8;
    const u = sin(half),
      v = cos(half);
    const left = -dx - b * u,
      right = dx + a * u;
    const lowLeft = -dx + b * u,
      lowRight = dx - a * u;

    c.beginPath();
    c.moveTo(0, -h);
    c.bezierCurveTo(
      left * 0.52,
      -h,
      left * 0.82,
      dy - b * v - 2,
      left,
      dy - b * v,
    );
    if (tail) {
      c.quadraticCurveTo(-dx - 8, dy, -dx - 11, dy + 2);
      c.quadraticCurveTo(-dx - 6, dy + 8, lowLeft, dy + b * v);
    } else c.quadraticCurveTo(-dx + 7 * v, dy - 7 * u, lowLeft, dy + b * v);
    c.bezierCurveTo(lowLeft * 0.82, dy + b * v + 2, lowLeft * 0.52, h, 0, h);
    if (i) {
      c.bezierCurveTo(
        lowRight * 0.52,
        h,
        lowRight * 0.82,
        dy + a * v + 2,
        lowRight,
        dy + a * v,
      );
      c.quadraticCurveTo(dx + 7 * v, dy + 7 * u, right, dy - a * v);
      c.bezierCurveTo(right * 0.82, dy - a * v - 2, right * 0.52, -h, 0, -h);
    } else {
      c.bezierCurveTo(16, h, 28, 5, 28, 2);
      c.bezierCurveTo(26, -11, 15, -h, 0, -h);
    }
    c.closePath();
    stroke("#031e39b0", 3);
    fill(p.soft ? silk : shell);
    stroke(p.soft ? "#f8caffac" : "#baffefc9", 1.4);

    // A single stripe through the bend, with the last meal's colour
    // and the width of the shared reserve. Show four or more as gold.
    c.beginPath();
    c.moveTo(-dx, dy);
    c.quadraticCurveTo(0, -dy - 2, i ? dx + 3.5 * v : 10, dy + 3.5 * u);
    stroke("#09234485", 7);
    if (charge) stroke(food, 1 + charge * 2.8);
    if (m.keel && i === 0) {
      const direction = Math.sign(m.keel);
      c.beginPath();
      c.moveTo(4, 8 * direction);
      c.lineTo(3, direction * (9 + Math.abs(m.keel) * 1.7));
      c.lineTo(-6, 8 * direction);
      fill(m.keel > 0 ? "#ffe793" : "#94f6fc");
      stroke("#243d54", 1);
    }
    const cargo = m.cargo?.[i] ?? 0;
    for (let k = 0; k < Math.min(cargo, 4); k++) {
      const x = 6.5 * (k - (Math.min(cargo, 4) - 1) / 2);
      const y = dy * (x / dx) ** 2 - 1;
      spot(x, y, 3.1, 3.8, "#683440");
      spot(x, y, 2.5, 3.2, cargo >= 4 ? "#ffe559" : "#ff972d");
      spot(x - 0.6, y - 1.4, 1, 1, "#fffde2");
    }
    spot(-3, -h + 4, 5.6, 1.2, "#ffffffa6", -half * 0.5 - 0.14);
    spot(5, -h + 4, 1.1, 1.1, pearl);
    if (!i) {
      for (const sign of [-1, 1]) {
        // One of the paired pits turns out of view in profile.
        if (sign > 0) c.globalAlpha *= (1 - side) ** 2;
        const y = sign * 6.2;
        const size = 5.6 - sign * side;
        spot(17, y, size, size, "#ffeab7");
        spot(17.5, y, size - 1, size - 1, ink);
        spot(19, y - 1.6, 1.7, 1.7, pearl);
      }
      return;
    }

    // Only an internal joint can break. Keep the fatigue mark on the
    // joint so the reserve and the pockets on either side remain visible.
    c.translate(dx, dy);
    c.rotate(half);
    c.beginPath();
    c.moveTo(-1.8, -a);
    c.quadraticCurveTo(5.2, 0, -1.8, a);
    stroke("#061b3fc2", p.hard ? 8 : 4);
    stroke(p.hard ? "#ffac26" : p.soft ? "#efb0ff" : "#a9fef1", p.hard ? 6 : 2);
    if (p.hard) stroke("#fff8c8", 1.7);
    if (p.load) {
      c.globalAlpha *= p.load;
      stroke("#ff472b", 4 + 5 * p.load);
      stroke("#fff0bb", 2.4);
      spot(0, -a + 2, 3 + 4 * p.load, 3 + 4 * p.load, "#ff5038");
      spot(0, -a + 2, 3, 3, pearl);
    }
  }

  // The rims meet at the midpoint between centres, even at a sharp turn.
  // Bisect the incoming and outgoing angles to keep the lumen continuous.
  for (let i = plates.length - 1; i >= 0; i--) {
    const p = plates[i];
    const halfTurn = ((plates[i - 1]?.angle ?? p.angle) - p.angle) / 2;
    const dx = 17.5 * cos(halfTurn),
      dy = 17.5 * sin(halfTurn);
    const h = 17.5 - i * 0.85;
    const tail = i === plates.length - 1;
    const front = i === 0;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.angle + halfTurn);
    if (m.braid) {
      mantle(i, halfTurn, dx, dy);
      c.restore();
      continue;
    }

    c.beginPath();
    c.moveTo(dx + 6, dy);
    c.bezierCurveTo(dx + 4, dy - h, -7, -h * 1.43, -dx - 6, dy - h * 0.5);
    if (tail) c.quadraticCurveTo(-dx - 14, dy, -dx - 5, dy + h * 0.52);
    else c.quadraticCurveTo(-dx + 1, dy, -dx - 5, dy + h * 0.52);
    c.bezierCurveTo(-4, h * 1.38, dx + 3, dy + h, dx + 6, dy);
    c.closePath();
    stroke("#062043ad", 4);
    fill(p.soft ? silk : shell);
    stroke(p.soft ? "#f8d7ffc9" : "#c3fffcc9", 1.9);

    // The hollow channel walls brighten and widen with the shared reserve.
    const start = tail ? -dx + 4 : -dx;
    const end = front ? dx - 3 : dx;
    c.beginPath();
    c.moveTo(start, dy);
    c.quadraticCurveTo(0, -dy, end, dy);
    stroke("#041a3cbf", 12);
    stroke("#a0ecfd85", 9);
    if (charge > 0) {
      c.save();
      c.globalAlpha *= 0.32 + 0.68 * charge;
      stroke(food, 5 + 4 * charge);
      c.restore();
    }
    stroke("#12355cde", 3.2);
    const cargo = m.cargo?.[i] ?? 0;
    for (let k = 0; k < Math.min(cargo, 4); k++) {
      const bx = -9 + 6 * k;
      spot(bx, -dy * 0.25, 3.8, 5.5, "#522738");
      spot(bx, -dy * 0.25, 2.9, 4.4, cargo >= 4 ? "#ffef87" : "#fa9b37");
      spot(bx - 0.5, -dy * 0.25 - 2, 1.25, 1.25, "#ffffe8");
    }

    // Soft pleats, resin and accumulated tensile fatigue belong to this
    // plate's proximal joint, including the first plate after a cut.
    c.save();
    c.translate(dx - (front ? 13 : 3), dy);
    c.rotate(halfTurn);
    const rim = p.hard ? "#ffb33c" : p.soft ? "#db92ff" : "#7af3ef";
    c.beginPath();
    c.moveTo(-5, -h * 0.77);
    c.quadraticCurveTo(4, 0, -5, h * 0.73);
    stroke("#122549cf", p.hard ? 11 : 7);
    stroke(rim, p.hard ? 8 : 4);
    stroke(pearl, 1.35);
    if (p.soft) {
      c.beginPath();
      c.moveTo(-10, -h * 0.78);
      c.quadraticCurveTo(-1, 0, -10, h * 0.75);
      stroke("#eab2ffcf", 2.5);
    }
    if (p.load > 0.05) {
      c.save();
      c.globalAlpha *= p.load;
      spot(-1, 0, 5 + 7 * p.load, 5 + 9 * p.load, "#ff4b4be6");
      spot(-1, 0, 2 + 3 * p.load, 2 + 6 * p.load, "#fff4ca");
      c.restore();
    }
    c.restore();

    spot(-8, -h * 0.75 + dy * 0.45, 6, 1.8, pearl, -0.18 - halfTurn);
    spot(-15, -h * 0.53 + dy * 0.7, 1.6, 1.6, "#fffce0");
    if (front) {
      for (const sign of [-1, 1]) {
        const py = sign * (5.1 + 1.6 * side);
        spot(12, py, 5, 4.4, "#d6fffbfa");
        spot(13, py, 3.9, 3.6, ink);
        spot(14.2, py - 1, 1.3, 1.3, pearl);
      }
      if (flash > 0) {
        c.save();
        c.globalAlpha *= flash;
        spot(19, 0, 9 + 7 * flash, 8 + 3 * flash, food);
        spot(20, -1, 4, 4, pearl);
        c.restore();
      }
    }
    c.restore();
  }
  c.restore();
}
