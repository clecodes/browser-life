import { H, cell, clip } from "../../tidepool/water";
import { open, type Live } from "../kit/page";
import {
  FOODS,
  LEAF,
  lime,
  need,
  quota,
  type Arm,
  type Body,
  type Food,
  type Grit,
  type Mote,
} from "./model";
import { beatOf, lengthOf, paint, GRIT, ORIGIN, css } from "./look";

const words: Record<Food, string> = {
  bloom: "plant bloom",
  scrap: "scraps",
  leaf: "leaves",
  flesh: "other bodies",
};
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0) + "%";
type Speck = Mote | Grit;

function make(seed: number, rule: string, note: (s: string) => void): Live<Body, Speck> {
  const seen = new Set<string>();
  const once = (k: string, text: string) => {
    if (seen.has(k)) return;
    seen.add(k);
    note(text);
  };
  const recent = [0, 0, 0, 0];
  const tank = lime(seed, {
    arm: rule as Arm,
    probe: {
      bite(b, kind, _at, amount, victim) {
        if (kind === "grit") {
          once("grit", "A body swallowed a grain of lime and kept it as bone.");
          return;
        }
        recent[FOODS.indexOf(kind)] += amount;
        if (kind === "leaf") once("leaf", "A body bit a leaf.");
        if (kind === "flesh") once("flesh", "A body bit another body.");
        if (victim?.dead === 2) once("kill", "A body was eaten alive.");
        if (b.gen >= 10) once("g10", "The tenth generation is feeding.");
        if (b.gen >= 100) once("g100", "The hundredth generation is feeding.");
      },
      birth(p, child) {
        once("birth", "A body split in two.");
        if (quota(p) > 0) once("recipe", "A body finished a recipe that calls for bone, and split.");
        if (quota(child) > 0 && quota(p) === 0) once("heavy", "A child inherited a recipe that calls for bone.");
        if (quota(child) === 0 && quota(p) > 0) once("light", "A child of bony parents inherited a recipe with no bone in it.");
      },
      death(b, cause) {
        if (cause === "starved") once("starve", "A body starved.");
        if (b.bone > 0) once("return", "A dead body's bone went back to the water as lime.");
      },
    },
  });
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
        specks = [...tank.motes, ...tank.grit];
        listed = tank.t;
      }
      return specks;
    },
    get bodies() {
      return tank.bodies;
    },
    length: lengthOf,
    beat: beatOf,
    paint,
    bite(b: Body) {
      const since = tank.t - b.lastMeal;
      if (b.lastMeal < 0 || !b.lastFood) return undefined;
      // A bite on another body stays on screen longer and is drawn as a
      // stroke from the eater to where the eaten body was.
      const flesh = b.lastFood.kind === "flesh";
      const shown = flesh ? 36 : 7;
      if (since >= shown) return undefined;
      return {
        at: b.lastFood,
        progress: since / shown,
        colour: css(b.lastFood.kind === "grit" ? GRIT : ORIGIN[b.lastFood.kind], 0.9),
        line: flesh,
      };
    },
    speck(m: Speck) {
      if (m.gone) return undefined;
      if (!("kind" in m)) return { colour: "#f4f0da", r: 2.1, glow: "#ffffff" };
      return m.kind === "bloom"
        ? { colour: "#e1ff97", r: 1.9, glow: "#75fff1" }
        : m.kind === "scrap"
          ? { colour: "#e39a62", r: 1.7, glow: "#ffb37a" }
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
      let bone = 0,
        heavy = 0,
        waiting = 0,
        low = 0,
        gen = 0;
      for (const b of tank.bodies) {
        bone += b.bone;
        if (quota(b) > 0) heavy++;
        if (b.oil >= b.adult) waiting++;
        if (b.y < H / 3) low++;
        gen = Math.max(gen, b.gen);
      }
      const eaten = recent[0] + recent[1] + recent[2] + recent[3];
      return [
        ["Bodies", String(n)],
        ["Latest generation", String(gen)],
        ["Recipe calls for bone", pct(heavy, n)],
        ["Full, waiting for lime", pct(waiting, n)],
        ["Lime held as bone", pct(bone, tank.lime())],
        ["Living near the sand", pct(low, n)],
        ["Eaten lately: bloom", pct(recent[0], eaten)],
        ["scraps", pct(recent[1], eaten)],
        ["leaves", pct(recent[2], eaten)],
        ["other bodies", pct(recent[3], eaten)],
      ];
    },
    describe(b) {
      if (b.dead)
        return {
          title: "",
          what: "",
          lately: "",
          gone: b.dead === 2 ? "It was eaten." : "It starved.",
        };
      const sum = b.ate[0] + b.ate[1] + b.ate[2] + b.ate[3];
      const diet = FOODS.map((f, i) => [words[f], b.ate[i]] as const)
        .filter(([, v]) => v * 5 >= sum && v > 0)
        .sort((a, c) => c[1] - a[1])
        .map(([w, v]) => pct(v, sum) + " " + w);
      const idle = tank.arm === "idle";
      const can = idle
        ? "Here bone does nothing: it can bite leaves and no bodies."
        : b.bone >= LEAF
          ? "It can bite leaves, and bodies that are softer and half its size."
          : b.bone > 0
            ? "It can bite softer bodies half its size, but not yet a leaf."
            : "It can only swallow loose particles.";
      const floor = need(b.adult),
        q = quota(b);
      const state =
        b.oil >= b.adult
          ? "It is full and eats nothing. It is looking for " + (q - b.bone) + " more lime before it can split. "
          : b.oil - floor <= 2
            ? "It starves below " + floor + " oil, and is nearly there. "
            : q > b.bone
              ? "It splits at " + b.adult + " oil and " + q + " bone, and will bite lime when it finds it. "
              : "It splits at " + b.adult + " oil. ";
      return {
        title: "One body · generation " + b.gen,
        what:
          b.oil +
          " oil and " +
          b.bone +
          " bone. " +
          (idle || b.oil > 3 * b.bone ? "It floats. " : "It sinks. ") +
          state +
          can,
        lately:
          (diet.length ? "Made of " + diet.join(", ") + ". " : "Has not eaten yet. ") +
          "Inherited recipe: " +
          (q ? q + " bone" : "no bone") +
          " at an adult size of " +
          b.adult +
          " (bone gene " +
          b.frame +
          "/16), pace " +
          b.pace +
          ".",
      };
    },
  };
}

