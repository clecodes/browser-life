import { cell, clip } from "../../tidepool/water";
import { open, type Live } from "../kit/page";
import {
  FOODS,
  PARTICLE,
  SLIP,
  STEERING,
  feeding,
  fits,
  gape,
  need,
  width,
  world,
  type Arm,
  type Body,
  type Food,
  type Mote,
} from "./model";
import { beatOf, diet, lengthOf, paint, ORIGIN, SPECK, css } from "./look";

const words: Record<Food, string> = {
  bloom: "plant bloom",
  scrap: "scraps",
  leaf: "leaves",
  flesh: "other bodies",
  remains: "remains of meals",
};
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0) + "%";
const signed = (x: number) => (x > 0 ? "+" : "") + x.toFixed(1);
const REST = 10; // ticks to handle one unit swallowed, as in the model
const LINE = PARTICLE * SLIP; // the widest grown mouth that still holds a particle
// How a weight reads in words.
const leaning = (w: number, toward: string, away: string, neither: string) =>
  w > 0 ? toward + " (" + w + " of 8)" : w < 0 ? away + " (" + -w + " of 8)" : neither;

// The arm of the tank on screen, for the overlay.
let onScreen: Arm = "veer";

function make(seed: number, rule: string, note: (s: string) => void): Live<Body, Mote> {
  const seen = new Set<string>();
  const once = (k: string, text: string) => {
    if (seen.has(k)) return;
    seen.add(k);
    note(text);
  };
  const recent = [0, 0, 0, 0, 0];
  // What each body is swallowing, for the drawing only.
  const held = new Map<number, { size: number; colour: number[]; from: number; until: number }>();
  const tank = world(seed, {
    arm: rule as Arm,
    probe: {
      bite(b, kind, _at, amount, victim) {
        recent[FOODS.indexOf(kind)] += amount;
        if (kind === "remains") once("remains", "A body swallowed what another left of its meal.");
        if (victim) {
          once("flesh", "A body swallowed another body whole.");
          held.set(b.id, {
            size: width(amount) / Math.max(1, width(b.oil)),
            colour: diet(victim),
            from: tank.t,
            until: tank.t + REST * amount,
          });
        }
        if (b.gen >= 100) once("g100", "The hundredth generation is feeding.");
      },
      birth(p, child) {
        once("birth", "A body split in two.");
        if (feeding(child) > LINE && feeding(p) <= LINE)
          once("large", "A child inherited a mouth too wide to hold a particle once it is grown.");
        // Weights are only steered by where the rule says so.
        if (STEERING[tank.arm] !== "own") return;
        if (child.large < 0 && p.large >= 0) once("flee", "A child inherited a pull away from larger bodies. Nothing says it will pay.");
        if (child.small > 0 && p.small <= 0)
          once("seek", tank.arm === "plain" ? "A child inherited a pull toward other bodies." : "A child inherited a pull toward smaller bodies.");
        if (child.up < 0 && p.up >= 0) once("down", "A child inherited a pull downward, against its own buoyancy.");
      },
      death(b, cause) {
        held.delete(b.id);
        if (cause === "starved") once("starve", "A body starved.");
      },
    },
  });
  const own = STEERING[tank.arm] === "own";
  onScreen = tank.arm;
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
      return tank.motes;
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
      if (b.lastMeal < 0 || !b.lastFood) return undefined;
      // A swallowed body is drawn at the eater's mouth, so only a particle
      // gets the small ring where it was.
      if (b.lastFood.kind === "flesh" || since >= 7) return undefined;
      return { at: b.lastFood, progress: since / 7, colour: css(ORIGIN[b.lastFood.kind], 0.9) };
    },
    speck(m: Mote) {
      if (m.gone) return undefined;
      // Drawn to the bodies' scale. Remains are as wide as their matter makes them.
      return m.kind === "bloom"
        ? { colour: "#e1ff97", r: SPECK, glow: "#75fff1" }
        : m.kind === "scrap"
          ? m.oil > 1
            ? { colour: "#c484de", r: SPECK * Math.cbrt(m.oil), glow: "#e0b0ff" }
            : { colour: "#e39a62", r: SPECK, glow: "#ffb37a" }
          : { colour: "#8fa3a8", r: 1.1 };
    },
  };
  return {
    stage,
    step() {
      tank.step();
      if (tank.t % 960 === 0) for (let i = 0; i < 5; i++) recent[i] >>= 1;
    },
    census() {
      const small = tank.bodies.filter((b) => feeding(b) <= LINE),
        large = tank.bodies.filter((b) => feeding(b) > LINE);
      const avg = (list: Body[], k: "food" | "small" | "large" | "up") => (list.length ? signed(list.reduce((s, b) => s + b[k], 0) / list.length) : "none");
      let gen = 0;
      for (const b of tank.bodies) gen = Math.max(gen, b.gen);
      const eaten = recent.reduce((a, b) => a + b, 0);
      const lines: [string, string][] = [
        ["Bodies", String(tank.bodies.length)],
        ["Latest generation", String(gen)],
        ["Small mouths", String(small.length)],
        ["Mouths that outgrow particles", String(large.length)],
      ];
      if (tank.arm === "plain")
        lines.push(["Small mouths: pull toward other bodies", avg(small, "small")], ["Large mouths: pull toward other bodies", avg(large, "small")]);
      else if (tank.arm !== "gape" && tank.arm !== "remains")
        lines.push(["Small mouths: pull toward larger bodies", avg(small, "large")], ["Large mouths: pull toward smaller bodies", avg(large, "small")]);
      if (tank.arm !== "gape" && tank.arm !== "remains") lines.push(["Small mouths: pull upward", avg(small, "up")], ["Large mouths: pull upward", avg(large, "up")]);
      lines.push(["Eaten lately: bloom", pct(recent[0], eaten)], ["scraps", pct(recent[1], eaten)], ["other bodies", pct(recent[3], eaten)]);
      if (tank.state.pellets) lines.push(["remains of meals", pct(recent[4], eaten)]);
      return lines;
    },
    describe(b) {
      if (b.dead)
        return {
          title: "",
          what: "",
          lately: "",
          gone: b.dead === 2 ? "It was swallowed." : "It starved.",
        };
      const sum = b.ate.reduce((x, y) => x + y, 0);
      const meals = FOODS.map((f, i) => [words[f], b.ate[i]] as const)
        .filter(([, v]) => v * 5 >= sum && v > 0)
        .sort((a, c) => c[1] - a[1])
        .map(([w, v]) => pct(v, sum) + " " + w);
      const g = gape(b.oil, b.mouth);
      const sips = fits(g, PARTICLE);
      const can =
        g < PARTICLE
          ? "Its mouth is too narrow for a particle. It can eat nothing."
          : sips
            ? "It can swallow a particle" + (tank.state.prey && g >= width(need(8)) ? ", and a body no wider than " + (g / 16).toFixed(1) + " particles." : ".")
            : tank.state.prey
              ? "A particle slips from its mouth. It can only swallow things between " + (g / 16 / SLIP).toFixed(1) + " and " + (g / 16).toFixed(1) + " particles wide."
              : "A particle slips from its mouth, and here no body is ever food. It can eat nothing until it shrinks.";
      const floor = need(b.adult);
      const steering = !own
        ? tank.arm === "shadow"
          ? "It steers as the founders did, whatever it inherited."
          : "It steers by our rule: toward the nearest thing it can swallow, else toward the smell of particles, else it wanders."
        : "It inherited how it steers: " +
          [
            leaning(b.food, "toward food", "away from food", "blind to food"),
            tank.arm === "plain"
              ? leaning(b.small, "toward other bodies", "away from other bodies", "takes no notice of other bodies")
              : leaning(b.small, "toward smaller bodies", "away from smaller bodies", "takes no notice of smaller bodies"),
            tank.arm === "plain" ? "" : leaning(b.large, "toward larger bodies", "away from larger bodies", "takes no notice of larger bodies"),
            leaning(b.up, "upward", "downward", "neither up nor down"),
            b.roam ? "roams (" + b.roam + " of 8)" : "does not roam",
          ]
            .filter(Boolean)
            .join(", ") +
          ".";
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
        lately: (meals.length ? "Made of " + meals.join(", ") + ". " : "Has not eaten yet. ") + steering,
      };
    },
  };
}

