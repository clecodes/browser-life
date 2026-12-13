// Round 3 development checks, on seeds 1 to 4 only.
//   states                       every feeding state a line can reach (gate G3)
//   run <arm> <seed> <days>      a census every ten days
//   list <arm>                   every feeding state of an arm, one a line (gate G3 in full)
//   speed                        ticks a second in a crowded tank (gate G5)
import {
  PARTICLE,
  RANGE,
  SLIP,
  feeding,
  fits,
  gape,
  need,
  width,
  world,
  type Arm,
} from "../../../../apps/lab/src/emergence/r03/model.ts";
import { DAY } from "../../../../apps/lab/src/tidepool/water.ts";

const [job, a, b, c] = Deno.args;
if (job === "states") {
  // Gate G3. For each inherited pair, over the sizes a body lives at (from
  // the size it starves below to one under its adult size): can it take a
  // particle? Then the same question in exact geometry, with no rounding, to
  // find every state that rounding decides.
  const real = (oil: number, mouth: number) => (PARTICLE * Math.cbrt(oil) * mouth) / 16;
  const realFits = (g: number, slip: number) => PARTICLE <= g && (slip === 0 || PARTICLE * slip >= g);
  for (const slip of [2, 3, 0]) {
    console.log("\nslip " + slip + ": adult size down, mouth share across. s = sips at every size, g = loses particles when grown, G = never holds a particle, x = narrower than a particle at some size, X = can never eat a particle or the smallest body");
    console.log("adult " + Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(3)).join(""));
    const classes: Record<string, number> = {};
    // States where whole numbers and exact geometry disagree about a particle.
    const denied: string[] = [], // exact geometry would let it in
      allowed: string[] = []; // exact geometry would let it slip
    let states = 0,
      near = 0;
    for (let adult = RANGE.adult[0]; adult <= RANGE.adult[1]; adult += RANGE.adult[2]) {
      let row = String(adult).padStart(5) + " ";
      for (let mouth = 1; mouth <= 12; mouth++) {
        let sipAll = true,
          sipAny = false,
          stuck = false;
        for (let oil = need(adult); oil < adult; oil++) {
          const g = gape(oil, mouth);
          const sip = fits(g, PARTICLE, slip);
          sipAll &&= sip;
          sipAny ||= sip;
          // Nothing at all: narrower than a particle (and so than any body).
          if (g < PARTICLE) stuck = true;
          states++;
          const exact = realFits(real(oil, mouth), slip);
          if (sip !== exact) {
            (exact ? denied : allowed).push(adult + "/" + mouth + "@" + oil);
            // Within three single steps of a founder.
            if (Math.abs(adult - 16) / 2 + Math.abs(mouth - 11) <= 3) near++;
          }
        }
        const k = stuck ? (sipAny ? "x" : "X") : sipAll ? "s" : sipAny ? "g" : "G";
        classes[k] = (classes[k] ?? 0) + 1;
        row += "  " + k;
      }
      console.log(row);
    }
    console.log("genomes by class:", JSON.stringify(classes));
    // What each state can take. A living body is at least 20 wide (2 oil) and
    // at most 78 (119 oil). A mouth of gape g swallows bodies from
    // ceil(g / slip) to g wide, and a particle (16) if it fits and holds.
    const takes: Record<string, number> = {};
    for (let adult = RANGE.adult[0]; adult <= RANGE.adult[1]; adult += RANGE.adult[2])
      for (let mouth = 1; mouth <= 12; mouth++)
        for (let oil = need(adult); oil < adult; oil++) {
          const g = gape(oil, mouth);
          const particle = fits(g, PARTICLE, slip);
          let lo = 0,
            hi = 0;
          for (let w = 20; w <= 78; w++)
            if (fits(g, w, slip)) {
              lo ||= w;
              hi = w;
            }
          const k = (particle ? "a particle" : "no particle") + (lo ? ", bodies" : ", no body");
          takes[k] = (takes[k] ?? 0) + 1;
        }
    console.log("states by what the mouth can take:", JSON.stringify(takes), "· where bodies are never food (no-prey, slip 2) the 'no particle, bodies' states can take nothing; in clone only the founder's genome exists");
    console.log("states (adult/mouth@oil):", states, "· decided by rounding:", denied.length + allowed.length, "· of those within three steps of a founder:", near);
    console.log("  whole numbers refuse a particle exact geometry would admit (" + denied.length + "):", denied.join(" "));
    console.log("  whole numbers hold a particle exact geometry would let slip (" + allowed.length + "):", allowed.join(" "));
  }
  const f = { frame: 0, adult: 16, pace: 4, mark: 32, mouth: 11 };
  console.log("\nfounder gapes by oil:", Array.from({ length: 12 }, (_, i) => i + 4).map((o) => o + ":" + gape(o, 11)).join(" "), "feeding", feeding(f), "widths", [4, 8, 16, 32, 64].map((o) => o + ":" + width(o)).join(" "));
  // The widest feeding gape any genome allows.
  console.log("widest feeding gape:", feeding({ ...f, adult: RANGE.adult[1], mouth: 12 }));
} else if (job === "list") {
  // Gate G3, in full: every state a body of this arm can be in, one a line.
  //   adult/mouth@oil  gape  particle?  widths of living bodies it can swallow
  const arm = a as Arm,
    slip = SLIP[arm];
  for (let adult = RANGE.adult[0]; adult <= RANGE.adult[1]; adult += RANGE.adult[2])
    for (let mouth = 1; mouth <= 12; mouth++) {
      // Without mutation only the founders' genome is ever alive.
      if (arm === "clone" && (adult !== 16 || mouth !== 11)) continue;
      for (let oil = need(adult); oil < adult; oil++) {
        const g = gape(oil, mouth);
        let lo = 0,
          hi = 0;
        // Living bodies are 20 (2 oil) to 78 (119 oil) wide.
        if (arm !== "no-prey")
          for (let w = 20; w <= 78; w++)
            if (fits(g, w, slip)) {
              lo ||= w;
              hi = w;
            }
        console.log(adult + "/" + mouth + "@" + oil, "gape", g, fits(g, PARTICLE, slip) ? "particle" : "no particle", lo ? "bodies " + lo + " to " + hi : "no body");
      }
    }
} else if (job === "run") {
  const arm = a as Arm,
    seed = +b,
    days = +c;
  const line = PARTICLE * (SLIP[arm] || 2);
  let swallows = 0,
    births = 0,
    starved = 0;
  const tank = world(seed, {
    arm,
    probe: {
      bite(_b, _k, _at, _n, victim) {
        if (victim) swallows++;
      },
      birth() {
        births++;
      },
      death(_b, cause) {
        if (cause === "starved") starved++;
      },
    },
  });
  for (let day = 1; day <= days; day++) {
    for (let i = 0; i < DAY && tank.bodies.length; i++) tank.step();
    if (day % 10 && day !== days) continue;
    tank.check();
    const B = tank.bodies;
    let sip = 0,
      marg = 0,
      clear = 0,
      adult = 0,
      mouth = 0,
      stuck = 0;
    for (const m of B) {
      const f = feeding(m);
      if (f <= line) sip++;
      else if (4 * f <= 5 * line) marg++;
      else clear++;
      adult += m.adult;
      mouth += m.mouth;
      if (gape(m.oil, m.mouth) < PARTICLE) stuck++;
    }
    const n = B.length || 1;
    console.log(
      [arm, seed, "day", day, "bodies", B.length, "sip", sip, "marginal", marg, "clear", clear, "adult", (adult / n).toFixed(1), "mouth", (mouth / n).toFixed(1), "cannot eat", stuck, "swallows", swallows, "births", births, "starved", starved, "motes", tank.motes.length].join(" "),
    );
    swallows = births = starved = 0;
  }
} else if (job === "speed") {
  // Gate G5, in processor seconds: the machine may be busy with other work.
  const { cpuUsage } = await import("node:process");
  for (const arm of ["clone", "gape"] as Arm[]) {
    const tank = world(1, { arm, probe: { bite() {}, birth() {}, death() {} } });
    for (let i = 0; i < 20 * DAY; i++) tank.step();
    const c0 = cpuUsage();
    let bodies = 0,
      most = 0;
    for (let i = 0; i < 3 * DAY; i++) {
      tank.step();
      bodies += tank.bodies.length;
      most = Math.max(most, tank.bodies.length);
    }
    const s = cpuUsage(c0).user / 1e6;
    console.log(arm, "processor seconds a tank day", (s / 3).toFixed(2), "mean bodies", Math.round(bodies / (3 * DAY)), "most", most, "motes", tank.motes.length);
  }
} else throw Error("Unknown job");
