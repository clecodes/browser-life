// One tissue world per worker (the page starts two and steps them in lockstep). Messages in: init, run n steps.
// Messages out: a frame (RGB pixels for the chosen view) plus the live measures and the conservation residual.
import { TissueWorld } from "./kernel.ts";
import { SNAP_EVERY } from "./measure.ts";
import { renderFrame, type TissueView } from "./view.ts";
import { LiveTracker, type Live } from "./live.ts";
import { configFor as armConfig, numericDials, type Arm } from "./arms.ts";

import dialsFile from "../../../../docs/tissue-2026-12-08/DIALS.json";
import mortarDialsFile from "../../../../docs/tissue-2026-12-08/DIALS-pass3-mortar.json";

/** The working dials, read from docs/tissue-2026-12-08/DIALS.json and DIALS-pass3-mortar.json (not hardcoded; the note fields are dropped). */
export const ROUTE_DIALS = numericDials(dialsFile);
export const MORTAR_DIALS = numericDials(mortarDialsFile);
export type { Arm, Live };

export type ToWorker =
  | { type: "init"; seed: number; arm: Arm }
  | { type: "run"; id: number; steps: number; view: TissueView };
export type FromWorker =
  | { type: "ready" }
  | { type: "frame"; id: number; step: number; pixels: Uint8Array; live: Live }
  | { type: "error"; message: string };

export const configFor = (seed: number, arm: Arm) => armConfig(seed, arm, ROUTE_DIALS, MORTAR_DIALS);

let world: TissueWorld | null = null;
let tracker = new LiveTracker();

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const post = (m: FromWorker, transfer?: Transferable[]) => (self as unknown as Worker).postMessage(m, transfer ?? []);
  try {
    const m = e.data;
    if (m.type === "init") {
      world = new TissueWorld(configFor(m.seed, m.arm));
      tracker = new LiveTracker();
      tracker.feed(world.snapshot());
      post({ type: "ready" });
      return;
    }
    if (!world) throw new Error("run before init");
    for (let i = 0; i < m.steps; i++) {
      world.step();
      tracker.note(world.residual(), world.siteInvariantOk());
      if (world.stepCount % SNAP_EVERY === 0) tracker.feed(world.snapshot());
    }
    const sn = world.snapshot();
    const pixels = renderFrame(sn, m.view);
    post({ type: "frame", id: m.id, step: world.stepCount, pixels, live: tracker.live() }, [pixels.buffer]);
  } catch (err) {
    post({ type: "error", message: String(err instanceof Error ? err.message : err) });
  }
};
