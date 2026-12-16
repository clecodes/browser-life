import type { Tape } from "./replay.ts";
import { END } from "./memory.ts";
export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export function activity(tape: Tape, tick: number) {
  const marks = tape.recent(tick);
  const count = (...kinds: string[]) =>
    marks.filter((m) => kinds.includes(m.kind)).length;
  const chip = (v: number, label: string) =>
    "<span><b>" + v + "</b> " + label + "</span>";
  el("activity").innerHTML =
    "<span>Last 16 ticks</span>" +
    chip(count("sample"), "updates") +
    chip(count("build"), "new links") +
    chip(count("pulse"), "discharged") +
    chip(count("loss"), "broken") +
    chip(count("refusal", "failed"), "refusals / failures");
}
export function timeline(tape: Tape, tick: number) {
  const cv = el<HTMLCanvasElement>("events"),
    c = cv.getContext("2d")!;
  const w = cv.clientWidth,
    h = cv.clientHeight,
    d = Math.min(2, window.devicePixelRatio);
  cv.width = Math.round(w * d);
  cv.height = Math.round(h * d);
  c.scale(d, d);
  const slots = Math.max(1, Math.floor(w / 3));
  const bins = Array.from({ length: slots }, () => [0, 0, 0]);
  tape.marks.forEach((marks, t) => {
    const n = bins[Math.min(slots - 1, Math.floor((t * slots) / END))];
    for (const { kind } of marks) {
      if (kind === "sample") n[0]++;
      if (kind === "build") n[1]++;
      if (kind === "loss" || kind === "pulse") n[2]++;
    }
  });
  for (const [i, color] of ["#168bc4", "#1d9c79", "#e27752"].entries()) {
    c.fillStyle = color;
    for (const [j, b] of bins.entries()) {
      c.globalAlpha = b[i]
        ? Math.min(1, 0.38 + Math.log2(b[i] + 1) * 0.14)
        : 0.08;
      c.fillRect((j * w) / slots, 2 + 16 * i, w / slots - 0.65, 12);
    }
  }
  c.globalAlpha = 1;
  c.fillStyle = getComputedStyle(document.body).color;
  c.fillRect(Math.min(w - 2, (tick / END) * w), 0, 2, h);
}
