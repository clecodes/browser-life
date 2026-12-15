import { H, cell, clip } from "../../tidepool/water";
import { open, type Live } from "../kit/page";
import { FOODS, FOUNDER, PARTICLE, SLIP, feeding, fits, gape, lift, need, width, world, type Arm, type Body, type Food, type Mote, type Probe } from "./model";
import { beatOf, diet, lengthOf, paint, ORIGIN, SPECK, css } from "./look";

const words: Record<Food, string> = { bloom: "plant bloom", scrap: "scraps", light: "light", flesh: "other bodies" };
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0) + "%";
const REST = 10; // ticks to handle one unit swallowed, as in the model
const LINE = PARTICLE * SLIP; // the widest grown mouth that still holds a particle
const leaning = (w: number, toward: string, away: string, neither: string) =>
  w > 0 ? toward + " (" + w + " of 8)" : w < 0 ? away + " (" + -w + " of 8)" : neither;
// The panel's four arms: the world (`inert` is Veer's, plants and no
// light-catching; `both` is plants with bodies that also catch light) and
// the still point of the falling lift in particles' widths (0: a lift of 16
// for every body).
const RULES: Record<string, { arm: Arm; sink: number }> = {
  veer: { arm: "inert", sink: 0 },
  "veer-deep": { arm: "inert", sink: 2 },
  sun: { arm: "both", sink: 0 },
  "sun-deep": { arm: "both", sink: 2 },
};
// The oil a body has itself kept, leaving out its own young, and its way of
// living read from that, as the panel reads it: 1 a hunter, 2 a
// light-catcher, 3 a sipper, 4 mixed, 0 not yet grown or under 8 units kept.
const keptOf = (b: Body) => b.life[0] + b.life[1] + b.life[2] + b.life[3] - b.own;
const way = (b: Body) => {
  const all = keptOf(b);
  if (!b.kids || all < 8) return 0;
  if (5 * (b.life[3] - b.own) >= all) return 1;
  if (5 * b.life[2] > 4 * all) return 2;
  if (5 * (b.life[0] + b.life[1]) > 4 * all) return 3;
  return 4;
};

