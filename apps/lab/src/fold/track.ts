// Fold world: division and lineage tracking between consecutive censuses (BARS "Divisions", S4). Streaming: the
// tracker holds only the previous census's bead-to-body map and its body summaries, plus one small record per
// lineage, so a long run can be tracked census by census from saved snapshots.
//
// Conventions.
// - Bodies are matched by W bead slots. A body's key (smallest bead index) is not an identity: it changes when that
//   bead dies. The identity is the lineage id assigned here (integers from 1).
// - Descent: a body descends from the previous body that owned the largest number of its slots, counted over slots
//   that were in some body at both censuses (beads born since are ignored), provided that body holds at least 50% of
//   them. Otherwise the body is an orphan: a new founder lineage, reported (it should not happen in the kernel).
// - A previous body with one descendant carries its lineage on. With two or more descendants each holding at least
//   20% of its surviving slots (slots of it now in any body) it DIVIDED: every daughter gets a new lineage with a
//   parent link and the parent lineage ends (fate 'divided'). Descendants under 20% are fragments: new lineages with
//   a parent link, listed apart and never counted as divisions; if fewer than two descendants reach 20%, the largest
//   descendant carries the lineage on and the rest are fragments.
// - A previous body with no descendant ended. If at least 50% of its beads at the previous census are now in one body
//   that descends from another, it MERGED into that body (fate 'merged'); otherwise it DIED (fate 'died').
// - Slot reuse: the kernel hands freed slots to new beads of any kind. A few reused slots in a large body neither make
//   a parent (the 50% rule) nor a merge (the dead body's 50% rule). A body whose slots are reused wholesale by one
//   other body between two censuses would read as a merge; that is reported, not hidden.

import { beadOwner, findLoops, type Body, type Census } from './measure.ts';
import { type Snapshot } from './types.ts';

export interface BodySummary {
  key: number;
  lineage: number;
  step: number;
  beads: number;
  grains: { A: number; B: number };
  /** Excess perimeter of the smoothed loop (`shape.eSmooth`). */
  E: number;
  genes: number[];
}

export interface DivisionEvent {
  step: number;
  parent: number;
  daughters: number[];
  /** The parent body at the previous census, and the daughters at this one. */
  parentCensus: BodySummary;
  daughterCensus: BodySummary[];
  /** Share of the parent's surviving slots each daughter holds, in `daughters` order. */
  shares: number[];
}

export interface FragmentEvent {
  step: number;
  parent: number;
  lineage: number;
  share: number;
}

export interface MergeEvent {
  step: number;
  /** The lineage that ended and the lineage of the body it ended up in. */
  from: number;
  into: number;
  /** Share of `from`'s beads at the previous census now in `into`. */
  share: number;
}

export interface DeathEvent {
  step: number;
  lineage: number;
  last: BodySummary;
}

export interface TrackEvents {
  step: number;
  divisions: DivisionEvent[];
  fragments: FragmentEvent[];
  merges: MergeEvent[];
  deaths: DeathEvent[];
  /** Bodies with no parent: every body at the first census, orphans after it. */
  founders: number[];
  /** Lineage id of every body at this census, in census order (join census rows to lineages with it). */
  bodies: { key: number; lineage: number }[];
}

export interface LineageRecord {
  id: number;
  parent: number | null;
  /** Root of the parent chain (itself for a founder). */
  founder: number;
  /** Step of the census it first appeared at, and the last census it was seen at. */
  born: number;
  lastSeen: number;
  /** Step of the first census it was absent at (divided, merged or died), if it has ended. */
  died?: number;
  fate?: 'divided' | 'merged' | 'died';
}

function summary(b: Body, lineage: number, step: number): BodySummary {
  return { key: b.key, lineage, step, beads: b.beads, grains: { ...b.grains }, E: b.shape.eSmooth, genes: b.genes.slice() };
}

export class BodyTracker {
  private owner: Int32Array = new Int32Array(0);
  /** Previous census: body key -> { lineage, summary }. */
  private prev = new Map<number, BodySummary>();
  private records = new Map<number, LineageRecord>();
  private divisionLog: DivisionEvent[] = [];
  private nextId = 1;
  private lastStep: number | null = null;

