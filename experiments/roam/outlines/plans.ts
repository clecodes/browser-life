/** Every plan one copy error away: one of 16 modes has its act (8 other values), its daughter's mode (15) or its own next mode (15) changed. */
import { PLAN_MODES, PLAN_REST } from '../../../apps/lab/src/roam/kernel.ts';

export function neighbours(plan: readonly number[]): number[][] {
  const out: number[][] = [];
  for (let m = 0; m < PLAN_MODES; m++) {
    const e = plan[m];
    const act = e & 15;
    const child = (e >>> 4) & 15;
    const next = (e >>> 8) & 15;
    const put = (v: number) => { const p = [...plan]; p[m] = v; out.push(p); };
    for (let v = 0; v <= PLAN_REST; v++) if (v !== act) put(v | (child << 4) | (next << 8));
    for (let v = 0; v < PLAN_MODES; v++) if (v !== child) put(act | (v << 4) | (next << 8));
    for (let v = 0; v < PLAN_MODES; v++) if (v !== next) put(act | (child << 4) | (v << 8));
  }
  return out;
}
