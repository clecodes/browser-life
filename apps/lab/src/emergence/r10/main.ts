import { H, cell, clip } from "../../tidepool/water";
import { open, type Live } from "../kit/page";
import type { Near } from "../kit/scene";
import { FOODS, FOUNDER, PARTICLE, SLIP, fits, gape, need, width, type Body, type Food, type Mote, type Probe } from "./model";
import { eatsKin, way } from "./ways";
import { ARMS, tankOf } from "./arms";
// One tank more, added after the ten rounds: the mirror arm. It has its own
// file so that round 10's four arms stay as its panel ran them.
import { ARMS as MIRROR, tankOf as mirrorTank } from "../n01/arms";
// And one after it: the mouth and the dividing size free, nothing else.
import { ARMS as PAIR, tankOf as pairTank } from "../n02/arms";
import { beatOf, lengthOf, paint, swallowing, ORIGIN, SPECK, css } from "./look";
import { chart, type Day } from "./history";

const words: Record<Food, string> = { bloom: "particles from the plants", scrap: "scraps", light: "light", flesh: "other bodies" };
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0) + "%";
const REST = 10; // ticks to handle one unit swallowed, as in the model
const DAY = 960;
const leaning = (w: number, toward: string, away: string, neither: string) =>
  w > 0 ? toward + " (" + w + " of 8)" : w < 0 ? away + " (" + -w + " of 8)" : neither;
const mid = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s[s.length >> 1];
};

