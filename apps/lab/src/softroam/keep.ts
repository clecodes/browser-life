/**
 * Keep a Soft Roam world and set it going again: what the page's grown dish and the probes that start from an evolved dish are made of. Not dynamics.
 *
 * A kept world is what differs from a new world of the same settings, so nothing the settings fix is in it, and it can be set going again under other
 * settings (or another seed: other draws from here on). Under its own settings it goes on exactly as the first would have (softroam-keep.test.ts).
 * What wakes is checked: under its own settings its digest must be the one kept, and under others its matter must balance and the kernel's invariants hold.
 * Family records (`kin`, and when each cell was swallowed) are kept for the living and their ancestors only.
 */
import { SwallowLog } from './inner-view.ts';
import { SoftRoamWorld, type SoftRoamConfig } from './kernel.ts';

type Typed = Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Int32Array | Float64Array;
const TYPES = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float64Array } as const;
type Kind = keyof typeof TYPES;
interface Head {
  what: 'soft-roam-kept-1' | 'soft-roam-kept-2';
  cfg: SoftRoamConfig;
  digest: number;
  /** Numbers and plain lists by field, then typed arrays: field, type, whole length, and the values kept from the front (the rest is as in a new world). */
  plain: Record<string, unknown>;
  arrays: { key: string; kind: Kind; length: number; kept: number }[];
  /** The families: the ids kept, in the order of the four lists after the arrays. */
  kin: number;
  /** Pairs overlapping step after step (for the alarm only). */
  pairs?: [number, unknown][];
  swallows: [number, { step: number; into: number }[]][];
}
const ALIGN = 8;
const pad = (n: number): number => Math.ceil(n / ALIGN) * ALIGN;
/** Refilled in every step before they are read, or for the picture of one step only. */
const SCRATCH = /^(cont|tie|sel|pair|spot|slope|proj|events$|ask|got|snap|flowSnap|foodSnap|offsetMap$|touchStore$|takers$|hitCount$|tmp|bodyTmp$|uf$|rootLabel$|tile|swapList$|newTarget|packTouch$)/;

const KIN = ['mother', 'born', 'host', 'split'] as const;
const fields = (w: SoftRoamWorld): Record<string, unknown> => w as unknown as Record<string, unknown>;
/**
 * The blocked-tile tables (the `planBlock` probe) go with the plans, one a plan. Without the key every table is each mode to itself, which the
 * number of plans fixes, so it is not kept and a dish kept before the probe existed wakes with them. With the key the tables are kept and carried.
 */
function setBlocked(world: SoftRoamWorld, tables?: readonly ArrayLike<number>[]): void {
  const kept = tables !== undefined && world.cfg.planBlock !== undefined ? tables : undefined;
  // A table short of a mode, or with a mode that is not one, would pass the digest (a missing entry hashes as 0) and break a later plan copy.
  if (kept !== undefined && (kept.length !== world.plans.length || kept.some((t, p) => t.length !== world.plans[p].length || Array.from(t).some((b) => !Number.isInteger(b) || b < 0 || b >= t.length)))) throw new Error('the blocked tables of a kept world do not fit its plans');
  world.planBlocked.length = 0;
  for (let p = 0; p < world.plans.length; p++) world.planBlocked.push(kept !== undefined ? Uint8Array.from(kept[p]) : Uint8Array.from(world.plans[p], (_, m) => m));
}

