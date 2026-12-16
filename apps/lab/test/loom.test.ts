import { describe, it, expect } from "vitest";
import { clockKey, code, create as plant, mix, step as cascade } from "../src/recursive/cascade/kernel.ts";
import { BLANK, COST, EMPTY, SIZE, SLOTS, bridge, create, edit, index, lifetime, span, step, turn, type World } from "../src/loom/kernel.ts";
import { ancestry, remember } from "../src/loom/history.ts";
import { census } from "../src/loom/observe.ts";
import { advance, bestBridge, fork, recent, start } from "../src/loom/run.ts";

function same(a: ArrayBufferView, b: ArrayBufferView) {
  const bytes = (v: ArrayBufferView) => Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  expect(bytes(a).equals(bytes(b))).toBe(true);
}
function samePhysics(a: World, b: World) {
  expect(a.tick).toBe(b.tick);
  expect(a.marked).toBe(b.marked);
  same(a.current.table, b.current.table);
  same(a.current.age, b.current.age);
  same(a.wires.to, b.wires.to);
  same(a.wires.until, b.wires.until);
}
function plantedBridge() {
  const w = create(1,true);
  w.tick = 1;
  w.current.table.fill(BLANK);
  w.current.age.fill(COST);
  w.marked = 2;
  let i = 0;
  for (; i < SIZE; i++) {
    const mask = mix(mix(clockKey(w.seed,2) ^ i) ^ 0xa93cd315);
    if ((mask & 255) < 248 && ((mask >>> 8) & 255) < 248) break;
  }
  const x = i % 96, y = Math.floor(i / 96);
  const a = index(x-7,y), b = index(x+7,y);
  const g = w.wires;
  for (const [s,j] of [[2*i,a],[2*i+1,b]]) {
    w.current.age[j] = 0;
    w.current.table[j] = j === a ? code(0,1) : code(1,2);
    g.to[s] = j;
    g.born[s] = 1;
    g.until[s] = 2;
    g.depth[s] = 1;
    g.length[s] = 7;
    remember(w.history!,s,j,index(x,y+1),0,1);
  }
  return { w, i, a, b };
}

