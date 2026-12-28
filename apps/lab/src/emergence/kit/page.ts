// The page every world in this programme shares: the glass, time controls,
// a way to follow one body, a list of what the tank did first, and a chooser
// for the experimental arms. A world supplies its model and how to describe it.
import { DAY } from "../../tidepool/water";
import { glassOf, type Stage, type Swimmer, type Speck } from "./scene";

export interface Live<B extends Swimmer, M extends Speck> {
  stage: Stage<B, M>;
  step(): void;
  // Counts shown beside the tank, in plain words.
  census(): [label: string, value: string][];
  // What to say about one body. `gone` is set once it has died.
  describe(b: B): { title: string; what: string; lately: string; gone?: string };
}
export interface Rule {
  id: string;
  name: string;
  says: string;
}
export interface World<B extends Swimmer, M extends Speck> {
  rules: Rule[];
  // The tank a page opens on when the address names none. 1 if left out.
  seed?: number;
  // `note` records something the tank did for the first time.
  make(seed: number, rule: string, note: (text: string) => void): Live<B, M>;
  overlay?: { name: string; says: string; tint(b: B): string | undefined; plain?: boolean };
  // The storage key under which this tank remembers that a visitor has been shown its field notes. Left out: never shown unasked.
  notesFirst?: string;
}

const $ = (id: string) => document.getElementById(id)!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const RATES = [1, 4, 16, 64];