function make(seed: number, rule: string, note: (s: string) => void): Live<Body, Mote> {
  const seen = new Set<string>();
  const once = (k: string, text: string) => {
    if (seen.has(k)) return;
    seen.add(k);
    note(text);
  };
  const recent = [0, 0, 0, 0];
  // What each body is swallowing, for the drawing only.
  // `prey` is the swallowed body as it was when it was taken (the rules
  // empty it on that tick, so its oil is put back in the copy), and `at`
  // is where it was then.
  // `side` and `facing` are settled on the first frame it is drawn and kept,
  // so the drawn path does not change sides as the eater moves on.
  const held = new Map<number, { prey: Body; at: { x: number; y: number; z: number }; from: number; until: number; side: number; facing: number }>();
  const arm = rule === "mirror" || rule === "pair" || rule in ARMS ? rule : "narrow";
  const R = arm === "mirror" ? MIRROR[arm] : arm === "pair" ? PAIR[arm] : ARMS[arm];
  const probe: Probe = {
    // The tally beside the tank counts what a body kept, not what it swallowed.
    fed: (_b, food, units) => void (recent[food] += units),
    bite(b, kind, _at, amount, victim) {
      if (kind === "scrap") once("scrap", "A body swallowed a scrap.");
      if (victim) {
        if (victim.parent === b.id) once("own", "A parent swallowed its own young.");
        else once("flesh", "A body swallowed another body whole.");
        held.set(b.id, { prey: { ...victim, oil: amount }, at: { x: victim.x, y: victim.y, z: victim.z }, from: tank.t, until: tank.t + REST * amount, side: 0, facing: 0 });
      }
      if (b.gen >= 100) once("g100", "The hundredth generation is feeding.");
    },
    birth(p, child) {
      once("birth", "A body divided.");
      if (eatsKin(child) && !eatsKin(p)) once("kin", "A child was born whose inherited mouth and adult size would let it swallow its own kind. Its parent's would not.");
      if (p.kids >= 10) once("ten", "One body has now divided ten times and is still alive.");
      if (child.up < 0 && p.up >= 0) once("down", "A child inherited a pull downward, against its own buoyancy.");
    },
    death(b, cause) {
      held.delete(b.id);
      if (cause === "starved") once("starve", "A body starved.");
    },
  };
  const tank = (arm === "mirror" ? mirrorTank : arm === "pair" ? pairTank : tankOf)(seed, arm, probe);
  const S = tank.state;
  // The tank's own record, one row a day, for the chart beside it.
  const days: Day[] = [];
  let tenAt = 0;
  const count = () => {
    const ways = [0, 0, 0, 0, 0];
    for (const b of tank.bodies) ways[way(b)]++;
    return ways;
  };
  const draw = chart(document.getElementById("history"));
  draw(days, 0);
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
    paint(c: CanvasRenderingContext2D, b: Body, phase: number, bite: number, near?: Near) {
      const h = held.get(b.id);
      if (h && tank.t >= h.until) held.delete(b.id);
      const busy = h && tank.t < h.until ? h : undefined;
      // The mouth stays open while a swallowed body is still going in.
      paint(c, b, phase, busy ? 1 : bite, { share: 0, lit: 0 });
      if (!busy) return;
      const since = tank.t - busy.from + (near?.frac ?? 0);
      const from = near?.local(busy.at);
      // Which way it was heading, as seen in the eater's box.
      if (near && from && !busy.side) {
        busy.side = from.y < 0 ? -1 : 1;
        busy.facing = Math.sign(near.local({ ...busy.at, x: busy.at.x + (busy.prey.vx || 1) }).x - from.x) || 1;
      }
      swallowing(c, b, busy.prey, from && { ...from, side: busy.side || 1, facing: busy.facing || -1 }, since, busy.until - busy.from, phase + busy.prey.id);
    },
    bite(b: Body) {
      const since = tank.t - b.lastMeal;
      if (b.lastMeal < 0 || !b.lastFood) return undefined;
      if (b.lastFood.kind === "flesh" || since >= 7) return undefined;
      return { at: b.lastFood, progress: since / 7, colour: css(ORIGIN[b.lastFood.kind], 0.9) };
    },
    speck(m: Mote) {
      if (m.gone) return undefined;
      return m.kind === "bloom" ? { colour: "#e1ff97", r: SPECK, glow: "#75fff1" } : m.kind === "scrap" ? { colour: "#e8a45c", r: SPECK, glow: "#ffb37a" } : { colour: "#9fb4ba", r: 1.1 };
    },
  };
  return {
    stage,
    step() {
      tank.step();
      if (tank.t % DAY) return;
      for (let i = 0; i < 4; i++) recent[i] >>= 1;
      const ways = count();
      days.push({ day: tank.t / DAY, hunters: ways[1], sippers: ways[3] });
      if (!tenAt && ways[1] >= 10) {
        tenAt = tank.t / DAY;
        once("hunters", "By the end of day " + tenAt + ", ten grown bodies live as hunters: a fifth or more of what each has kept came from other bodies.");
      }
    },
    census() {
      draw(days, tenAt);
      let gen = 0,
        oil = 0,
        kin = 0;
      for (const b of tank.bodies) {
        gen = Math.max(gen, b.gen);
        oil += b.oil;
        if (eatsKin(b)) kin++;
      }
      const eaten = recent.reduce((a, b) => a + b, 0);
      const loose = tank.motes.reduce((n, m) => n + (m.gone ? 0 : m.oil), 0) + S.sediment + tank.sites.reduce((n, s) => n + s.mass, 0);
      const ways = count();
      const thirds = [0, 0, 0];
      for (const b of tank.bodies) thirds[3 * b.y >= 2 * H ? 0 : 3 * b.y >= H ? 1 : 2]++;
      return [
        ["Bodies", String(tank.bodies.length)],
        ["Grown bodies living as hunters (a fifth or more from bodies)", String(ways[1])],
        ["as sippers (four fifths from particles and scraps)", String(ways[3])],
        ["Bodies whose inherited numbers would let them swallow their own kind", String(kin)],
        ["Median mouth, in sixteenths of the body's width (founders: " + R.mouth + ")", String(mid(tank.bodies.map((b) => b.mouth)))],
        ["Median size at which a body divides (founders: " + FOUNDER.adult + ")", String(mid(tank.bodies.map((b) => b.adult)))],
        ["Latest generation", String(gen)],
        ["Bodies in the top, middle and bottom third of the water", thirds.join(", ")],
        ["Matter held in bodies", pct(oil, oil + loose)],
        ["Oil made lately: from particles", pct(recent[0], eaten)],
        ["from scraps", pct(recent[1], eaten)],
        ["from other bodies", pct(recent[3], eaten)],
      ];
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
          ? "Its mouth is too narrow for a particle. It can swallow nothing."
          : fits(g, PARTICLE)
            ? "It can swallow a particle" + (g >= width(2) ? ", and a body no wider than " + (g / 16).toFixed(1) + " particles." : ".")
            : "A particle slips from its mouth. It can only swallow bodies between " + (g / 16 / SLIP).toFixed(1) + " and " + (g / 16).toFixed(1) + " particles wide.";
      const floor = need(b);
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
          " particles wide with a mouth " +
          (g / 16).toFixed(1) +
          " wide (" +
          b.mouth +
          " sixteenths of its width, inherited). " +
          (b.oil - floor <= 2 ? "It starves below " + floor + " oil, and is nearly there. " : "It splits at " + b.adult + " oil. ") +
          can +
          (eatsKin(b) ? " Two bodies with its inherited numbers could be eater and eaten." : " No body with its inherited numbers could swallow another like it, at any size."),
        lately: (meals.length ? "In its own life it has made itself of " + meals.join(", ") + ". " : "It has made nothing yet. ") + steering,
      };
    },
  };
}

