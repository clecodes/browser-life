import { END, replacement, update, recovered } from "./after.ts";
import { openWater } from "./water.ts";
import { EMPTY } from "./protocol.ts";
import { STOCK, type Bed } from "./kernel.ts";
import { address, integer } from "./address.ts";
import { orbit } from "./orbit.ts";
import { aquarium, center, resetLens } from "./render.ts";

export function comparison() {
  const node = (id: string) => document.getElementById(id)!;
  const scrub = node("scrub") as HTMLInputElement;
  const input = node("sample") as HTMLInputElement;
  const cam = resetLens(),
    play = node("animate");
  let at = END,
    running = false,
    budget = 0;
  let frames: Bed[][] = [];
  const canvases = ["left", "right"].map((id) => node(id) as HTMLCanvasElement);
  const images = canvases.map(aquarium);
  function load(t = END) {
    if (!input.reportValidity()) return;
    const original = openWater(+input.value, 400);
    frames = (["intact", "shuffled"] as const).map((mode) => {
      const list = [original];
      let now = replacement(original, mode);
      for (let t = 1; t <= END; t++) {
        now = update(now, original.seed, t);
        list.push(structuredClone(now));
      }
      return list;
    });
    seek(t);
  }
  function draw() {
    const original = frames[0][0];
    address(
      "paired",
      "Seed " + original.seed,
      { after: 1, seed: original.seed, tick: at },
      !running,
    );
    scrub.value = String(at);
    play.textContent = running
      ? "Pause"
      : at === END
        ? "Replay removal"
        : "Play";
    node("counter").textContent = at
      ? "After " + at + " ticks"
      : "Tick " + original.time;
    node("moment").textContent =
      at === 0
        ? "The two views show the same original network."
        : at <= EMPTY
          ? "Both tanks are empty. Only patch charges remain."
          : "The original matter is sealed away. Both new tanks received the same " +
            STOCK +
            " grains.";
    images.forEach((render, i) => {
      const source = frames[i][0],
        bed = frames[i][at];
      const r = recovered(source, bed);
      node("return" + i).textContent =
        at === 0
          ? r.original + " original links"
          : r.recovered + " of " + r.original + " links returned";
      node("charge" + i).textContent =
        bed.trace.filter(Boolean).length + " patches";
      node("pair" + i).textContent =
        at === 0
          ? r.pairs + " original pairs"
          : r.joined +
            " of " +
            r.pairs +
            " pairs returned · " +
            (r.built - r.recovered) +
            " new links";
      render(bed, cam, at ? 2 : 0, bed.time, "all", true, center(0, 0));
    });
  }
  function seek(t: number) {
    running = false;
    at = t;
    budget = 0;
    draw();
  }
  play.onclick = () => {
    if (at === END) {
      at = 0;
      budget = -15;
    }
    running = !running;
    draw();
  };
  scrub.oninput = () => seek(+scrub.value);
  node("before").onclick = () => seek(0);
  node("vacant").onclick = () => seek(EMPTY / 2);
  node("outcome").onclick = () => seek(END);
  node("load").onclick = () => load();
  node("fit").onclick = () => {
    Object.assign(cam, resetLens());
    draw();
  };
  scrub.max = String(END);
  input.value = String(integer("seed", 102, 2147483647, 1));
  load(integer("tick", END, END));
  for (const canvas of canvases) {
    orbit(canvas, cam, draw, () => play.click());
    new ResizeObserver(draw).observe(canvas);
  }
  let last = performance.now();
  function frame(now: number) {
    if (running) {
      budget += Math.min(100, now - last) * 0.015;
      if (budget >= 1) {
        at = Math.min(END, at + Math.floor(budget));
        budget -= Math.floor(budget);
        if (at === END) running = false;
        draw();
      }
    }
    last = now;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
