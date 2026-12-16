import { tidepool } from "../nacre/source.ts";
import { centre, shift, above, link, edges } from "./water.ts";
import { water, join, type Water, type Policy } from "./physics.ts";
export type Source = "22" | "33" | "sea";
export function stack(code: string, at = centre) {
  const result: number[] = [];
  let d = 0;
  const ring = (j: number, h: number) => above(shift(at, j % 6), h);
  for (let h = 1; h <= 4; h++) {
    for (let j = 0; j < 6; j++) result.push(link(ring(j, h), ring(j + 1, h)));
    if (h === 4) break;
    result.push(link(ring(d, h), ring(d, h + 1)));
    d += Number(code[h - 1]);
  }
  return result;
}
export function start(
  seed: number,
  source: Source = "22",
  policy: Policy = "flow",
  phase = 0,
) {
  const s = water(seed, policy, phase);
  if (source !== "sea")
    for (const e of stack(source === "22" ? tidepool() : source))
      if (!join(s, e)) throw Error("Missing initial stock");
  return s;
}
// A manual change to an intact 22 at a translated location. Preserve
// identities and the excitation of the moved contact. No new discharge.
export function edit(s: Water, at: number) {
  const a = stack("22", at),
    b = stack("23", at);
  const i = a.find((e) => !b.includes(e))!,
    j = b.find((e) => !a.includes(e))!;
  if (
    a.some(
      (e) =>
        !s.voltage[e] ||
        edges[e].near.some((n) => s.voltage[n] && !a.includes(n)),
    )
  )
    return false;
  for (const k of [edges[i].a, edges[i].b]) s.degree[k]--;
  for (const k of [edges[j].a, edges[j].b]) s.degree[k]++;
  s.bonded.delete(i);
  s.bonded.add(j);
  s.voltage[j] = s.voltage[i];
  s.voltage[i] = 0;
  return true;
}
