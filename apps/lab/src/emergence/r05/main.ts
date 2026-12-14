import { cell, clip } from "../../tidepool/water";
import { open, type Live } from "../kit/page";
import {
  FOODS,
  FOUNDER,
  PARTICLE,
  SLIP,
  feeding,
  fits,
  gape,
  mouthful,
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
  leaf: "mouthfuls of leaf",
  flesh: "bodies swallowed whole",
  bite: "mouthfuls off living bodies",
};
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0) + "%";
const REST = 10; // ticks to handle one unit swallowed, as in the model
const LINE = PARTICLE * SLIP; // the widest grown mouth that still holds a particle
// ?plant=N is an experimenter's tank: half the founders are given `hold` N
// and inheritance is frozen, to see whether such a line can live at all.
// ?mouth=M gives that half a mouth of M sixteenths of its width (founders: 11).
const plant = Number(new URLSearchParams(location.search).get("plant")) || 0;
const plantMouth = clip(Number(new URLSearchParams(location.search).get("mouth")) || FOUNDER.mouth, 1, 12);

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
    ...(plant
      ? {
          mutate: false,
          founders: [
            { genome: { ...FOUNDER, hold: clip(plant, 1, 8), mouth: plantMouth }, count: 80 },
            { genome: FOUNDER, count: 80 },
          ],
        }
      : {}),
    probe: {
      bite(b, kind, _at, amount, victim) {
        recent[FOODS.indexOf(kind)] += amount;
        if (kind === "bite") once("bite", "A body tore a mouthful from a living body much wider than its mouth.");
        if (kind === "leaf") once("leaf", "A body tore a mouthful from a leaf.");
        if (victim && kind === "flesh") {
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
      hold(_b, on) {
        once("oil" in on ? "hold" : "anchor", "oil" in on ? "A body took hold of another and rode on it." : "A body took hold of a leaf and stayed there.");
      },
      release(b, why) {
        if (why === "let go" && tank.t - b.since > 960) once("long", "A body let go after holding on for more than a day.");
      },
      birth(p, child) {
        once("birth", "A body split in two.");
        if (feeding(child) > LINE && feeding(p) <= LINE) once("large", "A child inherited a mouth too wide to hold a particle once it is grown.");
        if (child.hold > 0 && p.hold === 0 && !plant) once("holder", "A child inherited a tendency to hold on. Nothing says it will pay.");
        if (child.up < 0 && p.up >= 0) once("down", "A child inherited a pull downward, against its own buoyancy.");
      },
      death(b, cause) {
        held.delete(b.id);
        if (cause === "starved") once("starve", "A body starved.");
        if (cause === "drained") once("drained", "A body died of the mouthfuls taken from it.");
      },
    },
  });
  if (plant) note("An experimenter's tank: half the founders were given a hold of " + clip(plant, 1, 8) + " in 8" + (plantMouth !== FOUNDER.mouth ? " and a mouth " + plantMouth + " sixteenths of its width" : "") + ", and nothing inherited can change.");
  // Who holds whom, looked up once a tick for the drawing.
  let at = -1;
  const byId = new Map<number, Body>();
  const host = (b: Body) => {
    if (at !== tank.t) {
      at = tank.t;
      byId.clear();
      for (const m of tank.bodies) byId.set(m.id, m);
    }
    return b.grip === 1 ? byId.get(b.holds) : b.grip === 2 ? tank.sites.find((s) => s.id === b.holds) : undefined;
  };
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
    // Drawing only: the glass keeps the trail and nothing in the tank reads it.
    trail: 36,
    tether: (b: Body) => (b.grip ? host(b) : undefined),
    hash: () => tank.hash(),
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
      // or a mouthful gets the small ring where it was.
      if (b.lastFood.kind === "flesh" || since >= 7) return undefined;
      return { at: b.lastFood, progress: since / 7, colour: css(ORIGIN[b.lastFood.kind], 0.9), line: b.lastFood.kind === "bite" };
    },
    speck(m: Mote) {
      if (m.gone) return undefined;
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
      if (tank.t % 960 === 0) for (let i = 0; i < 5; i++) recent[i] >>= 1;
    },
    census() {
      const small = tank.bodies.filter((b) => feeding(b) <= LINE),
        large = tank.bodies.filter((b) => feeding(b) > LINE);
      const mean = (list: Body[]) => (list.length ? (list.reduce((s, b) => s + b.hold, 0) / list.length).toFixed(1) + " of 8" : "none");
      let gen = 0;
      for (const b of tank.bodies) gen = Math.max(gen, b.gen);
      const eaten = recent.reduce((a, b) => a + b, 0);
      const lines: [string, string][] = [
        ["Bodies", String(tank.bodies.length)],
        ["Latest generation", String(gen)],
        ["Small mouths", String(small.length)],
        ["Mouths that outgrow particles", String(large.length)],
        ["Holding on now", String(tank.bodies.filter((b) => b.grip).length)],
        ["Small mouths: inherited hold", mean(small)],
        ["Large mouths: inherited hold", mean(large)],
        ["Eaten lately: bloom", pct(recent[0], eaten)],
        ["scraps", pct(recent[1], eaten)],
        ["bodies swallowed whole", pct(recent[3], eaten)],
        ["mouthfuls off living bodies", pct(recent[4], eaten)],
      ];
      if (tank.state.leaves) lines.push(["mouthfuls of leaf", pct(recent[2], eaten)]);
      return lines;
    },
    describe(b) {
      if (b.dead)
        return {
          title: "",
          what: "",
          lately: "",
          gone: b.dead === 2 ? "It was swallowed." : b.dead === 3 ? "It died of the mouthfuls taken from it." : "It starved.",
        };
      const sum = b.ate.reduce((x, y) => x + y, 0);
      const meals = FOODS.map((f, i) => [words[f], b.ate[i]] as const)
        .filter(([, v]) => v * 5 >= sum && v > 0)
        .sort((a, c) => c[1] - a[1])
        .map(([w, v]) => pct(v, sum) + " " + w);
      const g = gape(b.oil, b.mouth);
      const can =
        g < PARTICLE
          ? "Its mouth is too narrow for a particle. It can eat nothing."
          : fits(g, PARTICLE)
            ? "It can swallow a particle, and a body no wider than " + (g / 16).toFixed(1) + " particles."
            : "A particle slips from its mouth. It can only swallow things between " + (g / 16 / SLIP).toFixed(1) + " and " + (g / 16).toFixed(1) + " particles wide.";
      const floor = need(b.adult);
      const active = tank.state.bite || tank.state.grips;
      const holding = b.grip
        ? "It is holding on to " + (b.grip === 2 ? "a leaf" : "another body") + " and not swimming. " + (tank.state.bite ? "It has torn " + b.nips + " mouthful" + (b.nips === 1 ? "" : "s") + " from it. " : "It takes nothing from it. ")
        : b.riders
          ? b.riders + (b.riders === 1 ? " body is" : " bodies are") + " holding on to it. "
          : "";
      const tendency = !active
        ? "It inherited a hold of " + b.hold + " in 8, which does nothing in this tank."
        : b.hold === 0
          ? "It never takes hold of anything."
          : "It inherited a hold of " +
            b.hold +
            " in 8: its chance of taking hold of the nearest body in reach, if that one is " +
            (tank.state.line > 1 ? "more than " + ((tank.state.line * g) / 16).toFixed(1) + " particles wide" : "too wide to swallow") +
            (tank.state.grips ? ", and of staying on after each mouthful (" + mouthful(g) + " oil)." : ", for one mouthful (" + mouthful(g) + " oil).");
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
        lately: holding + (meals.length ? "Made lately of " + meals.join(", ") + ". " : "Has not eaten yet. ") + tendency,
      };
    },
  };
}