export function keepWorld(world: SoftRoamWorld, log?: SwallowLog): Uint8Array {
  const now = fields(world);
  const fresh = fields(new SoftRoamWorld(world.cfg));
  const plain: Head['plain'] = {};
  const arrays: Head['arrays'] = [];
  const parts: Uint8Array[] = [];
  const put = (v: Typed): void => { const b = new Uint8Array(pad(v.byteLength)); b.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); parts.push(b); };
  for (const [key, v] of Object.entries(now)) {
    if (key === 'cfg' || key === 'kin' || SCRATCH.test(key)) continue;
    if (typeof v === 'number') { if (v !== fresh[key]) plain[key] = v; continue; }
    if (ArrayBuffer.isView(v)) {
      const a = v as Typed;
      const b = fresh[key] as Typed;
      let kept = a.length;
      while (kept > 0 && a[kept - 1] === b[kept - 1]) kept--;
      if (kept === 0) continue;
      arrays.push({ key, kind: a.constructor.name as Kind, length: a.length, kept });
      put(a.slice(0, kept));
    } else if (key === 'plans') plain[key] = (v as Uint16Array[]).map((p) => [...p]);
    else if (key === 'planBlocked') { if (world.cfg.planBlock !== undefined) plain[key] = (v as Uint8Array[]).map((t) => [...t]); }
    else if (Array.isArray(v)) { if (JSON.stringify(v) !== JSON.stringify(fresh[key])) plain[key] = v; }
    else if (v instanceof Map && v.size > 0) throw new Error(`keepWorld: ${key} is a map with something in it; only worlds of one-cell bodies are kept`);
  }
  // The living and their ancestors.
  const ids = new Set<number>();
  if (world.jobsOn) for (let c = 0; c < world.cap; c++) if (world.alive[c]) for (let id = world.cid[c]; id > 0 && !ids.has(id); id = world.kin.mother[id] ?? 0) ids.add(id);
  const list = Uint32Array.from(ids).sort();
  put(list);
  for (const k of KIN) put(Uint32Array.from(list, (id) => world.kin[k][id] ?? 0));
  // Older readers ignore bondStretch, so a matching initial digest would conceal a divergent restart.
  const what = world.cfg.bondStretch === undefined ? 'soft-roam-kept-1' : 'soft-roam-kept-2';
  const head: Head = { what, cfg: world.cfg, digest: world.digest(), plain, arrays, kin: list.length, pairs: [...(now.pairRun as Map<number, unknown>)], swallows: log ? log.entries().filter(([id]) => ids.has(id)) : [] };
  const text = new TextEncoder().encode(JSON.stringify(head));
  const at = pad(4 + text.length);
  const out = new Uint8Array(at + parts.reduce((s, p) => s + p.length, 0));
  new DataView(out.buffer).setUint32(0, text.length, true);
  out.set(text, 4);
  let o = at;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** What a new world lays out by its settings and its seed: always the kept world's own, also when it has not changed yet. */
const ALWAYS = new Set(['food', 'reservoir', 'patches', 'scent', 'scentHi', 'scentHiNext']);
const same = (a: Typed, b: Typed): boolean => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

/** Set a kept world going again. `change` replaces settings from here on; the size, the matter and the number of slots cannot change, nor anything the dish as it stands would break. */
export function wakeWorld(bytes: Uint8Array, change: Partial<SoftRoamConfig> = {}): { world: SoftRoamWorld; log: SwallowLog } {
  const { world: was, head } = restore(bytes);
  const cfg = { ...head.cfg, ...change };
  // The high four bits encode link strength in this probe, kinds and toughness elsewhere.
  if ((cfg.bondStretch === undefined) !== (head.cfg.bondStretch === undefined)) throw new Error('a kept world keeps its bondStretch encoding');
  if (head.cfg.roles === true && cfg.roles !== true) throw new Error('a dish with roles keeps them');
  const log = new SwallowLog(head.swallows);
  if ((Object.keys(cfg) as (keyof SoftRoamConfig)[]).every((k) => cfg[k] === head.cfg[k])) return { world: was, log };
  for (const k of ['size', 'matter', 'maxCells'] as const) if (cfg[k] !== head.cfg[k]) throw new Error(`a kept world keeps its ${k}`);
  // Refills hold food already paid for, a patch cycle its tiles and the hull its lists of mates: a dish cannot be woken into or out of any of them.
  for (const k of ['patchRefill', 'patchCycle', 'hull'] as const) if (JSON.stringify(cfg[k]) !== JSON.stringify(head.cfg[k])) throw new Error(`a kept world keeps its ${k}`);
  // Everything that has changed since the dish was founded is carried over; what has not is what the settings fix, and is the new settings'.
  const world = new SoftRoamWorld(cfg);
  const to = fields(world), from = fields(was), fresh = fields(new SoftRoamWorld(head.cfg));
  for (const [key, v] of Object.entries(from)) {
    if (key === 'cfg' || key === 'kin' || SCRATCH.test(key)) continue;
    if (typeof v === 'number') { if (ALWAYS.has(key) || v !== fresh[key]) to[key] = v; }
    else if (ArrayBuffer.isView(v)) { if (ALWAYS.has(key) || !same(v as Typed, fresh[key] as Typed)) (to[key] as Typed).set(v as Typed); }
    else if (key === 'plans') { world.plans.length = 0; for (const p of was.plans) world.plans.push(p); }
    else if (key === 'planBlocked') continue; // set below, once the plans are in
    else if (Array.isArray(v) && JSON.stringify(v) !== JSON.stringify(fresh[key])) to[key] = v;
  }
  setBlocked(world, head.cfg.planBlock !== undefined ? was.planBlocked : undefined);
  for (const k of KIN) { world.kin[k].length = 0; for (const x of was.kin[k]) world.kin[k].push(x); }
  // A dish kept without `roles` wakes with them as a founder starts: two equal splits, no bit of any plan set.
  if (world.rolesOn && !was.rolesOn) for (let c = 0; c < world.cap; c++) for (let k = 0; k < 8; k++) world.twoSplits[c * 8 + k] = world.job[c * 4 + (k & 3)];
  if (cfg.rolesCopy === true && head.cfg.rolesCopy !== true) world.tieAll();
  to.pairRun = from.pairRun;
  // Without scent passes nothing would ever refresh it, and cells would go on steering by the smell of long-gone food.
  if (cfg.scentIters === 0) for (const k of ['scent', 'scentHi', 'scentHiNext']) (to[k] as Uint32Array).fill(0);
  world.checkInvariants();
  if (world.census().residual !== 0) throw new Error('a kept world lost matter on waking');
  return { world, log };
}

