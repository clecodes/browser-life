import { H, cell, clip } from "../../tidepool/water";
import { open, type Live } from "../kit/page";
import {
  ballast,
  FOODS,
  LEAF,
  need,
  type Arm,
  type Body,
  type Food,
  type Mote,
} from "./model";
import { beatOf, lengthOf, paint, ORIGIN, css } from "./look";

const words: Record<Food, string> = {
  bloom: "plant bloom",
  scrap: "scraps",
  leaf: "leaves",
  flesh: "other bodies",
};
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0) + "%";

function make(seed: number, rule: string, note: (s: string) => void): Live<Body, Mote> {
  const seen = new Set<string>();
  const once = (k: string, text: string) => {
    if (seen.has(k)) return;
    seen.add(k);
    note(text);
  };
  const recent = [0, 0, 0, 0];
  const tank = ballast(seed, {
    arm: rule as Arm,
    probe: {
      bite(b, kind, _at, amount, victim) {
        recent[FOODS.indexOf(kind)] += amount;
        if (kind === "leaf") once("leaf", "A body bit a leaf.");
        if (kind === "flesh") once("flesh", "A body bit another body.");
        if (victim?.dead === 2) once("kill", "A body was eaten alive.");
        if (b.gen >= 10) once("g10", "The tenth generation is feeding.");
        if (b.gen >= 100) once("g100", "The hundredth generation is feeding.");
      },
      birth(_p, child) {
        once("birth", "A body split in two.");
        if (child.bone > 0) once("born-bone", "A body was born with bone.");
      },
      death(_b, cause) {
        if (cause === "starved") once("starve", "A body starved.");
      },
    },
  });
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
    paint,
    bite(b: Body) {
      const since = tank.t - b.lastMeal;
      if (b.lastMeal < 0 || since >= 7 || !b.lastFood) return undefined;
      return {
        at: b.lastFood,
        progress: since / 7,
        colour: css(ORIGIN[b.lastFood.kind], 0.9),
      };
    },
    speck(m: Mote) {
      if (m.gone) return undefined;
      return m.kind === "bloom"
        ? { colour: "#e1ff97", r: 1.9, glow: "#75fff1" }
        : m.kind === "scrap"
          ? { colour: "#e39a62", r: 1.7, glow: "#ffb37a" }
          : { colour: "#8fa3a8", r: 1.1 };
    },
  };
  let boned = false;
  return {
    stage,
    step() {
      tank.step();
      if (!boned && tank.t % 16 === 0 && tank.bodies.some((b) => b.bone > 0)) {
        boned = true;
        once("bone", "A body kept its first bone.");
      }
      if (tank.t % 960 === 0) for (let i = 0; i < 4; i++) recent[i] >>= 1;
    },
    census() {
      const n = tank.bodies.length;
      let bone = 0,
        mass = 0,
        low = 0,
        gen = 0;
      for (const b of tank.bodies) {
        bone += b.bone;
        mass += b.oil + b.bone;
        if (b.y < H / 3) low++;
        gen = Math.max(gen, b.gen);
      }
      const eaten = recent[0] + recent[1] + recent[2] + recent[3];
      return [
        ["Bodies", String(n)],
        ["Latest generation", String(gen)],
        ["Bone in a body", pct(bone, mass)],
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
      const mass = b.oil + b.bone;
      const sum = b.ate[0] + b.ate[1] + b.ate[2] + b.ate[3];
      const diet = FOODS.map((f, i) => [words[f], b.ate[i]] as const)
        .filter(([, v]) => v * 5 >= sum && v > 0)
        .sort((a, c) => c[1] - a[1])
        .map(([w, v]) => pct(v, sum) + " " + w);
      const can =
        b.bone >= LEAF
          ? "It can bite leaves, and bodies that are softer and half its size."
          : b.bone > 0
            ? "It can bite softer bodies half its size, but not yet a leaf."
            : "It can only swallow loose particles.";
      const floor = need(b.adult);
      return {
        title: "One body · generation " + b.gen,
        what:
          b.oil +
          " oil and " +
          b.bone +
          " bone (" +
          pct(b.bone, mass) +
          " bone). " +
          (b.oil > 3 * b.bone ? "It floats. " : "It sinks. ") +
          "It starves below " +
          floor +
          " oil" +
          (b.oil - floor <= 2 ? ", and is nearly there. " : " and splits at " + b.adult + ". ") +
          can,
        lately:
          (diet.length ? "Made of " + diet.join(", ") + ". " : "Has not eaten yet. ") +
          "Inherited: bone up to " +
          b.frame +
          "/16 of its oil, adult size " +
          b.adult +
          ", pace " +
          b.pace +
          ".",
      };
    },
  };
}

open<Body, Mote>({
  rules: [
    { id: "evolve", name: "As designed", says: "Children copy their parent, with an occasional small change." },
    { id: "clone", name: "No variation", says: "Every child is an exact copy. Nothing new can appear." },
    { id: "standing", name: "Variety from the start", says: "Founders differ at random, and children are exact copies. Only sorting is possible." },
    { id: "shuffle", name: "No family resemblance", says: "A newborn takes the inherited numbers of a random stranger." },
    { id: "weightless", name: "Bone weighs nothing", says: "Bone still bites, but no longer makes a body sink." },
    { id: "ungated", name: "Bone does not bite", says: "Anyone may eat leaves and nobody may eat bodies. Bone only sinks." },
    { id: "free", name: "Bone does nothing", says: "Bone neither sinks nor bites." },
    { id: "stirred", name: "Stirred water", says: "Drifting food is thrown to a new place every few moments, so no layer of water is richer than another." },
  ],
  make,
  overlay: {
    name: "Inherited type",
    says: "Rings are coloured by what a body inherited: its bone share and adult size. The same colour means nearly the same inheritance.",
    // The same fixed bins the experiment uses to group bodies by inheritance.
    tint: (b) =>
      "hsl(" +
      (((b.frame >> 1) * 67 + (b.adult < 16 ? 0 : b.adult < 24 ? 1 : b.adult < 32 ? 2 : b.adult < 48 ? 3 : b.adult < 64 ? 4 : b.adult < 96 ? 5 : 6) * 151) % 360) +
      " 85% 62%)",
  },
});
