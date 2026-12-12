import {
  W,
  H,
  L,
  X,
  Y,
  Z,
  cell,
  clip,
  cos,
  sin,
  key,
  type Point,
} from "./water.ts";
import {
  R,
  arc,
  dist2,
  members,
  other,
  record,
  unlink,
  type Grain,
  type Tank,
} from "./matter.ts";

// Consecutive ports turn 60 degrees in a local plane. Each term in the
// rotation is Q10, rounded back to integer coordinates before the next.
export function spoke(g: Grain, offset = 0) {
  const a = g.turn + offset;
  const x = cos(a) >> 2,
    y = (sin(a) * cos(g.tilt)) >> 12,
    z = (sin(a) * sin(g.tilt)) >> 12;
  return {
    x: (cos(g.yaw) * x + sin(g.yaw) * z) >> 10,
    y,
    z: (cos(g.yaw) * z - sin(g.yaw) * x) >> 10,
  };
}

const around = Array.from({ length: X * Y * Z }, (_, i) => {
  const cells: number[] = [];
  const x = i % X,
    z = Math.floor(i / X) % Z,
    y = Math.floor(i / (X * Z));
  for (let j = Math.max(0, y - 1); j <= Math.min(y + 1, Y - 1); j++)
    for (let k = Math.max(0, z - 1); k <= Math.min(z + 1, Z - 1); k++)
      for (let a = Math.max(0, x - 1); a <= Math.min(x + 1, X - 1); a++)
        cells.push(a + X * (k + Z * j));
  return cells;
});
export function bins(grains: Grain[]) {
  const buckets: Grain[][] = Array.from({ length: around.length }, () => []);
  for (const g of grains) buckets[cell(g)].push(g);
  return buckets;
}
export function near(b: Grain[][], p: Point, each: (q: Grain) => void) {
  for (const i of around[cell(p)]) for (const q of b[i]) each(q);
}

// Reconstruct a free arc on the end of another, with one rigid fit.
// Reject folds onto occupied sites, large snap corrections and walls.
function fit(s: Tank, tail: Grain, head: Grain) {
  const left = arc(tail),
    right = arc(head);
  if (left[0] === head) return false;
  const sign = left.length >= right.length ? 1 : -1;
  const fixed = sign > 0 ? tail : head,
    moving = sign > 0 ? right : left.reverse();
  const base = spoke(fixed),
    points: Point[] = [];
  for (let k = 0; k < moving.length; k++) {
    const r = spoke(fixed, sign * (k + 1) * 60);
    const p = {
      x: fixed.x + r.x - base.x,
      y: fixed.y + r.y - base.y,
      z: fixed.z + r.z - base.z,
    };
    if (
      p.x < R ||
      p.y < R ||
      p.z < R ||
      p.x > W - R ||
      p.y > H - R ||
      p.z > L - R ||
      dist2(p, moving[k]) > 760 ** 2
    )
      return false;
    // Earlier fits may have moved grains across water cells.
    if (
      s.grains.some(
        (q) => !moving.includes(q) && dist2(p, q) < (2 * R - 8) ** 2,
      )
    )
      return false;
    const peer = other(moving[k]);
    if (
      peer &&
      (dist2(peer, p) > 650 ** 2 || (sign > 0 ? left : right).includes(peer))
    )
      return false;
    points.push(p);
  }
  moving.forEach((p, k) =>
    Object.assign(p, points[k], {
      yaw: fixed.yaw,
      tilt: fixed.tilt,
      turn: (fixed.turn + 720 + sign * (k + 1) * 60) % 360,
    }),
  );
  if (!members(tail).has(head)) s.counts.rimJoins++;
  tail.next = head;
  head.prev = tail;
  tail.rimAt = s.tick;
  return true;
}

function faces(p: Grain, q: Grain) {
  const n = spoke(p);
  return (q.x - p.x) * n.x + (q.y - p.y) * n.y + (q.z - p.z) * n.z > 15000;
}
export function dock(s: Tank) {
  const b = bins(s.grains),
    touched = new Set<Grain>();
  for (const p of s.grains) {
    if (p.next || p.cool || touched.has(p)) continue;
    const first = arc(p)[0];
    if (first !== p && !first.cool && dist2(p, first) < 278 ** 2) {
      // Only accept closure if the forward port actually points at the head.
      const r = spoke(p),
        f = spoke(p, 60);
      if (
        dist2(first, {
          x: p.x + f.x - r.x,
          y: p.y + f.y - r.y,
          z: p.z + f.z - r.z,
        }) <
        16 ** 2
      ) {
        first.prev = p;
        p.next = first;
        p.rimAt = s.tick;
        s.counts.closed++;
        record(s, "close", p, first);
        continue;
      }
    }
    near(b, p, (q) => {
      if (
        q === p ||
        p.next ||
        q.prev ||
        q.cool ||
        touched.has(q) ||
        dist2(p, q) > 408 ** 2
      )
        return;
      if (fit(s, p, q)) for (const g of arc(p)) touched.add(g);
    });
  }
  // A charged, doubly occupied site may reach outside the arc. No level
  // count, component size or ring test gates the next attachment.
  const after = bins(s.grains);
  for (const p of s.grains) {
    if (
      !p.prev ||
      !p.next ||
      p.joint ||
      p.cool ||
      p.flash !== 12 ||
      p.prev.joint ||
      p.next.joint
    )
      continue;
    near(after, p, (q) => {
      if (
        p.joint ||
        !q.prev ||
        !q.next ||
        q.joint ||
        q.cool ||
        q === p ||
        dist2(p, q) > 492 ** 2
      )
        return;
      if (
        q.prev.joint ||
        q.next.joint ||
        !faces(p, q) ||
        !faces(q, p) ||
        arc(p).includes(q)
      )
        return;
      const left = members(p);
      if (!left.has(q)) {
        s.counts.docks++;
        record(s, "dock", p, q, left.size, members(q).size);
      }
      if (left.has(q)) s.counts.repeat++;
      p.joint = q.joint = { a: p, b: q, at: s.tick, strength: 420 };
    });
  }
}