describe("Loom", () => {
  it("reduces exactly to balanced Cascade without sockets, including mutation and fading", () => {
    const base = plant(1), local = create(1), empty = create(1);
    for (let n = 0; n < 1024; n++) {
      cascade(base,{ control:false,mutate:true,balanced:true });
      step(local,"local");
      step(empty,"fixed");
    }
    expect(base.totals.mutations).toBeGreaterThan(0);
    expect(base.totals.fades).toBeGreaterThan(0);
    samePhysics(local,empty);
    same(local.current.table,base.current.table);
    same(local.current.age,base.current.age);
    same(local.current.origin,base.current.origin);
    expect(local.totals).toMatchObject(base.totals);
    expect(census(local).links).toBe(0);
  });

  it("wraps and turns without changing distance or duplicating endpoints", () => {
    const i = index(95,0), seen = new Set<number>();
    let errors = 0;
    for (let j = 0; j < SIZE; j++) {
      const k = turn(i,j);
      seen.add(k);
      if (span(i,k) !== span(i,j) || turn(i,turn(i,turn(i,k))) !== j) errors++;
    }
    expect(errors).toBe(0);
    expect(seen.size).toBe(SIZE);
    expect(span(i,index(0,95))).toBe(1);
  });

  it("joins two wired inputs on their last tick, credits the parents and delays the child", () => {
    const { w,i,a,b } = plantedBridge();
    const decay = structuredClone(w), lateral = structuredClone(w);
    step(w,"live",false);
    step(decay,"decay",false);
    step(lateral,"lateral",false);
    expect(w.current.table[i]).toBe(code(0,2));
    expect(w.totals).toMatchObject({ products:1, built:1, joined:1, proven:0, extended:2, enabled:1 });
    const g = w.wires, s = g.to[2*a] === b ? 2*a : 2*b;
    expect(g.to[s]).toBe((s >> 1) === a ? b : a);
    expect(g.until[s]).toBe(2+lifetime(14));
    expect(g.paid[s]).toBe(0);
    expect(g.uses[s]).toBe(0);
    expect(bridge(g,s)).toBe(true);
    expect(g.length[s]).toBe(14);
    expect(g.depth[s]).toBe(2);
    expect(g.until[2*i]).toBeGreaterThan(2);
    expect(decay.wires.to[2*i]).toBe(EMPTY);
    expect(decay.wires.to[s]).toBe(g.to[s]);
    expect(lateral.wires.length[s]).toBe(14);
    expect(lateral.wires.to[s]).not.toBe(g.to[s]);
    expect(ancestry(w.history!,s,2).edges.map(e=>e.at)).toEqual([2,1,1]);
    edit(w,"cut",i,0);
    expect(ancestry(w.history!,s,2).edges.length).toBe(3);
  });

  it("does not make wires for a copy, a blocked composition or an unchanged write", () => {
    for (const kind of ["copy","blocked","same"]) {
      const {w,i,a} = plantedBridge();
      if (kind === "copy") w.current.table[a] = code(1,1);
      if (kind === "blocked") w.current.table[a] = code(0,2);
      if (kind === "same") { w.current.table[i] = code(0,2); w.marked++; }
      step(w,"live",false);
      expect(w.totals.products).toBe(0);
      expect(census(w).links).toBe(0);
    }
  });

  it("resets payment and provenance on socket reuse", () => {
    const {w,a,b} = plantedBridge();
    for (const s of [a*2,b*2]) {
      w.wires.uses[s] = 4;
      w.wires.paid[s] = 1;
      w.wires.observed[s] = 1;
      w.wires.firstUse[s] = 1;
    }
    step(w,"live",false);
    const g = w.wires, slot = g.to[2*a] === b ? 2*a : 2*b;
    expect(g.born[slot]).toBe(2);
    expect(g.firstUse[slot] + g.uses[slot] + g.paid[slot] + g.observed[slot]).toBe(0);
  });

  it("traces real later use, preserves socket and tile budgets, and leaves observer data out of physics", () => {
    const a = create(1,true);
    while (a.tick < 1024) step(a);
    const { wires:g } = a;
    const s = bestBridge(a);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(g.firstUse[s]).toBeGreaterThan(g.born[s]);
    const family = ancestry(a.history!,s,2);
    expect(family.edges).toHaveLength(3);
    const [main,left,right] = family.edges;
    expect(left.owner).toBe(main.writer);
    expect(right.owner).toBe(main.writer);
    expect(new Set([left.peer,right.peer])).toEqual(new Set([main.owner,main.peer]));
    expect(Math.max(left.at,right.at)).toBeLessThan(main.at);
    let errors = 0;
    for (let k=0;k<SLOTS;k++) {
      if (g.to[k] === EMPTY) continue;
      if (g.to[k] === g.to[k^1] || g.to[k] >= SIZE || span(k>>1,g.to[k]) <= 1 ||
          g.until[k] <= a.tick || g.until[k] > a.tick+lifetime(g.length[k])) errors++;
    }
    expect(errors).toBe(0);
    expect(census(a).links).toBe(a.totals.built-a.totals.expired);
    expect(a.current.table.filter(v=>v!==BLANK)).toHaveLength(a.marked);
    const b = structuredClone(a);
    b.history = undefined;
    b.current.origin.fill(0);
    for (const [name,arr] of Object.entries(b.wires)) if (!["to","until"].includes(name)) arr.fill(0);
    for (let n = 0; n < 70; n++) { step(a); step(b); }
    samePhysics(a,b);
  });

  it("matches attempted sites, isolates the driver and replays a split", () => {
    const r = start(11);
    while (r.a.tick < 384) advance(r);
    fork(r,"turned");
    const saved = structuredClone(r);
    step(r.b!,"turned",true,r.a);
    samePhysics(r.a,saved.a);
    for (const k of Object.keys(r.a.wires) as (keyof typeof r.a.wires)[]) same(r.a.wires[k],saved.a.wires[k]);
    expect(()=>step(r.b!,"turned",true,r.a)).toThrow();
    step(r.a);
    advance(saved);
    for (let t=0;t<128;t++) { advance(r); advance(saved); }
    expect(r.a.totals.attempts).toBe(r.b!.totals.attempts);
    samePhysics(r.a,saved.a);
    samePhysics(r.b!,saved.b!);
    expect(r.b!.totals).toEqual(saved.b!.totals);
    expect(r.b!.totals.carried).not.toBe(r.a.totals.carried);
  });

  it("forks equal rules exactly and cuts only the selected reader's sockets", () => {
    const r = start(23);
    while (r.a.tick < 384) advance(r);
    fork(r,"live");
    for (let t=0;t<20;t++) advance(r);
    const b = r.b!;
    samePhysics(r.a,b);
    const i = bestBridge(r.a)>>1;
    const removed = edit(b,"cut",i,0);
    expect(removed).toBeGreaterThan(0);
    same(r.a.current.table,b.current.table);
    same(r.a.current.age,b.current.age);
    expect(census(r.a).links-census(b).links).toBe(removed);
    edit(b,"erase",0);
    edit(b,"spark",SIZE-1);
    expect(b.current.table.filter(v=>v!==BLANK)).toHaveLength(b.marked);
  });
});

it("records the window, including the first eviction, and replays sideways as the primary", () => {
  const r = start(73);
  r.sideways = true;
  fork(r,"lateral");
  const w = create(73);
  let reach = 0, before = 0;
  for (let n=1; n<=1040; n++) {
    advance(r);
    step(w);
    if (n === 16) before = w.totals.products;
    if (n > 16) reach = Math.max(reach,w.lastReach);
  }
  samePhysics(r.b!,w);
  expect(recent(r.b!,r.second)).toMatchObject({reach,products:w.totals.products-before});
  expect(r.a.totals.products).not.toBe(w.totals.products);
  const s = bestBridge(r.a);
  const g = r.a.wires;
  const i = s >> 1;
  const quarter = turn(i,g.donor[s]);
  expect([quarter,turn(i,turn(i,quarter))]).toContain(g.to[s]);
  const [main,left,right] = ancestry(r.a.history!,s,2).edges;
  expect(new Set([left.peer,right.peer])).toEqual(new Set([main.owner,g.donor[s]]));
});