open<Body, Mote>({
  notesFirst: "cadence:kin:notes-seen",
  // By the plan's rule, written before the panel: the lowest-numbered seed of
  // the first rule's arm that kept hunters and sippers, in the tank and in its
  // copy. Read from rounds/10/tables.md.
  seed: 1001,
  rules: [
    { id: "narrow", name: "Founders who cannot eat each other", says: "Every founder has a mouth of 9 sixteenths of its width. At no size can one of them swallow another. Each child may differ from its parent by one step in any inherited number." },
    { id: "still", name: "The same founders, copied exactly", says: "The same tank from the same founders, but every child is an exact copy of its parent. Nothing can change, so nobody can ever be swallowed." },
    { id: "locked", name: "The same founders, mouth held still", says: "Everything a body inherits may change by a step at a birth, except the mouth, which stays at 9 sixteenths in every body for good." },
    { id: "usual", name: "The founders every earlier tank had", says: "A mouth of 11 sixteenths. A founder that has grown most of the way to dividing can already swallow a starving one. No step of evolution is needed first." },
    { id: "mirror", name: "The same founders, only the mouth may change", says: "Added after the ten rounds. The mouth may change by a step at a birth. Nothing else a body inherits ever changes: every body divides at the founders' size and steers as they did." },
    { id: "pair", name: "The same founders, mouth and dividing size may change", says: "The mouth and the size at which a body divides may each change by a step at a birth. Nothing else a body inherits ever changes." },
  ],
  make,
  overlay: {
    name: "Way of living",
    says: "Each grown body gets a ring for how it has lived, read from what it has kept in its own life. Red: a hunter, a fifth or more from other bodies. Amber: a sipper, four fifths from particles and scraps. No ring: it has not divided yet, or has kept fewer than 8 units.",
    tint: (b) => [undefined, "hsl(8 90% 58%)", undefined, "hsl(38 95% 58%)", "hsl(0 0% 72%)"][way(b)],
  },
});

const $ = (id: string) => document.getElementById(id)!;
// The tank waits for Play when a visitor asks for less motion.
if (matchMedia("(prefers-reduced-motion: reduce)").matches) $("play").click();

// A page opened with the controls hidden (`?quiet`, for recordings) stays bare.
if (document.body.classList.contains("quiet")) $("show").remove();
else
  $("show").onclick = () => {
    $("immersive").click();
    $("immersive").focus();
  };

// Enter on the water follows the next body, for a visitor without a pointer.
let followed = -1;
$("glass").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const { live, follow } = (globalThis as unknown as { tank: { live: Live<Body, Mote>; follow(b?: Body): void } }).tank;
  const bodies = [...live.stage.bodies].sort((a, b) => a.id - b.id);
  const next = bodies.find((b) => b.id > followed) ?? bodies[0];
  if (!next) return;
  followed = next.id;
  follow(next);
});
