import { glassOf, type Stage } from "../emergence/kit/scene";
import { lengthOf, beatOf, paint, SPECK } from "../emergence/r10/look";
import { way } from "../emergence/r10/ways";
import { resumeTank, type Body, type Mote, type State, type Tank } from "../emergence/r10/model";
import { cell, clip, DAY } from "../tidepool/water";

export function portrait(canvas: HTMLCanvasElement, body?: Body) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!body) return;
  ctx.save();
  ctx.translate(114, 64);
  ctx.scale(.84, .84);
  paint(ctx, body, 0, 0, { share: 0, lit: 0 });
  ctx.restore();
}

export function stageFor(tank: Tank): Stage<Body, Mote> {
  return {
    get t() { return tank.t; },
    get sun() { return clip(tank.sky().sun / 840, 0, 1); },
    flow: p => tank.field.u[cell(p)],
    get plants() { return tank.sites; },
    get motes() { return tank.motes; },
    get bodies() { return tank.bodies; },
    length: lengthOf, beat: beatOf,
    paint: (c, b, phase, bite) => paint(c, b, phase, bite, { share: 0, lit: 0 }),
    bite(b) {
      if (!b.lastFood || tank.t - b.lastMeal >= 7) return;
      return { at: b.lastFood, progress: (tank.t - b.lastMeal) / 7, colour: "#fff6bc" };
    },
    speck(m) {
      if (m.gone) return;
      return m.kind === "bloom" ? { colour: "#e1ff97", r: SPECK, glow: "#75fff1" }
        : m.kind === "scrap" ? { colour: "#e8a45c", r: SPECK } : { colour: "#9fb4ba", r: 1.1 };
    },
  };
}

// The glass owns a disposable copy. No animation tick ever changes a dawn.
export function aquarium(canvas: HTMLCanvasElement, select: (b?: Body) => void, time: (s: string) => void) {
  const view = glassOf<Body, Mote>(canvas);
  let tank: Tank, stage: Stage<Body, Mote>;
  let following: Body | undefined;
  let rings = false, playing = false, last = 0, fraction = 0, frame = 0, settle = 0, updated = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function tint(b: Body) {
    return [undefined, "#ff786b", undefined, "#ffe06e"][way(b)];
  }
  function tick(now: number) {
    frame = 0;
    if (!tank) return;
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    if (playing) {
      fraction += dt * 12;
      while (fraction >= 1) { tank.step(); fraction--; }
      if (following?.dead) follow();
      if (following && now - updated > 300) {
        select(following);
        updated = now;
      }
      time("Private copy · Day " + (1 + Math.floor(tank.t / DAY)));
    }
    view.render(stage, following, fraction, reduced.matches ? 10 : dt, rings ? tint : undefined);
    if (playing || now < settle) schedule();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function follow(b?: Body) {
    following = b;
    select(b);
    settle = performance.now() + (reduced.matches ? 0 : 1100);
    schedule();
  }
  canvas.onclick = e => {
    const picked = view.pick(e.offsetX, e.offsetY);
    if (tank) follow(tank.bodies.find(b => b.id === picked?.id));
  };
  canvas.onkeydown = e => {
    if (!tank) return;
    if (e.key === "Enter") follow(tank.bodies[(tank.bodies.findIndex(b => b === following) + 1) % tank.bodies.length]);
    if (e.key === "Escape") follow();
  };
  new ResizeObserver(() => { view.size(); schedule(); }).observe(canvas);
  return {
    load(state: State) {
      playing = false;
      fraction = 0;
      tank = resumeTank(structuredClone(state));
      stage = stageFor(tank);
      view.reset();
      view.size();
      follow();
    },
    follow(id: number) { follow(tank.bodies.find(b => b.id === id)); },
    rings(on: boolean) { rings = on; schedule(); },
    play(on: boolean) { playing = on; last = performance.now(); schedule(); },
  };
}
