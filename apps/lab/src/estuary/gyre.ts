import { sin, sky } from "../tidepool/water.ts";
// Corner samples are shared. Around a tile each term in the flux sum cancels.
// Interpolation of the two normal components gives zero divergence before rounding.
export function gyre() {
  const psi = new Int32Array(14 * 8);
  function set(t: number) {
    const { angle, tide, season } = sky(t, "ocean");
    for (let y = 1; y < 7; y++)
      for (let x = 1; x < 13; x++) {
        const a = Math.round((180 * x) / 13),
          b = Math.round((180 * y) / 7);
        psi[x + 14 * y] = Math.round(
          (sin(2 * a) * sin(b) * (19 + season / 256) +
            (sin(a) * sin(2 * b) * tide) / 64 +
            (sin(3 * a) * sin(b) * sin(angle)) / 85) /
            1048576,
        );
      }
  }
  function u(x: number, y: number) {
    const i = (x >> 9) + 14 * (y >> 9),
      f = x & 511;
    return Math.round(
      ((512 - f) * (psi[i + 14] - psi[i]) + f * (psi[i + 15] - psi[i + 1])) /
        512,
    );
  }
  function v(x: number, y: number) {
    const i = (x >> 9) + 14 * (y >> 9),
      f = y & 511;
    return Math.round(
      ((512 - f) * (psi[i] - psi[i + 1]) + f * (psi[i + 14] - psi[i + 15])) /
        512,
    );
  }
  return { set, u, v, psi };
}