export function open<B extends Swimmer, M extends Speck>(world: World<B, M>) {
  const query = new URLSearchParams(location.search);
  const glass = $("glass") as HTMLCanvasElement;
  const view = glassOf<B, M>(glass);
  let seed = Number(query.get("seed")) || world.seed || 1,
    rule = world.rules.some((r) => r.id === query.get("rule"))
      ? query.get("rule")!
      : world.rules[0].id,
    live: Live<B, M>,
    following: B | undefined,
    paused = false,
    rate = RATES.includes(Number(query.get("rate")))
      ? Number(query.get("rate"))
      : 1,
    families = query.has("families"),
    skipping = 0,
    last = 0,
    acc = 0,
    shown = 0;
  let timeout: ReturnType<typeof globalThis.setTimeout> | undefined;

  function message(s: string, ms = 0) {
    clearTimeout(timeout);
    $("cue").textContent = s;
    $("cue").hidden = !s;
    if (ms) timeout = globalThis.setTimeout(() => message(""), ms);
  }
  // The hour is read from the light itself, so it is right in every world.
  let hour = "midday",
    sunBefore = -1;
  const dayOf = (t: number) => "Day " + (1 + Math.floor(t / DAY));
  function light(sun: number) {
    if (sunBefore >= 0 && sun !== sunBefore)
      hour =
        sun <= 0.02
          ? "night"
          : sun > 0.8
            ? "midday"
            : sun > sunBefore
              ? "morning"
              : "evening";
    sunBefore = sun;
  }
  function note(text: string) {
    const li = el("li");
    li.append(el("b", dayOf(live?.stage.t ?? 0)), " " + text);
    $("firsts").append(li);
    $("none").hidden = true;
    if (!skipping) message(text, 3200);
  }
  function start() {
    $("firsts").replaceChildren();
    $("none").hidden = false;
    live = world.make(seed, rule, note);
    following = undefined;
    $("focus").hidden = true;
    view.reset();
    acc = 0;
    for (const b of $("rules").querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.dataset.id === rule));
    $("tank").textContent = "Tank " + seed;
    const u = new URL(location.href);
    u.searchParams.set("seed", String(seed));
    u.searchParams.set("rule", rule);
    u.searchParams.delete("day");
    history.replaceState(null, "", u);
  }
  function describe() {
    if (!following) return;
    const d = live.describe(following);
    if (d.gone) {
      message(d.gone, 2600);
      follow(undefined);
      return;
    }
    $("who").textContent = d.title;
    $("behavior").textContent = d.what;
    $("flow").textContent = d.lately;
  }
  function follow(b?: B) {
    following = b;
    $("focus").hidden = !b;
    if (b) {
      guide(false);
      describe();
    }
  }
  function guide(on: boolean) {
    $("notes").hidden = !on;
    $("guide").setAttribute("aria-expanded", String(on));
    if (on) follow(undefined);
  }
  function pause(on: boolean) {
    paused = on;
    $("play").innerHTML =
      '<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none">' +
      (on
        ? '<path d="M6 3L21 12L6 21Z"/>'
        : '<path d="M6 4h4v16H6ZM14 4h4v16h-4Z"/>') +
      "</svg>";
    $("play").setAttribute("aria-label", on ? "Play" : "Pause");
    $("play").title = (on ? "Play" : "Pause") + " (Space)";
  }
  function readout() {
    light(live.stage.sun);
    $("day").textContent = dayOf(live.stage.t) + " · " + hour;
    const dl = $("census");
    dl.replaceChildren();
    for (const [label, value] of live.census())
      dl.append(el("dt", label), el("dd", value));
    describe();
  }
  // Skipping runs the same steps without waiting for the clock.
  let finish: (() => void) | undefined;
  function skip(days: number) {
    skipping += days * DAY;
    return new Promise<void>((done) => {
      finish = done;
    });
  }
  function tick(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    if (skipping > 0) {
      const until = performance.now() + 24;
      while (skipping > 0 && performance.now() < until) {
        for (let i = 0; i < 16 && skipping > 0; i++, skipping--) live.step();
      }
      message(
        skipping > 0
          ? "Skipping ahead · " + dayOf(live.stage.t)
          : "",
      );
      if (skipping <= 0) {
        skipping = 0;
        view.jump();
        finish?.();
        finish = undefined;
      }
      acc = 0;
    } else if (!paused) {
      acc += dt * 12 * rate;
      let n = Math.floor(acc);
      acc -= n;
      for (n = Math.min(n, 96); n > 0; n--) live.step();
    }
    view.render(
      live.stage,
      following,
      skipping || paused ? 0 : acc,
      dt,
      families ? world.overlay?.tint : undefined,
      families && !!world.overlay?.plain,
    );
    if (now - shown > 400) {
      shown = now;
      readout();
    }
    requestAnimationFrame(tick);
  }

  for (const r of world.rules) {
    const b = el("button");
    b.type = "button";
    b.dataset.id = r.id;
    const span = el("span");
    span.append(el("b", r.name), el("small", r.says));
    b.append(span);
    b.onclick = () => {
      rule = r.id;
      start();
    };
    $("rules").append(b);
  }
  if (world.overlay) {
    $("overlay").textContent = world.overlay.name;
    $("overlay").title = world.overlay.says;
    $("overlay").setAttribute("aria-pressed", String(families));
    $("overlay").onclick = () => {
      families = !families;
      $("overlay").setAttribute("aria-pressed", String(families));
      message(families ? world.overlay!.says : "", 3600);
    };
  } else $("overlay").remove();
  $("guide").onclick = () => guide(Boolean($("notes").hidden));
  $("leave").onclick = () => follow(undefined);
  $("play").onclick = () => pause(!paused);
  $("rate").onclick = () => {
    rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    $("rate").textContent = rate + "×";
  };
  $("rate").textContent = rate + "×";
  $("skip1").onclick = () => void skip(1);
  $("skip10").onclick = () => void skip(10);
  $("reset").onclick = () => start();
  $("another").onclick = () => {
    seed++;
    start();
  };
  const quiet = () => document.body.classList.toggle("quiet");
  $("immersive").onclick = quiet;
  if (query.has("quiet")) quiet();
  // A tank that asks for it opens its field notes on a first visit, since they hold the page's whole explanation. Later
  // visits start on the tank. A visit with the controls hidden does not count, and without storage the notes stay shut.
  // On a narrow screen the open notes would cover nearly all of the tank, so there they wait for their button.
  else if (world.notesFirst && matchMedia("(min-width: 720px)").matches) {
    try {
      if (!localStorage.getItem(world.notesFirst)) {
        localStorage.setItem(world.notesFirst, "1");
        guide(true);
      }
    } catch { /* no storage: the notes stay behind their button */ }
  }
  document.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLButtonElement && e.key === " ") return;
    if (e.key === " ") {
      e.preventDefault();
      pause(!paused);
    } else if (e.key === "h" || e.key === "H") quiet();
    else if (e.key === "Escape") {
      if (document.body.classList.contains("quiet")) quiet();
      follow(undefined);
      guide(false);
    }
  });
  let down: { x: number; moved: number } | undefined;
  glass.onpointerdown = (e) => {
    down = { x: e.clientX, moved: 0 };
  };
  glass.onpointermove = (e) => {
    if (!down || following) return;
    const dx = e.clientX - down.x;
    down.moved += Math.abs(dx);
    down.x = e.clientX;
    view.drag(dx);
  };
  glass.onpointerup = (e) => {
    if (down && down.moved < 6) {
      const r = glass.getBoundingClientRect();
      follow(view.pick(e.clientX - r.left, e.clientY - r.top));
    }
    down = undefined;
  };
  globalThis.addEventListener("resize", view.size);
  pause(false);
  start();
  const day = Math.min(2000, Math.floor(Number(query.get("day")) || 0));
  // `?day=30` opens the tank on Day 30, which is 29 days after it starts.
  const ready = day > 1 ? skip(day - 1) : Promise.resolve();
  // For automated watching: reach a day, follow a body, read the tank.
  Object.assign(globalThis, {
    tank: {
      ready,
      skip,
      pause,
      follow,
      get live() {
        return live;
      },
    },
  });
  requestAnimationFrame(tick);
}
