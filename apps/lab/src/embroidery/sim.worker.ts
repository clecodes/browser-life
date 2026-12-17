import { inoculate, step, type Settings } from "./model.ts";
import type { Bath } from "../filaments/engine.ts";

export interface Command {
  restart?: number;
  ticks: number;
  config: Settings;
}

export type Frame = Pick<Bath, "seed" | "high" | "tick" | "kind" | "pigment" | "next" | "prev" | "anchor" | "x" | "y">;

let bath: Bath;
self.onmessage = ({ data }: MessageEvent<Command>) => {
  if (data.restart !== undefined) bath = inoculate(data.restart);
  for (let t = 0; t < data.ticks; t++) step(bath, data.config);
  const { seed, tick, high, kind, pigment, next, prev, anchor, x, y } = bath;
  const frame: Frame = { seed, tick, high, kind, pigment, next, prev, anchor, x, y };
  self.postMessage(frame);
};
