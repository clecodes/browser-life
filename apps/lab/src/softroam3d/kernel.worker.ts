/**
 * Web Worker entry point for Soft Roam 3D (/softroam3d/).
 *
 * Runs the Phase A integer physics kernel (`@bl/softroam3d-ref`) off the main thread and posts
 * packed `Roam3dRenderSource` buffers as transferables at most once per animation frame.
 */

import { KernelWorkerController, type MainToWorker } from './worker-protocol.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;

const controller = new KernelWorkerController({
  post: (msg, transfer) => scope.postMessage(msg, transfer ?? []),
});

scope.onmessage = (event: MessageEvent<MainToWorker>) => {
  controller.handleMessage(event.data);
};