function force(p: Grain, q: Grain, amount: number, d: number) {
  const dx = Math.trunc(((p.x - q.x) * amount) / d),
    dy = Math.trunc(((p.y - q.y) * amount) / d),
    dz = Math.trunc(((p.z - q.z) * amount) / d);
  p.dx += dx;
  p.dy += dy;
  p.dz += dz;
  q.dx -= dx;
  q.dy -= dy;
  q.dz -= dz;
}

function rounded(n: number, d: number) {
  return Math.sign(n) * Math.floor((Math.abs(n) + Math.floor(d / 2)) / d);
}
export function move(s: Tank) {
  const { field: f, grains } = s;
  const b = bins(grains);
  for (const g of grains) {
    const i = cell(g),
      r = key(s.seed, s.tick, g.id);
    const lift =
      ((f.heat[i] - 340) >> 6) +
      ((g.energy * (g.pigment + 4)) >> 7) -
      2 * g.pigment -
      g.food +
      9;
    const target = Math.trunc((H / 2 - g.y) / 174);
    g.dx = rounded(g.dx * 3 + f.u[i] + (r & 31) - ((r >>> 15) & 31), 4);
    g.dy = rounded(
      g.dy * 3 + f.v[i] + lift + target + ((r >> 5) & 31) - ((r >>> 20) & 31),
      4,
    );
    g.dz = rounded(g.dz * 3 + f.w[i] + ((r >> 10) & 31) - ((r >>> 25) & 31), 4);
  }
  for (const p of grains) {
    near(b, p, (q) => {
      if (p.id >= q.id) return;
      const d2 = dist2(p, q);
      if (d2 < 192 ** 2) {
        const d = Math.max(1, Math.floor(Math.sqrt(d2)));
        force(p, q, (192 - d) >> 2, d);
      }
    });
    const j = p.joint;
    if (!j || j.a !== p) continue;
    const q = j.b,
      d = Math.max(1, Math.floor(Math.sqrt(dist2(p, q))));
    const load = Math.max(0, d - 410);
    j.strength -=
      1 +
      (load >> 4) +
      (Math.max(0, Math.max(f.heat[cell(p)], f.heat[cell(q)]) - 600) >> 6);
    if (j.strength <= 0 || d > 650) unlink(s, j);
    else force(p, q, clip((362 - d) >> 2, -56, 56), d);
  }
  const seen = new Set<Grain>();
  for (const g of grains) {
    if (seen.has(g)) continue;
    const list = arc(g),
      a = list[0];
    const r = key(s.seed, s.tick >> 3, a.id + 73091);
    let dx = 0,
      dy = 0,
      dz = 0;
    for (const p of list) {
      seen.add(p);
      dx += p.dx;
      dy += p.dy;
      dz += p.dz;
    }
    const step = (v: number) => clip(rounded(v, list.length), -46, 46);
    dx = step(dx);
    dy = step(dy);
    dz = step(dz);
    const old = spoke(a);
    const yaw = (a.yaw + 360 + (r % 3) - 1) % 360,
      tilt = (a.tilt + 360 + ((r >>> 7) % 3) - 1) % 360;
    const turn = (a.turn + 360 + ((r >>> 15) % 3) - 1) % 360;
    // Pivot on the centroid. A translation at the wall preserves all rim angles.
    let sx = 0,
      sy = 0,
      sz = 0,
      lx = W,
      hx = 0,
      ly = H,
      hy = 0,
      lz = L,
      hz = 0;
    const cx = a.x - old.x,
      cy = a.y - old.y,
      cz = a.z - old.z;
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      p.yaw = yaw;
      p.tilt = tilt;
      p.turn = (turn + 60 * k) % 360;
      const o = spoke(p);
      sx += p.x - cx - o.x;
      sy += p.y - cy - o.y;
      sz += p.z - cz - o.z;
      p.x = cx + o.x;
      p.y = cy + o.y;
      p.z = cz + o.z;
      lx = Math.min(lx, p.x);
      hx = Math.max(hx, p.x);
      ly = Math.min(ly, p.y);
      hy = Math.max(hy, p.y);
      lz = Math.min(lz, p.z);
      hz = Math.max(hz, p.z);
    }
    const mx = clip(dx + step(sx), R - lx, W - R - hx);
    const my = clip(dy + step(sy), R - ly, H - R - hy);
    const mz = clip(dz + step(sz), R - lz, L - R - hz);
    for (const p of list) {
      p.x += mx;
      p.y += my;
      p.z += mz;
      p.dx = dx;
      p.dy = dy;
      p.dz = dz;
    }
  }
}
