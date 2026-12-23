/** Worker for the 3D fern look (`/softroam3d/?fern=1`, development only): the kernel worker with a still tank that is fed from outside. */
import { Fern3dWorld } from './fern3d.ts';
import { KernelWorkerController, type MainToWorker } from './worker-protocol.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const query = new URLSearchParams(self.location.search);
const controller = new KernelWorkerController({
  post: (msg, transfer) => scope.postMessage(msg, transfer ?? []),
  // No wear and no copy errors unless asked: the clearest view of one plan in two foods.
  foundWorld: (seed) => new Fern3dWorld({ seed, plan: 'frond', rich: 12, thin: 6, every: 10, mutate: query.get('mutate') === '1', ...(query.get('wear') === '1' ? { life: 4000 } : {}) }),
});

scope.onmessage = (event: MessageEvent<MainToWorker>) => controller.handleMessage(event.data);
