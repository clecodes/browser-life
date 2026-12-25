/**
 * A small PNG writer for stills: the world's picture in its four greys, each pixel drawn as a square, nothing added.
 * The greys are the ones the page and the film use (apps/lab/src/hideout/draw.ts).
 */
import { GREYS } from '../../apps/lab/src/hideout/draw.ts';
import type { HideoutWorld } from '../../apps/lab/src/hideout/kernel.ts';

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length), view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  let c = 0xffffffff;
  for (let i = 4; i < 8 + body.length; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  view.setUint32(8 + body.length, (c ^ 0xffffffff) >>> 0);
  return out;
}

/** A PNG of the world's picture, or of the part of it from (x0, y0) of size w by h, each pixel `zoom` squares wide. */
export async function worldPng(world: HideoutWorld, zoom = 2, part?: { x: number; y: number; w: number; h: number }): Promise<Uint8Array> {
  const p = part ?? { x: 0, y: 0, w: world.cfg.width, h: world.cfg.height };
  const width = p.w * zoom, height = p.h * zoom;
  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width + 1) + 1, from = (p.y + Math.floor(y / zoom)) * world.cfg.width + p.x;
    for (let x = 0; x < width; x++) raw[row + x] = world.pic[from + Math.floor(x / zoom)];
  }
  const packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, width); view.setUint32(4, height);
  head[8] = 8; head[9] = 3; // eight bits, a palette
  const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('PLTE', Uint8Array.from(GREYS.flat())), chunk('IDAT', packed), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of parts) { out.set(a, at); at += a.length; }
  return out;
}
