import { cell, clip } from "../../tidepool/water";
import { open, type Live } from "../kit/page";
import {
  FOODS,
  PARTICLE,
  feeding,
  fits,
  gape,
  need,
  width,
  world,
  type Arm,
  type Body,
  type Food,
  type Grit,
  type Mote,
} from "./model";
import { beatOf, lengthOf, paint, tint, ORIGIN, SPECK, css } from "./look";

const words: Record<Food, string> = {
  bloom: "plant bloom",
  scrap: "scraps",
  leaf: "leaves",
  flesh: "other bodies",
};
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0) + "%";
type Speck = Mote | Grit;
const REST = 10; // ticks to handle one unit swallowed, as in the model
// The slip ratio of the tank on screen, for the overlay. 2 where nothing slips.
let onScreen = 2;

function make(seed: number, rule: string, note: (s: string) => void): Live<Body, Speck> {
  const seen = new Set<string>();
  const once = (k: string, text: string) => {
    if (seen.has(k)) return;
    seen.add(k);
    note(text);
  };
  const recent = [0, 0, 0, 0];
  // What each body is swallowing, for the drawing only.
  const held = new Map<number, { size: number; colour: number[]; from: number; until: number }>();
  const tank = world(seed, {
    arm: rule as Arm,
    probe: {
      bite(b, kind, _at, amount, victim) {
        if (kind === "grit") return;
        recent[FOODS.indexOf(kind)] += amount;
        if (victim) {
          once("flesh", "A body swallowed another body whole.");
          held.set(b.id, {
            size: width(amount) / Math.max(1, width(b.oil)),
            colour: tint(victim),
            from: tank.t,
            until: tank.t + REST * amount,
          });
        }
        if (b.gen >= 10) once("g10", "The tenth generation is feeding.");
        if (b.gen >= 100) once("g100", "The hundredth generation is feeding.");
      },
      birth(p, child) {
        once("birth", "A body split in two.");
        const line = PARTICLE * (tank.state.slip || 2);
        if (feeding(child) > line && feeding(p) <= line)
          once(
            "gulper",
            tank.state.slip
              ? "A child inherited a mouth too wide to hold a particle once it is grown."
              : "A child inherited a mouth wider than two particles. Under this rule it can still sip.",
          );
        if (feeding(child) <= line && feeding(p) > line)
          once(
            "sipper",
            tank.state.slip
              ? "A child of wide-mouthed parents inherited a mouth that can still hold a particle when grown."
              : "A child of wide-mouthed parents inherited a mouth no wider than two particles.",
          );
      },
      death(b, cause) {
        held.delete(b.id);
        if (cause === "starved") once("starve", "A body starved.");
      },
    },
  });
  const slip = tank.state.slip;
  const line = PARTICLE * (slip || 2);
  onScreen = slip || 2;
  // Particles and grit are drawn alike. The list is rebuilt once a tick.
  let specks: Speck[] = [],
    listed = -1;
  const stage = {
    get t() {
      return tank.t;
    },
    get sun() {
      return clip(tank.sky().sun / 840, 0, 1);
    },
    flow: (p: { x: number; y: number; z: number }) => tank.field.u[cell(p)],
    plants: tank.sites,
    get motes() {
      if (listed !== tank.t) {
        specks = tank.motes;
        listed = tank.t;
      }
      return specks;
    },
    get bodies() {
      return tank.bodies;
    },
    length: lengthOf,
    beat: beatOf,
    paint(c: CanvasRenderingContext2D, b: Body, phase: number, bite: number) {
      const h = held.get(b.id);
      if (h && tank.t >= h.until) held.delete(b.id);
      paint(
        c,
        b,
        phase,
        bite,
        h && tank.t < h.until
          ? { size: h.size, colour: h.colour, left: (h.until - tank.t) / (h.until - h.from) }
          : undefined,
      );
    },
    bite(b: Body) {
      const since = tank.t - b.lastMeal;
      if (b.lastMeal < 0 || !b.lastFood || b.lastFood.kind === "grit") return undefined;
      // A swallowed body is drawn at the eater's mouth, so only a particle
      // gets the small ring where it was.
      if (b.lastFood.kind === "flesh" || since >= 7) return undefined;
      return { at: b.lastFood, progress: since / 7, colour: css(ORIGIN[b.lastFood.kind], 0.9) };
    },
    speck(m: Speck) {
      if (m.gone) return undefined;
      if (!("kind" in m)) return undefined;
      // Bloom and scraps are one width, and are drawn to the bodies' scale.
      return m.kind === "bloom"
        ? { colour: "#e1ff97", r: SPECK, glow: "#75fff1" }
        : m.kind === "scrap"
          ? { colour: "#e39a62", r: SPECK, glow: "#ffb37a" }
          : { colour: "#8fa3a8", r: 1.1 };
    },
  };
  return {
    stage,
    step() {
      tank.step();
      if (tank.t % 960 === 0) for (let i = 0; i < 4; i++) recent[i] >>= 1;
    },
    census() {
      const n = tank.bodies.length;
      let gulpers = 0,
        clear = 0,
        gen = 0,
        size = 0,
        share = 0;
      for (const b of tank.bodies) {
        const f = feeding(b);
        if (f > line) gulpers++;
        if (4 * f > 5 * line) clear++;
        size += b.adult;
        share += b.mouth;
        gen = Math.max(gen, b.gen);
      }
      const eaten = recent[0] + recent[1] + recent[2] + recent[3];
      return [
        ["Bodies", String(n)],
        ["Latest generation", String(gen)],
        ["Mouths that outgrow particles", pct(gulpers, n)],
        ["of them, well past the line", pct(clear, gulpers)],
        ["Average adult size", n ? (size / n).toFixed(1) + " oil" : "none"],
        ["Average mouth, of body width", n ? pct(share / n, 16) : "none"],
        ["Eaten lately: bloom", pct(recent[0], eaten)],
        ["scraps", pct(recent[1], eaten)],
        ["other bodies", pct(recent[3], eaten)],
      ];
    },
    describe(b) {
      if (b.dead)
        return {
          title: "",
          what: "",
          lately: "",
          gone: b.dead === 2 ? "It was swallowed." : "It starved.",
        };
      const sum = b.ate[0] + b.ate[1] + b.ate[2] + b.ate[3];
      const diet = FOODS.map((f, i) => [words[f], b.ate[i]] as const)
        .filter(([, v]) => v * 5 >= sum && v > 0)
        .sort((a, c) => c[1] - a[1])
        .map(([w, v]) => pct(v, sum) + " " + w);
      const g = gape(b.oil, b.mouth);
      const sips = fits(g, PARTICLE, slip);
      const can = !tank.state.prey
        ? sips
          ? "It can swallow a particle. Here no body is ever food."
          : g < PARTICLE
            ? "Its mouth is too narrow for a particle. It can eat nothing."
            : "A particle slips from its mouth, and here no body is ever food. It can eat nothing until it shrinks."
        : g < PARTICLE
          ? "Its mouth is too narrow for a particle or a body. It can eat nothing."
          : sips
            ? "It can swallow a particle" +
              (g >= width(need(8)) ? ", and a body no wider than " + (g / 16).toFixed(1) + " particles." : ".")
            : "A particle slips from its mouth. It can only swallow bodies between " +
              (g / 16 / (slip || 1)).toFixed(1) +
              " and " +
              (g / 16).toFixed(1) +
              " particles wide.";
      const floor = need(b.adult);
      const f = feeding(b);
      return {
        title: "One body · generation " + b.gen,
        what:
          b.oil +
          " oil. It is " +
          (width(b.oil) / 16).toFixed(1) +
          " particles wide with a mouth " +
          (g / 16).toFixed(1) +
          " wide. " +
          (b.oil - floor <= 2 ? "It starves below " + floor + " oil, and is nearly there. " : "It splits at " + b.adult + " oil. ") +
          can,
        lately:
          (diet.length ? "Made of " + diet.join(", ") + ". " : "Has not eaten yet. ") +
          "Inherited: adult size " +
          b.adult +
          ", mouth " +
          b.mouth +
          "/16 of its width, pace " +
          b.pace +
          ". Grown, its mouth is " +
          (f / 16).toFixed(1) +
          " particles wide" +
          (f > line ? ", too wide for a particle." : ", narrow enough to sip all its life."),
      };
    },
  };
}

