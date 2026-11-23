/** Steps an INVENT world off the main thread for /dropgenes/invent.html: one request, one answer. */

import { InventSession, type InventFromWorker, type InventToWorker } from './invent-view.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;
let session: InventSession | null = null;
let gen = -1;

scope.onmessage = (event: MessageEvent<InventToWorker>) => {
  const m = event.data;
  try {
    if (m.type === 'reset') {
      gen = m.gen;
      session = new InventSession(m.opts);
    } else if (!session || m.gen !== gen) {
      return;
    } else {
      session.advance(m.steps, 100);
    }
    const frame = session.frame();
    const answer: InventFromWorker = { type: 'frame', gen, frame };
    scope.postMessage(answer, [frame.form.buffer, frame.paint.buffer]);
  } catch (error) {
    session = null;
    const answer: InventFromWorker = { type: 'error', gen: m.gen, message: error instanceof Error ? error.message : String(error) };
    scope.postMessage(answer);
  }
};
