// Live measures for the watching page and the headless look script: one tracker per world, fed every SNAP_EVERY steps.
// Nothing here changes a gate definition: cells, clusters, lumens, entombed fraction and the mortar share come straight from measure.ts.
// "nuclei" is a page-only count (not a gate measure): core-mask (C1 + C2 >= 5) components of >= 3 sites that lie inside a shell droplet.
import type { Snapshot } from "./kernel.ts";
import { ClusterTracker, GATES, labelComponents, shellDroplets, summarize, trackEvents, type SnapDroplets, type SnapSummary } from "./measure.ts";

export interface Live {
  step: number;
  summary: SnapSummary;
  divisions: number;
  merges: number;
  nuclei: number;
  /** shell droplets that hold two or more nuclei */
  multiNuclei: number;
  clusters3: number;
  matFlag: boolean;
  lumens: number;
  entombedFrac: number;
  /** sum M / T (matter share held as mortar) */
  mFrac: number;
  maxAbsResidual: number;
  siteOk: boolean;
}

export function nucleiPerBody(s: Snapshot, sd: SnapDroplets): { nuclei: number; multi: number } {
  const n = s.C1.length;
  const core = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (s.C1[i] + s.C2[i] >= GATES.droplet.coreMask) core[i] = 1;
  const cc = labelComponents(core);
  const body = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const l = cc.label[i];
    if (l && cc.sizes[l] >= GATES.droplet.coreCompMin && !body.has(l)) body.set(l, sd.label[i]);
  }
  const per = new Map<number, number>();
  let nuclei = 0;
  for (const b of body.values()) if (b && sd.byId.has(b)) { per.set(b, (per.get(b) ?? 0) + 1); nuclei++; }
  let multi = 0;
  for (const c of per.values()) if (c >= 2) multi++;
  return { nuclei, multi };
}

export class LiveTracker {
  private series: SnapDroplets[] = [];
  private clusterTracker = new ClusterTracker();
  private events = { divisions: 0, merges: 0 };
  private last: Omit<Live, "maxAbsResidual" | "siteOk" | "divisions" | "merges"> | null = null;
  maxRes = 0;
  siteOk = true;

  /** Feed one snapshot (call at step 0 and every SNAP_EVERY steps). */
  feed(sn: Snapshot): void {
    const sd = shellDroplets(sn);
    this.series.push(sd);
    const cs = this.clusterTracker.feed(sn, sd);
    const nu = nucleiPerBody(sn, sd);
    this.last = { step: sn.step, summary: summarize(sn, sd), nuclei: nu.nuclei, multiNuclei: nu.multi, clusters3: cs.clusters3, matFlag: cs.matFlag, lumens: cs.lumens, entombedFrac: cs.entombedFrac, mFrac: cs.mFrac };
    // the whole-series tracker is the costly part: refresh it every fifth snapshot
    if (this.series.length % 5 === 1 || this.series.length < 3) {
      const ev = trackEvents(this.series);
      this.events = { divisions: ev.divisions.reduce((a, d) => a + d.count, 0), merges: ev.mergesNet };
    }
  }

  /** Conservation bookkeeping, per step. */
  note(residual: number, siteOk: boolean): void {
    const r = Math.abs(residual);
    if (r > this.maxRes) this.maxRes = r;
    if (!siteOk) this.siteOk = false;
  }

  live(): Live {
    return { ...this.last!, ...this.events, maxAbsResidual: this.maxRes, siteOk: this.siteOk };
  }
}