open<Body, Speck>({
  rules: [
    { id: "gape", name: "Fit and slip", says: "A mouth swallows whole what fits it, and loses anything less than half its width. A big mouth cannot sip." },
    { id: "no-slip", name: "Fit only", says: "A mouth swallows anything no wider than itself. Nothing slips, so a big mouth can still sip." },
    { id: "no-prey", name: "Nobody is food", says: "Fit and slip for particles, but no body can be swallowed. Shows what mouths do with no hunting." },
    { id: "slip-3", name: "A wider window", says: "A mouth loses only what is less than a third of its width." },
    { id: "clone", name: "No variation", says: "Every child is an exact copy of the founder. Nothing new can appear." },
  ],
  make,
  overlay: {
    name: "Inherited mouth",
    says: "Each body gets a ring coloured by how wide its mouth will be when grown. Blue: narrow enough to hold a particle when grown. Yellow: a little too wide. Red: far too wide. Where a mouth loses what is too small for it, a grown yellow or red body can take no particle: it swallows bodies or starves, and where nobody is food it starves. Under Fit only they can still sip, and the colours only compare widths.",
    tint: (b) => {
      // The line is the widest mouth that still holds a particle.
      const line = PARTICLE * onScreen;
      const f = feeding(b);
      return f <= line ? "hsl(200 90% 62%)" : 4 * f <= 5 * line ? "hsl(50 95% 60%)" : "hsl(6 92% 62%)";
    },
  },
});
