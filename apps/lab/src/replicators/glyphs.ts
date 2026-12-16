/** A 3 x 5 bitmap font for labels drawn straight into an RGBA buffer (the headless movies have no canvas). */
const GLYPHS: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001',
  5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
  '.': '000000000000010', ':': '000010000010000', '-': '000000111000000', '%': '101001010100101', '/': '001001010100100',
  ',': '000000000010100', '(': '001010010010001', ')': '100010010010100', '=': '000111000111000', '+': '000010111010000',
};

type Buf = Uint8Array | Uint8ClampedArray;

/** Fill a rectangle, clipped to the buffer (`stride` pixels wide). */
export function fillRect(out: Buf, stride: number, x0: number, y0: number, w: number, h: number, rgb: number): void {
  const rows = out.length / 4 / stride;
  for (let y = Math.max(0, y0); y < Math.min(rows, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(stride, x0 + w); x++) {
    const o = (y * stride + x) * 4; out[o] = rgb >> 16; out[o + 1] = (rgb >> 8) & 255; out[o + 2] = rgb & 255; out[o + 3] = 255;
  }
}

/** Upper-case text; each glyph is 3 x 5 cells of `scale` pixels, one cell apart. Returns the x after the text. */
export function drawText(out: Buf, stride: number, x: number, y: number, s: string, rgb: number, scale = 2): number {
  for (const ch of s.toUpperCase()) {
    const g = GLYPHS[ch];
    if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') fillRect(out, stride, x + (i % 3) * scale, y + ((i / 3) | 0) * scale, scale, scale, rgb);
    x += 4 * scale;
  }
  return x;
}