  /** Feed censuses in step order; `c` must be the census of `s`. */
  update(s: Snapshot, c: Census): TrackEvents {
    if (c.step !== s.step) throw new Error(`BodyTracker: census step ${c.step} is not snapshot step ${s.step}`);
    if (this.lastStep !== null && s.step <= this.lastStep) throw new Error(`BodyTracker: step ${s.step} after ${this.lastStep}`);
    const loops = findLoops(s);
    const owner = beadOwner(s, loops);
    const byKey = new Map(c.bodies.map((b) => [b.key, b]));
    if (loops.length !== c.bodies.length || loops.some((L) => !byKey.has(L.key))) {
      throw new Error('BodyTracker: census bodies do not match the snapshot loops');
    }
    const ev: TrackEvents = { step: s.step, divisions: [], fragments: [], merges: [], deaths: [], founders: [], bodies: [] };

    // Overlap: ov.get(prevKey).get(curKey) = slots owned by prevKey before and curKey now.
    const ov = new Map<number, Map<number, number>>();
    const shared = new Map<number, number>(); // per current body: slots that had any previous owner
    for (const L of loops) {
      let n = 0;
      for (const i of L.beads) {
        const p = i < this.owner.length ? this.owner[i] : -1;
        if (p < 0) continue;
        n++;
        let row = ov.get(p);
        if (!row) ov.set(p, (row = new Map()));
        row.set(L.key, (row.get(L.key) ?? 0) + 1);
      }
      shared.set(L.key, n);
    }

    // Descent: each current body picks its parent.
    const parentOf = new Map<number, number>();
    for (const L of loops) {
      const n = shared.get(L.key)!;
      if (n === 0) continue;
      let best = -1, bestN = 0;
      for (const [p, row] of ov) {
        const k = row.get(L.key) ?? 0;
        if (k > bestN || (k === bestN && k > 0 && p < best)) { best = p; bestN = k; }
      }
      if (best >= 0 && bestN * 2 >= n) parentOf.set(L.key, best);
    }
    const children = new Map<number, number[]>();
    for (const [k, p] of parentOf) {
      let list = children.get(p);
      if (!list) children.set(p, (list = []));
      list.push(k);
    }

    const lineageOf = new Map<number, number>();
    const newLineage = (parent: number | null): number => {
      const id = this.nextId++;
      const founder = parent === null ? id : this.records.get(parent)!.founder;
      this.records.set(id, { id, parent, founder, born: s.step, lastSeen: s.step });
      return id;
    };
    const end = (id: number, fate: 'divided' | 'merged' | 'died') => {
      const r = this.records.get(id)!;
      r.died = s.step;
      r.fate = fate;
    };

    const pendingMerges: { from: number; intoKey: number; share: number }[] = [];
    for (const [pKey, prev] of this.prev) {
      const kids = children.get(pKey) ?? [];
      const row = ov.get(pKey);
      let surv = 0;
      if (row) for (const k of row.values()) surv += k;
      const share = (k: number) => (surv > 0 ? (row?.get(k) ?? 0) / surv : 0);
      if (kids.length === 0) {
        // Merge if half its beads are now in one body (that descends from someone else); else death.
        let into = -1, intoN = 0;
        if (row) for (const [k, n] of row) if (n > intoN) { into = k; intoN = n; }
        if (into >= 0 && intoN * 2 >= prev.beads) {
          pendingMerges.push({ from: prev.lineage, intoKey: into, share: intoN / prev.beads });
          end(prev.lineage, 'merged');
        } else {
          ev.deaths.push({ step: s.step, lineage: prev.lineage, last: prev });
          end(prev.lineage, 'died');
        }
        continue;
      }
      kids.sort((a, b) => share(b) - share(a) || a - b);
      const big = kids.filter((k) => share(k) >= 0.2);
      if (big.length >= 2) {
        const ids = big.map(() => newLineage(prev.lineage));
        big.forEach((k, q) => lineageOf.set(k, ids[q]));
        end(prev.lineage, 'divided');
        ev.divisions.push({
          step: s.step, parent: prev.lineage, daughters: ids, parentCensus: prev,
          daughterCensus: big.map((k, q) => summary(byKey.get(k)!, ids[q], s.step)), shares: big.map(share),
        });
      } else {
        lineageOf.set(kids[0], prev.lineage);
      }
      for (const k of kids) {
        if (lineageOf.has(k)) continue;
        const id = newLineage(prev.lineage);
        lineageOf.set(k, id);
        ev.fragments.push({ step: s.step, parent: prev.lineage, lineage: id, share: share(k) });
      }
    }
    for (const L of loops) {
      if (lineageOf.has(L.key)) continue;
      const id = newLineage(null);
      lineageOf.set(L.key, id);
      ev.founders.push(id);
    }
    for (const m of pendingMerges) {
      ev.merges.push({ step: s.step, from: m.from, into: lineageOf.get(m.intoKey)!, share: m.share });
    }

    const next = new Map<number, BodySummary>();
    for (const b of c.bodies) {
      const id = lineageOf.get(b.key)!;
      this.records.get(id)!.lastSeen = s.step;
      next.set(b.key, summary(b, id, s.step));
      ev.bodies.push({ key: b.key, lineage: id });
    }
    this.prev = next;
    this.owner = owner;
    this.lastStep = s.step;
    this.divisionLog.push(...ev.divisions);
    return ev;
  }

  lineage(id: number): LineageRecord | undefined {
    const r = this.records.get(id);
    return r && { ...r };
  }

  /** Every division so far, in order. */
  divisions(): DivisionEvent[] {
    return this.divisionLog.slice();
  }

  /**
   * Divisions whose daughters were all still alive `tLive` steps after the division (seen at a census at or after
   * step + tLive), or had themselves divided by then. A division less than `tLive` before the last census fed in
   * cannot be confirmed yet and is not returned.
   */
  confirmedDivisions(tLive: number): DivisionEvent[] {
    return this.divisionLog.filter((d) =>
      d.daughters.every((id) => {
        const r = this.records.get(id)!;
        return r.lastSeen >= d.step + tLive || r.fate === 'divided';
      }),
    );
  }
}
