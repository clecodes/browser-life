import { DAY, H } from "../../apps/lab/src/tidepool/water.ts";
import { turn, type Body } from "../../apps/lab/src/neritic/model.ts";

// A..Y encode the 5 by 5 possible pairs of turn and green amount.
export function pattern(m: Body) {
  let key = "";
  for (let j = 0; j < m.lobes.length; j++)
    key += String.fromCharCode(65 + 5 * (turn(m.fabric![j]) + 2) + m.lobes[j]);
  return key;
}
type Sample = {
  tick: number;
  id: number;
  parent: number;
  family: number;
  key: string;
  novel: boolean;
  before: boolean;
  eligible: boolean;
  next?: number;
  cut?: number;
  length?: number;
};
export function retention(days: number) {
  const width = (days * DAY) / 4;
  const seen = new Set<string>(),
    prior = new Set<string>(),
    scanned = new Set<string>();
  const samples = new Map<number, Sample>();
  let last: number[] = [];
  const glints: number[][] = [];
  function census(movers: Body[], t: number) {
    if (t > 12 * DAY) return;
    for (const m of movers) {
      const k = pattern(m);
      if (scanned.has(k)) continue;
      scanned.add(k);
      for (let i = 0; i < k.length; i++)
        for (let j = i + 2; j <= k.length; j++) {
          const s = k.slice(i, j);
          prior.add(s);
          if (!t) seen.add(s);
        }
    }
  }
  function strip(m: Body, c: Body, t: number, sun: number) {
    const key = pattern(c);
    const row = samples.get(m.id);
    const length = m.lobes.length + key.length;
    if (row && !row.next) {
      row.next = c.id;
      row.cut = t;
      row.length = length;
    }
    samples.set(c.id, {
      tick: t,
      id: c.id,
      parent: m.id,
      family: c.family,
      key,
      novel: !seen.has(key),
      before: t <= 12 * DAY || prior.has(key),
      eligible: (t - 1) % width < width - 4 * DAY,
    });
    seen.add(key);
    if (t <= days * DAY - 26 && t > m.born + 16 && sun > 380) {
      last = [t, m.id, c.id, m.born, m.y, length, ...c.lobes];
      if (
        t > DAY &&
        m.y > H * 0.34 &&
        glints.length < 12 &&
        (m.rays!.some(Boolean) || c.rays!.some(Boolean))
      )
        glints.push([...last]);
    }
  }
  const grown = (s: Sample) =>
    s.cut !== undefined &&
    s.cut <= s.tick + 4 * DAY &&
    s.length! > s.key.length;
  function finish() {
    const records = Array.from(samples.values());
    const quarters = Array.from({ length: 4 }, (_, i) => {
      const rows = records.filter(
        (r) => Math.floor((r.tick - 1) / width) === i,
      );
      const eligible = rows.filter((r) => r.eligible);
      const ok = eligible.filter(grown);
      const byLength = Array.from({ length: 5 }, (_, q) => {
        const vk = ok.filter((r) => r.key.length === q + 2);
        return [
          q + 2,
          eligible.filter((r) => r.key.length === q + 2).length,
          vk.length,
          vk.filter((s) => s.novel).length,
        ];
      });
      return {
        released: rows.length,
        eligible: eligible.length,
        qualified: ok.length,
        novel: ok.filter((r) => r.novel).length,
        forms: new Set(ok.map((r) => r.key)).size,
        byLength,
      };
    });
    const serial: number[][] = [];
    for (const r of records) {
      if (r.before || !grown(r)) continue;
      const b = samples.get(r.next!)!;
      if (b.key === r.key && grown(b) && samples.get(b.next!)!.key === r.key)
        serial.push([r.id, b.id, b.next!]);
    }
    return {
      quarters,
      serial,
      glints,
      last,
      records,
      ...(days > 48 ? { filmTick: last[0] ?? days * DAY - 26 } : {}),
    };
  }
  return { census, strip, finish };
}
