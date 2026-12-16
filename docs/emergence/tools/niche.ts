// Label-free niche measures shared by every round.
// A "meal" is one unit of matter entering one body. Its resource state is
// the food type crossed with the depth band where the bite happened.
// Nothing here looks at a species label or a gene.

export const BANDS = 4;
export type Use = Map<number, Float64Array>; // individual id -> units per state

export function record(
  use: Use,
  id: number,
  state: number,
  states: number,
  amount = 1,
) {
  let row = use.get(id);
  if (!row) use.set(id, (row = new Float64Array(states)));
  row[state] += amount;
}

const entropy = (p: ArrayLike<number>, total: number) => {
  let h = 0;
  for (let i = 0; i < p.length; i++)
    if (p[i] > 0) h -= (p[i] / total) * Math.log(p[i] / total);
  return h;
};

// Total niche width, the within-individual part, and their difference: the
// information (in nats) that knowing the eater gives about what and where
// it ate. exp() of that is an effective number of distinct feeding guilds.
// Individuals with fewer than `least` units are left out so that one lucky
// bite does not look like a specialist.
export function partition(use: Use, least = 20) {
  let states = 0;
  for (const row of use.values()) states = row.length;
  const pooled = new Float64Array(states);
  let total = 0,
    within = 0,
    n = 0;
  for (const row of use.values()) {
    let sum = 0;
    for (const v of row) sum += v;
    if (sum < least) continue;
    n++;
    total += sum;
    for (let i = 0; i < states; i++) pooled[i] += row[i];
  }
  if (!n) return { n: 0, width: 0, within: 0, between: 0, guilds: 1, pooled };
  for (const row of use.values()) {
    let sum = 0;
    for (const v of row) sum += v;
    if (sum < least) continue;
    within += (sum / total) * entropy(row, sum);
  }
  const width = entropy(pooled, total);
  const between = Math.max(0, width - within);
  return { n, width, within, between, guilds: Math.exp(between), pooled };
}

// The same partition with eaters grouped by any label (kind, family, cluster).
export function grouped(use: Use, label: (id: number) => number, least = 20) {
  const groups: Use = new Map();
  for (const [id, row] of use) {
    const k = label(id);
    let g = groups.get(k);
    if (!g) groups.set(k, (g = new Float64Array(row.length)));
    for (let i = 0; i < row.length; i++) g[i] += row[i];
  }
  return partition(groups, least);
}

// The same information for unit rows held in typed arrays: unit `u` entered
// eater `row[u]` in resource state `label[u]`. Used where the labels are
// shuffled many times. Returns the effective number of guilds.
export function guildsOf(
  row: Int32Array,
  label: Int32Array,
  rows: number,
  states: number,
) {
  const count = new Float64Array(rows * states),
    size = new Float64Array(rows),
    pooled = new Float64Array(states);
  for (let u = 0; u < row.length; u++) {
    count[row[u] * states + label[u]]++;
    size[row[u]]++;
    pooled[label[u]]++;
  }
  const total = row.length;
  if (!total) return 1;
  let within = 0;
  for (let r = 0; r < rows; r++)
    if (size[r])
      within +=
        (size[r] / total) *
        entropy(count.subarray(r * states, (r + 1) * states), size[r]);
  return Math.exp(Math.max(0, entropy(pooled, total) - within));
}