/** The world exactly as it was kept, under its own settings. */
function restore(bytes: Uint8Array): { world: SoftRoamWorld; head: Head } {
  const buffer = bytes.byteOffset % ALIGN === 0 ? bytes : bytes.slice();
  const n = new DataView(buffer.buffer, buffer.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(buffer.subarray(4, 4 + n))) as Head;
  if (head.what !== (head.cfg?.bondStretch === undefined ? 'soft-roam-kept-1' : 'soft-roam-kept-2')) throw new Error('not a kept Soft Roam world');
  // Two rules tried in climb 3 and taken out again: a dish grown under one would go on as another world.
  for (const k of ['bodyWasteShare', 'ownWasteFirst']) if (k in head.cfg) throw new Error(`this kept world was grown with ${k}, which this kernel does not have`);
  const world = new SoftRoamWorld(head.cfg);
  const to = fields(world);
  let o = pad(4 + n);
  const take = (kind: Kind, count: number): Typed => {
    const T = TYPES[kind];
    const v = new T(buffer.buffer as ArrayBuffer, buffer.byteOffset + o, count);
    o += pad(v.byteLength);
    return v;
  };
  for (const [key, v] of Object.entries(head.plain)) {
    if (!(key in to)) throw new Error(`a kept world has ${key}, which this kernel does not`);
    // The list of plans is the world's own: filled, not replaced.
    if (key === 'plans') { world.plans.length = 0; for (const p of v as number[][]) world.plans.push(Uint16Array.from(p)); } else if (key !== 'planBlocked') to[key] = v;
  }
  setBlocked(world, head.plain.planBlocked as number[][] | undefined);
  for (const a of head.arrays) {
    const dst = to[a.key];
    if (!ArrayBuffer.isView(dst) || dst.constructor.name !== a.kind || (dst as Typed).length !== a.length) throw new Error(`a kept world's ${a.key} does not fit this kernel`);
    (dst as Typed).set(take(a.kind, a.kept));
  }
  const ids = take('Uint32Array', head.kin);
  for (const k of KIN) {
    const v = take('Uint32Array', head.kin);
    const all = new Array<number>(world.nextCid).fill(0);
    for (let i = 0; i < ids.length; i++) all[ids[i]] = v[i];
    world.kin[k].length = 0;
    for (const x of all) world.kin[k].push(x);
  }
  if (head.pairs) to.pairRun = new Map(head.pairs);
  if (world.digest() !== head.digest) throw new Error('a kept world did not wake as it was');
  return { world, head };
}
