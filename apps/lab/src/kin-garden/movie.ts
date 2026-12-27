import { glassOf } from "../emergence/kit/scene";
import { swallowing } from "../emergence/r10/look";
import { resumeTank, type State, type Tank, type Body, type Mote } from "../emergence/r10/model";
import { DAY } from "../tidepool/water";
import { dayOf, type History, type Moment } from "./history";
import { stageFor } from "./view";

export function highlights(events: History, frames: State[], tag?: number) {
  // The first family loss in saved histories identifies the last fish only.
  // Recover its eater from the death record, as for a tree's death replay.
  const moments = events.moments.map(event => {
    const death = events.deaths[event.focus];
    if (event.child || event.victim || death?.tick !== event.tick || !death.eater) return event;
    return { ...event, focus: death.eater, victim: event.focus };
  });
  if (tag) {
    const death = events.deaths[tag];
    const first = events.births.find(b => b.parent === tag);
    if (first) moments.push({ tick: first.born, focus: tag, child: first.id, text: `Your fish #${tag} divided` });
    if (death) moments.push({ tick: death.tick, focus: death.eater ?? tag, victim: tag,
      text: `Your fish #${tag} ${death.eater ? "was swallowed by #" + death.eater : "starved"}` });
  }
  // Add a later branch from each half of the interval. Use the number of
  // descendants alive at the end to select births worth following.
  const sizes = new Map<number, number>();
  const start = frames[0].t;
  // A last death only ends a family if no member is still alive at dawn.
  const endings = new Map<number, Moment | null>();
  const remember = (id: number, founder: number) => {
    const death = events.deaths[id];
    const prior = endings.get(founder);
    if (!death) endings.set(founder, null);
    else if (prior !== null && death.tick > (prior?.tick ?? 0)) {
      endings.set(founder, { tick: death.tick, focus: death.eater ?? id, victim: id,
        text: `Line ${founder} ended with #${id}` });
    }
  };
  for (const b of frames[0].bodies) remember(b.id, b.founder);
  for (const b of events.births) remember(b.id, b.founder);
  const losses = [...endings.values()].filter((m): m is Moment => !!m).sort((a, b) => a.tick - b.tick);
  if (losses.length > 1) moments.push(losses[losses.length - 1]);
  const best = new Map<number, { n: number; moment: Moment }>();
  for (const b of [...events.births].reverse()) {
    const n = sizes.get(b.id) ?? 0;
    sizes.set(b.parent, (sizes.get(b.parent) ?? 0) + n + Number(!events.deaths[b.id]));
    const half = Math.floor((b.born - start - 1) / (frames.length * DAY / 2));
    if (b.born > start + DAY && n > (best.get(half)?.n ?? 0)) {
      best.set(half, { n, moment: { tick: b.born, focus: b.parent, child: b.id,
        text: `#${b.id} was born · ${n} living ${n === 1 ? "descendant" : "descendants"} at dawn` } });
    }
  }
  for (const { moment } of best.values()) moments.push(moment);
  return moments.sort((a, b) => a.tick - b.tick);
}

export type Bookmark = { tick: number; speed: string; event?: Moment };

