import { cell, clip } from "../../tidepool/water";
import { open, type Live } from "../kit/page";
import { FOODS, FOUNDER, PARTICLE, SLIP, feeding, fits, gape, need, width, world, type Arm, type Body, type Food, type Mote } from "./model";
import { beatOf, diet, lengthOf, paint, ORIGIN, SPECK, css } from "./look";

const words: Record<Food, string> = { bloom: "plant bloom", scrap: "scraps", light: "light", flesh: "other bodies" };
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0) + "%";
const REST = 10; // ticks to handle one unit swallowed, as in the model
const LINE = PARTICLE * SLIP; // the widest grown mouth that still holds a particle
const leaning = (w: number, toward: string, away: string, neither: string) =>
  w > 0 ? toward + " (" + w + " of 8)" : w < 0 ? away + " (" + -w + " of 8)" : neither;
// ?mouth=N and ?share=N start every founder with that mouth (sixteenths of
// its width) or that share (sixteenths of the parent a newborn takes),
// whatever the rule chosen. Nothing else changes.
const query = new URLSearchParams(location.search);
const asked = Number(query.get("mouth")) || 0;
const askedShare = Number(query.get("share")) || 0;
// The panel's four arms, and the rule in round 4's world of plants.
const RULES: Record<string, { arm: Arm; bud: boolean; mouth: number; share: number }> = {
  bud: { arm: "bask", bud: true, mouth: FOUNDER.mouth, share: 8 },
  low: { arm: "bask", bud: true, mouth: 6, share: 2 },
  half: { arm: "bask", bud: false, mouth: FOUNDER.mouth, share: 8 },
  narrow: { arm: "bask", bud: false, mouth: 6, share: 8 },
  plants: { arm: "inert", bud: true, mouth: FOUNDER.mouth, share: 8 },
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
  const R = RULES[rule] ?? RULES.bud;
  const start = asked ? clip(asked, 1, 12) : R.mouth;
  const split = askedShare ? clip(askedShare, 1, 8) : R.share;
  const tank = world(seed, {
    arm: R.arm,
    bud: R.bud,
    founders: [{ genome: { ...FOUNDER, mouth: start, share: split, mock: split }, count: 160 }],
    probe: {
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
        if (child.share < p.share) once("less", "A child inherited a smaller share for its own young than its parent gave it.");
        if (child.share > p.share) once("more", "A child inherited a larger share for its own young than its parent gave it.");
        if (child.oil < 4) once("speck", "A newborn of under four units: narrower than any body the even split ever made.");
        if (p.kids >= 10) once("ten", "One body has now divided ten times and is still alive.");
        if (!tank.state.cost) return;
        if (feeding(child) > LINE && feeding(p) <= LINE) once("large", "A child inherited a mouth too wide to hold a particle once it is grown.");
        if (feeding(child) < PARTICLE && feeding(p) >= PARTICLE) once("closed", "A child inherited a mouth too narrow to swallow anything. It can only live on light.");
        if (child.up < 0 && p.up >= 0) once("down", "A child inherited a pull downward, against its own buoyancy.");
      },
      death(b, cause) {
        held.delete(b.id);
        caught.delete(b.id);
        if (cause === "starved") once("starve", "A body starved.");
      },
    },
  });
  if (asked || askedShare) note("An experimenter's tank: every founder starts with a mouth " + start + " sixteenths of its width and gives a newborn " + split + " sixteenths of its oil.");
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
      const closed = tank.bodies.filter((b) => feeding(b) < PARTICLE),
        small = tank.bodies.filter((b) => feeding(b) >= PARTICLE && feeding(b) <= LINE),
        large = tank.bodies.filter((b) => feeding(b) > LINE);
      let gen = 0,
        oil = 0;
      for (const b of tank.bodies) {
        gen = Math.max(gen, b.gen);
        oil += b.oil;
      }
      const eaten = recent.reduce((a, b) => a + b, 0);
      const loose = tank.motes.reduce((n, m) => n + (m.gone ? 0 : m.oil), 0) + S.sediment + tank.sites.reduce((n, s) => n + s.mass, 0);
      const shares = tank.bodies.map((b) => b.share).sort((a, b) => a - b);
      const lines: [string, string][] = [
        ["Bodies", String(tank.bodies.length)],
        ["Bodies under four units", String(tank.bodies.filter((b) => b.oil < 4).length)],
        ["A newborn's share of its parent: lowest, middle, highest", shares.length ? [shares[0], shares[shares.length >> 1], shares[shares.length - 1]].map((v) => v + "/16").join(", ") : "none"],
        ["Latest generation", String(gen)],
        ["Grown mouth too narrow to eat anything", String(closed.length)],
        ["Grown mouth that takes scraps", String(small.length)],
        ["Grown mouth that takes only bodies", String(large.length)],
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
          can,
        lately: (meals.length ? "In its own life it has made itself of " + meals.join(", ") + ". " : "It has made nothing yet. ") + steering,
      };
    },
  };
}

open<Body, Mote>({
  rules: [
    { id: "bud", name: "The split is inherited", says: "Bask, with one thing changed: what part of its oil a parent gives a newborn is an inherited number, from a sixteenth to a half. Founders give half, as every body did before." },
    { id: "low", name: "Small young, narrow mouths", says: "The same, from founders that give a newborn an eighth and whose mouths are too narrow to swallow anything, their own young included." },
    { id: "half", name: "Always in halves", says: "The world before this one: every body divides into two equal halves." },
    { id: "narrow", name: "Halves, narrow mouths", says: "Always in halves, from founders with the narrow mouth. The comparison for small young." },
    { id: "plants", name: "With plants", says: "The split is inherited, in the older world where thirty plants make the food and no body catches light." },
  ],
  make,
  overlay: {
    name: "Share given to young",
    says: "Each body gets a ring coloured by the share of its oil it gives a newborn. Blue: a sixteenth, so its young are specks. White: a quarter. Orange: a half, the even split every founder of the first rule has.",
    tint: (b) => {
      const k = (b.share - 1) / 7; // 0 a sixteenth, 1 a half
      return k < 0.5 ? "hsl(205 90% " + (52 + k * 86) + "%)" : "hsl(28 95% " + (95 - (k - 0.5) * 80) + "%)";
    },
  },
});
