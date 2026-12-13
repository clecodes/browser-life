// deno run --no-lock docs/dividend-2026-12-13/check.ts
// Synthetic populations exercise the inference separately from the dynamics.
import { deepStrictEqual as equal, ok, throws } from "node:assert/strict";
import { type Metrics, report, type Row } from "./report.ts";

function act(donor: number, recipient: number): Metrics {
  return {
    act: 1,
    same: 1,
    different: 0,
    unknown: 0,
    together: 1,
    weak: 0,
    donor,
    recipient,
    donorDirect: +!!donor,
    recipientDirect: +!!recipient,
    donorDeep: Math.max(0, donor - 1),
    recipientDeep: Math.max(0, recipient - 1),
    donorAll: donor + 1,
    recipientAll: recipient + 1,
    donorLate: 0,
    recipientLate: 0,
    donorFlash: 1,
    recipientFlash: 1,
    both: 1,
    rims: 1,
  };
}
function world(on: number, off: number, late = on + off, nowOn = on): Metrics {
  return {
    on,
    off,
    late,
    nowOn,
    onAll: on,
    offAll: off,
    acts: 0,
    same: 0,
    different: 0,
    unknown: 0,
    rims: 1,
    flips: 0,
    weak: 0,
    births: late,
  };
}

function seedRow(seed: number): Row {
  const silent = (): Row["silent"]["whole"] => [world(36, 12), world(12, 36)];
  const active = () => ({
    ...world(48, 0, 72, 54),
    onAll: 52,
    offAll: 12,
    acts: 2,
    same: 1,
    different: 1,
    weak: 1,
  });
  const box = (): Row["contact"] => ({
    give: act(4, 6),
    burn: act(0, 1),
    hold: act(1, 1),
    whole: [active(), active()],
    mixed: silent(),
  });
  return {
    seed,
    contact: box(),
    gap: box(),
    silent: { whole: silent(), mixed: silent() },
  };
}

const a = seedRow(1), b = seedRow(2);
for (const route of [b.contact, b.gap]) {
  for (const arm of [route.give, route.burn, route.hold]) {
    for (const k in arm) arm[k] = 0;
  }
  route.whole = [world(0, 24), world(0, 24)];
}
const paired = report([a, b]);
const ci = (mean: number, low: number, high: number) => ({
  mean,
  low,
  high,
  missingDraws: 0,
});
// Include the inactive second seed in all focal contrasts.
equal(paired.primary.donor, ci(1.5, 0, 3));
equal(paired.primary.recipient, ci(2.5, 0, 5));
equal(paired.contact.burnMinusHold.donor, ci(-0.5, -1, 0));
equal(paired.contact.give.zeroRims, 1);
equal(paired.contact.give.means.act, 0.5);
equal(paired.contact.whole.n, 4);
equal(paired.contact.whole.totals.on, 96);
equal(paired.contact.whole.weakShare, 0.5);
equal(paired.silent.whole.sameShare, null);
// Relative advantage can arise entirely through reduced competitor output.
equal(paired.contact.whole.aboveSilent, ci(0.5, -1, 2));
equal(paired.contact.whole.onMinusSilent, ci(0, -1, 1));
equal(paired.contact.whole.offMinusSilent, ci(-0.5, -1, 0));
equal(paired.contact.assortment, paired.contact.whole.aboveSilent);
equal(paired.geometry, ci(0, 0, 0)); // identical routes, paired on every draw
equal(paired.silent.whole.advantage, ci(0, 0, 0));
equal(paired.contact.whole.presentShare, ci(108 / 192, 0, 0.75));
equal(paired.contact.whole.presentMinusSilent, ci(1 / 16, -0.5, 0.25));
equal(report([a, b]), paired);

// Keep the pooled estimate but suppress intervals with any empty resample.
const empty = structuredClone(b);
empty.contact.whole = [world(0, 0), world(0, 0)];
const zero = report([a, empty]).contact.whole;
equal(zero.presentShare.mean, 0.75);
equal(zero.presentShare.low, null);
ok(zero.presentShare.missingDraws > 0);
equal(zero.presentMinusSilent.missingDraws, zero.presentShare.missingDraws);
equal(zero.zeroLate, 2);
equal(zero.aboveSilent, ci(1, 0, 2));

throws(() => report([]), /No paired/);
throws(() => report([a, a]), /consecutive/);
throws(() => report([a, seedRow(3)]), /consecutive/);
function reject(change: (r: Row) => void, message: RegExp) {
  const r = seedRow(1);
  change(r);
  throws(() => report([r]), message);
}
reject((r) => r.gap.burn.weak = 1, /Mismatched/);
reject((r) => r.contact.hold.donorDeep = 9, /descendant/);
reject((r) => r.gap.give.both = 0, /discharge/);
reject((r) => r.contact.whole.pop(), /complementary/);
reject((r) => r.contact.mixed[0].nowOn = 0, /competition/);
reject((r) => r.gap.whole[1].weak = 3, /competition/);
reject((r) => r.silent.whole[1].rims++, /Silent/);
reject((r) => r.silent.mixed[0].on--, /Silent/);
reject((r) => r.contact.mixed[1].flips = 0.1, /metrics/);

// The report gate cannot pass on a pilot or on an incomplete archive.
equal(report([a]).primary.passed, false);
const panel = Array.from({ length: 384 }, (_, i) => seedRow(21001 + i));
equal(report(panel).primary.passed, true);
for (const r of panel) r.contact.burn = structuredClone(r.contact.give);
equal(report(panel).primary.passed, false);
console.log("Dividend paired analysis checks passed");
