/** Steps the small tank of /roam/roads/ off the main thread: one request, one answer. */
import { Tank, type TankState } from './roads-tank.ts';

export type RoadsToWorker =
  | { type: 'start'; resident: number[]; guest: number[]; seed: number }
  | { type: 'step' };

export type RoadsFromWorker =
  | { type: 'frame'; size: number; picture: Uint8Array; state: TankState }
  | { type: 'error'; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let tank: Tank | null = null;

scope.onmessage = (event: MessageEvent<RoadsToWorker>) => {
  const m = event.data;
  try {
    if (m.type === 'start') tank = new Tank(m);
    else if (tank) {
      // About a twentieth of a second of stepping, so the picture keeps moving on a slow machine too.
      const stop = performance.now() + 50;
      for (let done = 0; done < 200 && performance.now() < stop; done += 20) tank.advance(20);
    }
    if (!tank) return;
    const picture = tank.picture();
    const answer: RoadsFromWorker = { type: 'frame', size: tank.world.size, picture, state: tank.state() };
    scope.postMessage(answer, [picture.buffer]);
  } catch (error) {
    tank = null;
    scope.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) } satisfies RoadsFromWorker);
  }
};