function make(seed: number, rule: string, note: (s: string) => void): Live<Body, Mote> {
  const seen = new Set<string>();
  const once = (k: string, text: string) => {
    if (seen.has(k)) return;
    seen.add(k);
    note(text);
  };
  const recent = [0, 0, 0, 0];
  // What each body is swallowing, and the last unit it made from light, for the drawing only.
  const held = new Map<number, { size: number; colour: number[]; from: number; until: number }>();
  const caught = new Map<number, { at: { x: number; y: number; z: number }; t: number }>();
  const R = RULES[rule] ?? RULES.veer;
  const probe: Probe = {
      // The tally beside the tank counts what a body kept, not what it swallowed.
      fed: (_b, food, units) => void (recent[food] += units),
      bask(b, at) {
        caught.set(b.id, { at: { x: at.x, y: at.y, z: at.z }, t: tank.t });
        once("light", "A body turned a speck of spent matter into oil, with light.");
      },
      bite(b, kind, _at, amount, victim) {
        if (kind === "scrap") once("scrap", "A body swallowed a scrap.");
        if (victim) {
          once("flesh", "A body swallowed another body whole.");
          if (victim.parent === b.id) once("own", "A parent swallowed its own young.");
          held.set(b.id, { size: width(amount) / Math.max(1, width(b.oil)), colour: diet(victim), from: tank.t, until: tank.t + REST * amount });
        }
        if (b.gen >= 100) once("g100", "The hundredth generation is feeding.");
      },
      birth(p, child) {
        once("birth", "A body divided.");
        if (feeding(child) > LINE && feeding(p) <= LINE) once("large", "A child inherited a gape too wide to hold a particle once it is grown. It will have to swallow bodies.");
        if (R.sink && child.up > 0 && p.up <= 0) once("up", "A child inherited a pull upward, against its own sinking.");
        if (p.kids >= 10) once("ten", "One body has now divided ten times and is still alive.");
        if (feeding(child) < PARTICLE && feeding(p) >= PARTICLE) once("closed", "A child inherited a mouth too narrow to swallow anything." + (tank.state.light ? " It can only live on light." : ""));
        if (!R.sink && child.up < 0 && p.up >= 0) once("down", "A child inherited a pull downward, against its own buoyancy.");
      },
      death(b, cause) {
        held.delete(b.id);
        caught.delete(b.id);
        if (cause === "starved") once("starve", "A body starved.");
      },
  };
  const tank = world(seed, { arm: R.arm, sink: R.sink, probe });
  const S = tank.state;
  // The share of a body's surface that catches light, as the model has it.
  const share = (b: Body) => (S.light ? (16 - (S.cost ? b.mouth : FOUNDER.mouth)) / 16 : 0);
  const stage = {
    get t() {
      return tank.t;
    },
    get sun() {
      return clip(tank.sky().sun / 840, 0, 1);
    },
    flow: (p: { x: number; y: number; z: number }) => tank.field.u[cell(p)],
    get plants() {
      return tank.sites;
    },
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
        { share: share(b), lit: clip(tank.field.light[cell(b)] / 840, 0, 1) },
        h && tank.t < h.until ? { size: h.size, colour: h.colour, left: (h.until - tank.t) / (h.until - h.from) } : undefined,
      );
    },
    bite(b: Body) {
      // A unit made from light: a green ring closing where the speck was.
      const k = caught.get(b.id);
      if (k && tank.t - k.t < 9) return { at: k.at, progress: (tank.t - k.t) / 9, colour: css(ORIGIN.light, 0.9) };
      const since = tank.t - b.lastMeal;
      if (b.lastMeal < 0 || !b.lastFood) return undefined;
      if (b.lastFood.kind === "flesh" || since >= 7) return undefined;
      return { at: b.lastFood, progress: since / 7, colour: css(ORIGIN[b.lastFood.kind], 0.9) };
    },
    speck(m: Mote) {
      if (m.gone) return undefined;
      return m.kind === "bloom"
        ? { colour: "#e1ff97", r: SPECK, glow: "#75fff1" }
        : m.kind === "scrap"
          ? { colour: "#e8a45c", r: SPECK, glow: "#ffb37a" }
          : { colour: "#9fb4ba", r: S.plants ? 1.1 : 1.7 };
    },
  };
  return {
    stage,
    step() {
      tank.step();
      if (tank.t % 960 === 0) for (let i = 0; i < 4; i++) recent[i] >>= 1;
    },
    census() {
      const large = tank.bodies.filter((b) => feeding(b) > LINE);
      let gen = 0,
        oil = 0;
      for (const b of tank.bodies) {
        gen = Math.max(gen, b.gen);
        oil += b.oil;
      }
      const eaten = recent.reduce((a, b) => a + b, 0);
      const loose = tank.motes.reduce((n, m) => n + (m.gone ? 0 : m.oil), 0) + S.sediment + tank.sites.reduce((n, s) => n + s.mass, 0);
      const ways = [0, 0, 0, 0, 0];
      const thirds = [0, 0, 0];
      for (const b of tank.bodies) {
        ways[way(b)]++;
        thirds[3 * b.y >= 2 * H ? 0 : 3 * b.y >= H ? 1 : 2]++;
      }
      const lines: [string, string][] = [
        ["Bodies", String(tank.bodies.length)],
        ["Grown bodies living as hunters (a fifth or more from bodies)", String(ways[1])],
        ["as sippers (four fifths from particles and scraps)", String(ways[3])],
        ["as light-catchers (four fifths from light)", S.light ? String(ways[2]) : "no body catches light here"],
        ["on a mix", String(ways[4])],
        ["Bodies in the top, middle and bottom third of the water", thirds.join(", ")],
        ["Latest generation", String(gen)],
        ["Grown gape too wide for a particle", String(large.length)],
        ["Matter held in bodies", pct(oil, oil + loose)],
        ["Oil made lately: from light", pct(recent[2], eaten)],
      ];
      if (S.plants) lines.push(["from plant bloom", pct(recent[0], eaten)]);
      lines.push(["from scraps", pct(recent[1], eaten)], ["from other bodies", pct(recent[3], eaten)]);
      return lines;
    },
    describe(b) {
      if (b.dead) return { title: "", what: "", lately: "", gone: b.dead === 2 ? "It was swallowed." : "It starved." };
      const sum = b.life.reduce((x, y) => x + y, 0);
      const meals = FOODS.map((f, i) => [words[f], b.life[i]] as const)
        .filter(([, v]) => v * 5 >= sum && v > 0)
        .sort((a, c) => c[1] - a[1])
        .map(([w, v]) => pct(v, sum) + " " + w);
      const g = gape(b.oil, b.mouth);
      const can =
        g < PARTICLE
          ? "Its mouth is too narrow for a scrap. It can swallow nothing."
          : fits(g, PARTICLE)
            ? "It can swallow a scrap" + (g >= width(2) ? ", and a body no wider than " + (g / 16).toFixed(1) + " scraps." : ".")
            : "A scrap slips from its mouth. It can only swallow bodies between " + (g / 16 / SLIP).toFixed(1) + " and " + (g / 16).toFixed(1) + " scraps wide.";
      const floor = need(b);
      const sun = !S.light
        ? "Here no body catches light. "
        : !S.cost
          ? "Here every body catches light with " + pct(16 - FOUNDER.mouth, 16) + " of its surface, whatever its mouth. "
          : "Its mouth is " + b.mouth + " sixteenths of its width, which leaves " + pct(16 - b.mouth, 16) + " of its surface to catch light. ";
      const steering =
        "It inherited how it steers: " +
        [
          leaning(b.food, "toward food", "away from food", "blind to food"),
          leaning(b.small, "toward smaller bodies", "away from smaller bodies", "takes no notice of smaller bodies"),
          leaning(b.large, "toward larger bodies", "away from larger bodies", "takes no notice of larger bodies"),
          leaning(b.up, "upward", "downward", "neither up nor down"),
          b.roam ? "roams (" + b.roam + " of 8)" : "does not roam",
        ].join(", ") +
        ".";
      return {
        title: "One body · generation " + b.gen,
        what:
          b.oil +
          " oil. It is " +
          (width(b.oil) / 16).toFixed(1) +
          " scraps wide with a mouth " +
          (g / 16).toFixed(1) +
          " wide. " +
          (b.oil - floor <= 2 ? "It starves below " + floor + " oil, and is nearly there. " : "It splits at " + b.adult + " oil. ") +
          sun +
          can +
          (R.sink ? (lift(b.oil, R.sink) > 0 ? " At this size it floats up by " + lift(b.oil, R.sink) + " a tick." : lift(b.oil, R.sink) < 0 ? " At this size it sinks by " + -lift(b.oil, R.sink) + " a tick unless it swims." : " At this size it hangs still.") : " Like every body here it floats up by 16 a tick."),
        lately: (meals.length ? "In its own life it has made itself of " + meals.join(", ") + ". " : "It has made nothing yet. ") + steering,
      };
    },
  };
}