export function movie(frames: State[], events: Moment[], inspect: (id: number, at: Bookmark) => void,
  chosen?: Moment, position?: Bookmark) {
  const $ = (id: string) => document.getElementById(id)!;
  const canvas = $("movie") as HTMLCanvasElement;
  const seek = $("seek") as HTMLInputElement;
  const speed = $("speed") as HTMLSelectElement;
  const view = glassOf<Body, Mote>(canvas);
  const start = frames[0].t, end = start + frames.length * DAY;
  let tank: Tank, stage: ReturnType<typeof stageFor>;
  let restoredAt = start;
  let active: Moment | undefined, raf = 0, last = 0, target = start, playing = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  seek.min = String(start);
  seek.max = String(end);
  speed.value = position?.speed ?? "1";

  // Recreate the Kin drawing of a swallow for the highlighted encounter.
  // Only the painter retains the victim. The model removes it on the bite tick.
  function restore(state: State) {
    restoredAt = state.t;
    let meal: { prey: Body; tick: number; amount: number } | undefined;
    tank = resumeTank(structuredClone(state), {
      bite(eater, _kind, _at, amount, victim) {
        if (victim && eater.id === active?.focus && victim.id === active.victim) {
          meal = { prey: { ...victim, oil: amount }, tick: tank.t, amount };
        }
      },
    });
    stage = stageFor(tank);
    const paint = stage.paint;
    stage.paint = (c, b, phase, bite, near) => {
      const since = meal && tank.t - meal.tick + (near?.frac ?? 0);
      if (!meal || !near || b.id !== active?.focus || since === undefined || since >= 10 * meal.amount) {
        return paint(c, b, phase, bite, near);
      }
      paint(c, b, phase, 1, near);
      const p = near.local(meal.prey);
      swallowing(c, b, meal.prey, { ...p, side: p.y < 0 ? -1 : 1, facing: Math.sign(meal.prey.vx) || 1 },
        since, meal.amount * 10, phase + meal.prey.id);
    };
    view.reset();
  }

  function schedule() {
    if (!raf) raf = requestAnimationFrame(draw);
  }
  function play(on: boolean) {
    playing = on;
    last = performance.now();
    $("roll").textContent = on ? "Pause" : "Play";
    schedule();
  }
  function draw(now: number) {
    raf = 0;
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (playing && tank.t >= Math.floor(target)) target = Math.min(end, target + dt * 12 * Number(speed.value));
    // Large seeks yield between batches so a second drag can supersede them.
    const until = performance.now() + 12;
    while (tank.t < Math.floor(target) && performance.now() < until) tank.step();
    if (tank.t < Math.floor(target)) {
      $("stamp").textContent = "Seeking…";
      schedule();
      return;
    }
    const id = active && (tank.t >= active.tick && active.child ? active.child : active.focus);
    const focus = tank.bodies.find(b => b.id === id);
    view.render(stage, focus, target - tank.t, !playing || reduced.matches ? 10 : dt,
      b => b.id === active?.victim ? "#ffbe69" : undefined);
    const stamp = `Day ${dayOf(tank.t)} · Tick ${tank.t}`;
    $("stamp").textContent = stamp + (focus ? " · #" + focus.id : "");
    seek.value = String(tank.t);
    seek.setAttribute("aria-valuetext", stamp);
    ($("step-back") as HTMLButtonElement).disabled = tank.t === start;
    ($("step-forward") as HTMLButtonElement).disabled = tank.t === end;
    if (playing && tank.t === end) play(false);
    if (playing) schedule();
  }

  const highlights = $("highlights");
  const participants = $("participants");
  function visit(id: number) {
    inspect(id, { tick: Math.floor(target), speed: speed.value, event: active });
  }
  function links(event?: Moment) {
    participants.replaceChildren();
    if (!event) return;
    const add = (id: number, role?: string) => {
      const button = document.createElement("button");
      button.textContent = `${role ?? "Family tree of"} #${id} →`;
      button.setAttribute("aria-label", `Family tree of ${role ? role.toLowerCase() + " " : ""}#${id}`);
      button.onclick = () => visit(id);
      participants.append(button);
    };
    if (event.child) {
      add(event.focus, "Parent");
      add(event.child, "Child");
    } else if (event.victim && event.victim !== event.focus) {
      add(event.focus, "Hunter");
      add(event.victim, "Prey");
    } else add(event.focus);
  }
  canvas.onclick = e => {
    if (tank.t !== Math.floor(target)) return;
    const fish = view.pick(e.offsetX, e.offsetY);
    if (fish) visit(fish.id);
  };
  function jump(t: number, event?: Moment) {
    play(false);
    target = Math.max(start, Math.min(t, end));
    // A highlighted swallow is painted for up to 29 ticks after the bite.
    // Re-enter before the event even if it crossed a daily frame boundary.
    const anchor = event?.victim && target >= event.tick && target < event.tick + 30 ? event.tick - 1 : target;
    const index = Math.min(frames.length - 1, Math.floor((anchor - start) / DAY));
    // A superseded seek can leave the tank partway through a later snapshot.
    // Only reuse a state whose observer saw the whole highlighted encounter.
    const resume = tank && active === event && restoredAt <= anchor && tank.t <= target && tank.t >= frames[index].t;
    if (event !== active) links(event);
    active = event;
    if (!resume) restore(frames[index]);
    $("scene").textContent = event ? `Tick ${event.tick} · ${event.text}` : "Pick a fish in the replay to see its family tree, or choose a highlight.";
    Array.from(highlights.children).forEach((el, i) => el.setAttribute("aria-pressed", String(events[i] === event)));
    seek.value = String(target);
  }
  function cue(event: Moment) {
    speed.value = "1";
    jump(event.tick - 18, event);
    if (!reduced.matches) play(true);
  }
  highlights.replaceChildren();
  for (const event of events) {
    const button = document.createElement("button");
    const label = document.createElement("small");
    label.textContent = `Day ${dayOf(event.tick)} · Tick ${event.tick}`;
    button.append(label, event.text);
    button.onclick = () => {
      cue(event);
      $("archive").scrollTop = 0;
      $("roll").focus({ preventScroll: true });
    };
    highlights.append(button);
  }
  $("roll").onclick = () => {
    if (tank.t === end) jump(start);
    play(!playing);
  };
  $("rewind").onclick = () => jump(start);
  $("step-back").onclick = () => jump(Math.floor(target) - 1, active);
  $("step-forward").onclick = () => jump(Math.floor(target) + 1, active);
  seek.oninput = () => jump(Number(seek.value), active);
  const resize = new ResizeObserver(() => { view.size(); schedule(); });
  resize.observe(canvas);
  if (position) jump(position.tick, position.event);
  else if (chosen) cue(chosen);
  else jump(start);
  $("roll").focus({ preventScroll: true });
  return () => {
    resize.disconnect();
    cancelAnimationFrame(raf);
    seek.oninput = null;
    canvas.onclick = null;
    participants.replaceChildren();
    for (const id of ["roll", "rewind", "step-back", "step-forward"]) $(id).onclick = null;
    highlights.replaceChildren();
  };
}