open<Body, Mote>({
  rules: [
    { id: "veer", name: "Inherited steering", says: "Each body inherits how hard it swims toward or away from food, smaller bodies, larger bodies and up. Nobody is told to hunt or to flee." },
    { id: "plain", name: "No sense of size", says: "The same, but a body cannot tell a larger body from a smaller one. It has one pull for all of them." },
    { id: "shadow", name: "Steering unused", says: "The weights are inherited and change, but every body steers as the founders did. Shows what chance alone does to the weights." },
    { id: "scramble", name: "Steering not handed down", says: "A newborn takes its steering from any living body, not from its parent. Hunters and prey cannot come to steer differently." },
    { id: "no-prey", name: "Nobody is food", says: "Inherited steering, but no body can be swallowed. Shows what steering does with no hunting." },
    { id: "gape", name: "Our steering rule", says: "Round 3's world: every body steers toward the nearest thing it can swallow, by a rule we wrote." },
    { id: "remains", name: "Remains", says: "Round 3's world, except that what passes through a mouth leaves as one particle, as big as its matter makes it. Food sizes nobody chose." },
  ],
  make,
  overlay: {
    name: "Flee or follow",
    says: "Each body gets a ring coloured by its inherited pull on larger bodies. Blue: it swims away from them. White: it takes no notice. Orange: it swims toward them. Where a body cannot tell sizes apart, the ring shows its pull on all other bodies. Under our steering rule and under Steering unused, the ring shows a number nothing reads.",
    tint: (b) => {
      const w = onScreen === "plain" ? b.small : b.large;
      return w < 0 ? "hsl(205 90% " + (78 + w * 3) + "%)" : w > 0 ? "hsl(28 95% " + (78 - w * 3) + "%)" : "hsl(0 0% 92%)";
    },
  },
});