open<Body, Mote>({
  rules: [
    { id: "veer", name: "Veer's world", says: "Round 4's tank. Thirty plants shed particles. Small sippers and larger hunters arise in every tank. Every body floats up by the same amount, whatever its size." },
    { id: "veer-deep", name: "Veer's world, lift falls with size", says: "The same tank, but lift comes with a body's skin and weight with its bulk. A newborn hangs still. Anything larger sinks unless it swims, and the larger it is the faster it sinks." },
    { id: "sun", name: "Plants and light", says: "Veer's world, and the part of a body that is not mouth also catches light, turning spent matter in its reach into oil. Spent matter settles, so light is used on the sand." },
    { id: "sun-deep", name: "Plants and light, lift falls with size", says: "Plants, light, and lift that falls as a body grows." },
  ],
  make,
  overlay: {
    name: "Way of living",
    says: "Each grown body gets a ring for how it has lived, read from what it has kept in its own life. Red: a hunter, a fifth or more from other bodies. Amber: a sipper, four fifths from particles and scraps. Green: a light-catcher, four fifths from light. Grey: a mix. No ring: not yet divided.",
    tint: (b) => [undefined, "hsl(8 90% 58%)", "hsl(140 70% 55%)", "hsl(38 95% 58%)", "hsl(0 0% 72%)"][way(b)],
  },
});
