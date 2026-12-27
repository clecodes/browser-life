/**
 * One world from limp founders, looked at every so often: how many bodies travel, how fast, and what they are made of.
 * Speeds are measured here, from where each body was at the last look; nothing in the world knows them.
 *
 * At the end every body that travels is laid down alone three times: as it is, with its wires cut, and with no grip on
 * the ground. Real crawling stops in the last two.
 *
 *   deno run -A --no-lock experiments/crawl/look.ts <seed> <steps> [settings as JSON]
 */
import { Body, cloneGenome, CrawlWorld } from '../../apps/lab/src/crawl/kernel.ts';

const [seed, steps] = Deno.args.map(Number);
const w = new CrawlWorld({ ...JSON.parse(Deno.args[2] ?? '{}'), seed });
const WINDOW = 2000;
const LOOK = Math.round(steps / 20);
if (LOOK <= WINDOW) throw new Error('more than 40,000 steps');
const mid = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1] ?? 0;
const describe = (b: Body) => `${b.n} points: ${b.genome.wires.map((q) => `${['on', `touch${q.from}`, `spring${q.from}`][q.kind]}>${q.to}x${q.w.toFixed(1)}`).join(' ')}`;
let was = new Map<number, number>();
console.log(`seed ${seed}`);
for (let t = 0; t <= steps; t++) {
  if (t % LOOK === LOOK - WINDOW) was = new Map(w.bodies.map((b) => [b.id, b.middle()]));
  if (t % LOOK === 0 && t) {
    const v = w.bodies.filter((b) => was.has(b.id)).map((b) => (Math.abs(b.middle() - was.get(b.id)!) * 1000) / WINDOW);
    const s = w.census();
    if (s.residual) throw new Error('matter lost');
    const plans = new Map<string, number>();
    for (const b of w.bodies) plans.set(describe(b), (plans.get(describe(b)) ?? 0) + 1);
    const top = [...plans].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    console.log(`${t / 1000}k: ${s.bodies} bodies, ${v.filter((x) => x > 0.5).length} travel; speed middle ${mid(v).toFixed(1)} top ${Math.max(0, ...v).toFixed(1)}; points ${mid(w.bodies.map((b) => b.n))}, generation ${mid(w.bodies.map((b) => b.generation))}, births ${w.births}; commonest ${top[1]}: ${top[0]}`);
    if (!s.bodies) break;
  }
  w.stepOnce();
}
const movers = w.bodies.filter((b) => was.has(b.id) && Math.abs(b.middle() - was.get(b.id)!) > 1);
const alone = (cut: boolean, friction: number) => mid(movers.map((m) => {
  const g = cloneGenome(m.genome);
  if (cut) g.wires = [];
  const b = new Body(g, 0);
  for (let t = 0; t < 2000; t++) b.move({ ...w.cfg, friction });
  const from = b.middle();
  for (let t = 0; t < 4000; t++) b.move({ ...w.cfg, friction });
  return Math.abs(b.middle() - from) / 4;
}));
if (movers.length) console.log(`${movers.length} travellers alone, middle speed: as they are ${alone(false, w.cfg.friction).toFixed(2)}, wires cut ${alone(true, w.cfg.friction).toFixed(4)}, no grip ${alone(false, 0).toFixed(4)}`);