open<Body, Speck>({
  rules: [
    { id: "lime-3", name: "Some lime", says: "288 grains. Enough bone for some bodies and not for all." },
    { id: "lime-1", name: "A little lime", says: "96 grains. Bone is rare." },
    { id: "lime-9", name: "A lot of lime", says: "864 grains. About as much bone as bodies kept when bone was free." },
    { id: "lime-27", name: "More lime than anyone needs", says: "2,592 grains. Lime no longer holds anybody back." },
    { id: "idle", name: "Bone does nothing", says: "Some lime, but bone neither sinks nor bites. A recipe with bone in it is only a burden." },
    { id: "clone", name: "No variation, no bone", says: "Every child is an exact copy of a boneless founder. Nothing new can appear." },
    { id: "clone-k", name: "No variation, one bony recipe", says: "Every body carries the same recipe with bone in it. Any difference between bodies is luck, not inheritance." },
    { id: "shuffle", name: "No family resemblance", says: "A newborn takes the inherited numbers of a random stranger." },
  ],
  make,
  overlay: {
    name: "Inherited recipe",
    says: "Each body gets a ring coloured by the bone its inherited recipe calls for. Blue calls for none. Yellow to red calls for more and more. This is what was inherited, not what the body holds.",
    // The experiment's two types: a recipe with no bone, and one with some.
    tint: (b) => {
      const q = quota(b);
      return q ? "hsl(" + Math.max(0, 52 - 6 * q) + " 92% 60%)" : "hsl(200 90% 62%)";
    },
  },
});