open<Body, Mote>({
  rules: [
    { id: "cling", name: "Hold and bite", says: "A body can take hold of another more than twice as wide as its mouth, ride on it and tear mouthfuls from it. How readily is inherited, and starts at never." },
    { id: "nip", name: "Bite, never hold", says: "The same chance, but a body takes one mouthful and is never attached. Shows what biting does without holding." },
    { id: "ride", name: "Hold, take nothing", says: "A body can hold on and ride, and never takes a mouthful. Shows what holding does without biting." },
    { id: "shadow", name: "Holding unused", says: "The number is inherited and changes, and does nothing. This is round 4's tank. Shows what chance alone does to the number." },
    { id: "scramble", name: "Holding not handed down", says: "Hold and bite, but a newborn takes its tendency to hold from any living body, not from its parent. No family can become holders." },
    { id: "any", name: "Hold anything too wide", says: "Hold and bite, but anything too wide to swallow can be held, not only bodies twice the mouth. Our line taken out of the way." },
    { id: "weed", name: "Leaves too", says: "Hold and bite, and a leaf can be held and bitten as a wide body can. Plants keep a root that cannot be eaten." },
  ],
  make,
  overlay: {
    name: "Who holds on",
    says: "A violet ring: a body holding on right now, with a line to what it holds. A gold ring: a body being held. Trails are hidden. A hold lasts about a tenth of a day, so watch for a few seconds. Under Holding unused nothing holds and nothing is ringed.",
    // What a body is doing now, not the number it carries: the first version
    // ringed every body by its inherited number, and the visual review found
    // it put the heaviest rings on the bodies that hold least.
    plain: true,
    tint: (b) => (b.grip ? "hsl(285 95% 74%)" : b.riders ? "hsl(44 100% 60%)" : undefined),
  },
});
