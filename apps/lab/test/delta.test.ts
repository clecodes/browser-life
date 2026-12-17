import { describe, it, expect } from "vitest";
import { distance } from "../src/neritic/braid";
import { tank, type Body } from "../src/neritic/model";
import {DAY} from "../src/tidepool/water";

describe("Neritic IV",()=>{
 it("uses only the two surviving positions, including a one-plate fallback",()=>{
  const m={lobes:[1,2],fabric:[0,3]} as Body;
  expect(distance(m,31,"live",4*DAY,12)).toBe(1)
  expect(distance(m,31,"live",4*DAY+1,12)).toBe(2)
  expect(distance(m,32,"clone",4*DAY+1,12)).toBe(1)
  m.lobes.pop()
  expect(distance(m,32,"live",4*DAY+1,12)).toBe(1)
 })
 it("shares the actual pre-fork state and closes both ledgers",()=>{
  const tanks=[tank(31,3178,"live"),tank(32,3178,"clone")]
  for(const g of tanks)for(let t=0;t<4*DAY;t++){g.step();g.check()}
  const [a,b]=tanks
  expect(a.movers).toEqual(b.movers)
  expect(a.snow).toEqual(b.snow)
  expect(a.fixed).toEqual(b.fixed)
 },60000)
})
