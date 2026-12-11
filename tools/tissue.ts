// Headless tissue gate runner (Deno). Usage:
//   deno run -A --no-lock tools/tissue.ts cells [--seeds 1,2,3] [--steps 12000] [--frame-every 1000] [--out name] [--dials '{"decay16":62000}'] [--seed-offset-ok]
//   (default dials: docs/tissue-2026-12-08/DIALS.json)
//   deno run -A --no-lock tools/tissue.ts film [--layout grid|one] [--seed 12] [--steps 12000] [--dials '{...}'] [--out runs/tissue/film]
//     finds the first balanced division in a run and writes a contact sheet of crops around it (replaying the same seed)
// Stdout is the JSON report only; progress goes to stderr. Exit non-zero on conservation failure or crash.
import { RULE_VERSION, RUNG1, RUNG2, TissueWorld, defaultConfig, type TissueConfig } from "../apps/lab/src/tissue/kernel.ts";
import { GATES, SNAP_EVERY, ClusterTracker, cellsSeedReport, cellsVerdict, clusterPersistence, clustersSeedReport, divisionsInClusters, fnv, gatesHash, shellDroplets, summarize, trackEvents, type ClusterSnap, type ClustersRunSummary, type RunSummary, type SnapDroplets } from "../apps/lab/src/tissue/measure.ts";
import { renderFrame } from "../apps/lab/src/tissue/view.ts";
import { encodePng } from "./lib/png.ts";

/** Frozen dials (docs/tissue-2026-12-08/DIALS.json) without the note field. */
function frozenDials(): Record<string, number> {
  const { note: _n, ...d } = JSON.parse(Deno.readTextFileSync(new URL("../docs/tissue-2026-12-08/DIALS.json", import.meta.url)));
  return d;
}

function arg(name: string, def: string): string {
  const i = Deno.args.indexOf(`--${name}`);
  return i >= 0 ? Deno.args[i + 1] : def;
}

async function runArm(cmd: string, arm: string, cfg: TissueConfig, steps: number, frameEvery: number, out: string): Promise<RunSummary> {
  const w = new TissueWorld(cfg);
  const dir = `runs/tissue/${out}/${arm}/seed-${cfg.seed}`;
  await Deno.mkdir(dir, { recursive: true });
  const series: SnapDroplets[] = [];
  const snaps = [];
  let maxRes = 0;
  let siteOk = true;
  const t0 = performance.now();
  for (let s = 0; s <= steps; s++) {
    if (s % SNAP_EVERY === 0) {
      const sn = w.snapshot();
      const sd = shellDroplets(sn);
      series.push(sd);
      snaps.push(summarize(sn, sd));
      if (frameEvery > 0 && s % frameEvery === 0) await Deno.writeFile(`${dir}/frame-${String(s).padStart(6, "0")}.png`, await encodePng(512, 512, renderFrame(sn)));
    }
    if (s === steps) break;
    w.step();
    const r = Math.abs(w.residual());
    if (r > maxRes) maxRes = r;
    if (!w.siteInvariantOk()) siteOk = false;
    if (r !== 0 || !siteOk) throw new Error(`conservation failure at step ${w.stepCount} (${arm} seed ${cfg.seed}): residual ${r}, site ok ${siteOk}`);
    if (s % 1000 === 999) console.error(`${cmd} ${arm} seed ${cfg.seed} step ${s + 1} ${Math.round(((s + 1) / (performance.now() - t0)) * 1000)} steps/s`);
  }
  const events = trackEvents(series);
  const summary: RunSummary = { seed: cfg.seed, arm, steps, snaps, events, conservation: { steps, maxAbsResidual: maxRes, siteInvariantOk: siteOk, pass: maxRes === 0 && siteOk } };
  await Deno.writeTextFile(`${dir}/series.json`, JSON.stringify(summary));
  return summary;
}

const cmd = Deno.args[0];
if (cmd === "cells") {
  const seeds = arg("seeds", "1,2,3").split(",").map(Number);
  const steps = +arg("steps", String(GATES.cells.steps));
  const frameEvery = +arg("frame-every", "1000");
  const out = arg("out", "cells");
  const dials = JSON.parse(arg("dials", JSON.stringify(frozenDials())));
  const seedReports = [];
  let config: TissueConfig | undefined;
  for (const seed of seeds) {
    const cfg: TissueConfig = { ...defaultConfig(seed, RUNG1), ...dials, flags: { ...RUNG1 } };
    config = cfg;
    const [run, control] = await Promise.all([
      runArm(cmd, "RUNG1", cfg, steps, frameEvery, out),
      runArm(cmd, "NO_FOOD", { ...cfg, kLight16: 0 }, steps, frameEvery, out),
    ]);
    const rep = cellsSeedReport(run, control);
    const sum = (r: RunSummary) => ({ merges: r.events.mergesRaw, mergesNet: r.events.mergesNet, divisionsLoose: r.events.divisionsLoose, balanced: r.events.divisions.filter((d) => Math.min(...d.daughterSizes) >= 0.25 * d.parentSize).reduce((a, d) => a + d.count, 0), divisionSizes: r.events.divisions.map((d) => `${d.parentSize}>${d.daughterSizes.join("+")}`), droplets: r.snaps.filter((x) => x.step % 1000 === 0).map((x) => x.shell), A: r.snaps.at(-1)!.A, F: r.snaps.at(-1)!.F });
    seedReports.push({ seed, arm: "RUNG1", criteria: rep.criteria, conservation: run.conservation, seedPass: rep.seedPass, report: sum(run), control: sum(control), pooled: { wrap: run.snaps.at(-1)!.wrapPooled, purity: run.snaps.at(-1)!.purityPooled } });
  }
  const { seed: _s, ...rest } = config!;
  console.log(JSON.stringify({ gate: "cells", gatesHash: gatesHash(), dialsHash: fnv(JSON.stringify(rest)), ruleVersion: RULE_VERSION, config: rest, steps, seeds: seedReports, verdict: cellsVerdict(seedReports.map((s) => ({ seedPass: s.seedPass, conservationPass: s.conservation.pass, foodMatters: s.criteria.foodMatters.pass, criteria: s.criteria }))) }, null, 1));
} else if (cmd === "look") {
  // Final frames and measures for the watching page: the world as built and every ablation that exists (only no-food),
  // on each seed, at the gate run length. Usage: look [--seeds 1,2,3] [--steps 12000] [--out runs/tissue/look]
  const seeds = arg("seeds", "1,2,3").split(",").map(Number);
  const steps = +arg("steps", String(GATES.cells.steps));
  const out = arg("out", "runs/tissue/look");
  await Deno.mkdir(out, { recursive: true });
  const dials = frozenDials();
  const jobs = seeds.flatMap((seed) => ["full", "no-food"].map(async (variant) => {
    const base: TissueConfig = { ...defaultConfig(seed, RUNG1), ...dials, flags: { ...RUNG1 } };
    const cfg = variant === "no-food" ? { ...base, kLight16: 0 } : base;
    const w = new TissueWorld(cfg);
    const series: SnapDroplets[] = [];
    const snaps = [];
    let maxRes = 0;
    for (let s = 0; s < steps; s++) {
      w.step();
      maxRes = Math.max(maxRes, Math.abs(w.residual()));
      if (w.stepCount % SNAP_EVERY === 0) { const sn = w.snapshot(); const sd = shellDroplets(sn); series.push(sd); snaps.push(summarize(sn, sd)); }
    }
    const sn = w.snapshot();
    await Deno.writeFile(`${out}/${variant}-seed${seed}.png`, await encodePng(512, 512, renderFrame(sn)));
    const ev = trackEvents(series);
    const fin = snaps.at(-1)!;
    return { variant, seed, step: w.stepCount, shell: fin.shell, both: fin.both, wrapMean: fin.wrapMean, purityMean: fin.purityMean, divisions: ev.divisions.reduce((a, d) => a + d.count, 0), mergesNet: ev.mergesNet, maxAbsResidual: maxRes };
  }));
  const rows = await Promise.all(jobs);
  rows.sort((a, b) => a.variant.localeCompare(b.variant) || a.seed - b.seed);
  await Deno.writeTextFile(`${out}/measures.json`, JSON.stringify({ steps, dials, note: "Ablations that exist: no-food only (the gate's control arm). Mortar, flow and erosion were not built, so there is nothing to switch off for them. The dials are the working dials of DIALS.json, not frozen for a gate; the cells gate was not run on them.", rows }, null, 1));
  console.log(JSON.stringify(rows));
} else if (cmd === "film") {
  const layout = arg("layout", "grid");
  const seed = +arg("seed", "12");
  const steps = +arg("steps", "12000");
  const out = arg("out", "runs/tissue/film");
  const dials = JSON.parse(arg("dials", JSON.stringify(frozenDials())));
  await Deno.mkdir(out, { recursive: true });
  const mk = () => {
    const cfg: TissueConfig = { ...defaultConfig(seed, RUNG1), ...dials, flags: { ...RUNG1 } };
    if (layout === "grid") return new TissueWorld(cfg);
    const w = new TissueWorld(cfg, "blank");
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > 16) continue;
      if (d2 <= 2) { if (dx < 0 || (dx === 0 && dy <= 0)) w.paint(64 + dx, 64 + dy, 8, 0, 0); else w.paint(64 + dx, 64 + dy, 0, 8, 0); } else w.paint(64 + dx, 64 + dy, 0, 0, 8);
    }
    const patch = +arg("patch", "0"); // food equal to one droplet's share of the grid: A = A0 only within this radius of the droplet
    if (patch > 0) {
      w.A.fill(0);
      for (let dy = -patch; dy <= patch; dy++) for (let dx = -patch; dx <= patch; dx++) if (dx * dx + dy * dy <= patch * patch) { if (dials.foodF) w.F[(64 + dy) * 128 + 64 + dx] = dials.A0 ?? 3; else w.A[(64 + dy) * 128 + 64 + dx] = dials.A0 ?? 3; }
    }
    w.rebase();
    return w;
  };
  const w = mk();
  const series: SnapDroplets[] = [];
  for (let s = 0; s <= steps; s++) {
    if (s % SNAP_EVERY === 0) series.push(shellDroplets(w.snapshot()));
    if (s === steps) break;
    w.step();
  }
  const ev = trackEvents(series);
  const balanced = ev.divisions.filter((d) => Math.min(...d.daughterSizes) >= 0.3 * d.parentSize && d.parentSize >= 100);
  const pick = arg("at", "") !== "" ? ev.divisions.find((d) => d.step === +arg("at", "0")) : arg("which", "first") === "first" ? ev.divisions.slice().sort((a, b) => a.t - b.t)[0] : (balanced.length ? balanced : ev.divisions).slice().sort((a, b) => b.parentSize - a.parentSize || a.t - b.t)[0];
  if (!pick) { console.log(JSON.stringify({ layout, seed, divisions: 0 })); Deno.exit(0); }
  const lab = series[pick.t].label;
  let sx = 0, sy = 0, n = 0;
  for (let i = 0; i < lab.length; i++) if (lab[i] === pick.parentId) { sx += i & 127; sy += i >> 7; n++; }
  const rawCx = Math.round(sx / n);
  const cx = Math.min(127 - 16, Math.max(16, rawCx)), cy = Math.round(sy / n);
  const t0 = pick.t * SNAP_EVERY;
  const frames: number[] = [];
  for (let k = 0; k < 12; k++) frames.push(Math.max(0, t0 - +arg("before", "10") + k * +arg("stride", "10")));
  const w2 = mk();
  const SW = 256, SHEET_W = SW * 4, SHEET_H = SW * 3;
  const sheet = new Uint8Array(SHEET_W * SHEET_H * 3);
  const FR = 512;
  const half = +arg("half", "16"); // crop half-width in sites; each site becomes 8 px
  const up = SW / (2 * half * 4);
  let fi = 0;
  for (let s = 0; s <= frames[frames.length - 1]; s++) {
    if (s === frames[fi]) {
      const rgb = renderFrame(w2.snapshot());
      const ox = (fi % 4) * SW, oy = Math.floor(fi / 4) * SW;
      for (let y = 0; y < SW; y++) for (let x = 0; x < SW; x++) {
        const sxp = Math.min(FR - 1, Math.max(0, (cx - half) * 4 + Math.floor(x / up))), syp = ((((cy - half) * 4 + Math.floor(y / up)) % FR) + FR) % FR;
        const a = (syp * FR + sxp) * 3, b = ((oy + y) * SHEET_W + ox + x) * 3;
        sheet[b] = rgb[a]; sheet[b + 1] = rgb[a + 1]; sheet[b + 2] = rgb[a + 2];
      }
      fi++;
    }
    w2.step();
  }
  await Deno.writeFile(`${out}/division-${layout}-seed${seed}.png`, await encodePng(SHEET_W, SHEET_H, sheet));
  // persistence: best-overlap successors of the daughters five snapshots later (t+6)
  const best = (tA: number, idA: number, tB: number): number => {
    const cnt = new Map<number, number>();
    const la = series[tA].label, lb = series[tB].label;
    for (let i = 0; i < la.length; i++) if (la[i] === idA && lb[i] && series[tB].byId.has(lb[i])) cnt.set(lb[i], (cnt.get(lb[i]) ?? 0) + 1);
    let bi = 0, bn = 0;
    for (const [k, v] of cnt) if (v > bn) { bn = v; bi = k; }
    return bi;
  };
  let wallParents = 0;
  for (const d of ev.divisions) { const l = series[d.t].label; let sx2 = 0, n2 = 0; for (let i = 0; i < l.length; i++) if (l[i] === d.parentId) { sx2 += i & 127; n2++; } if (n2 && sx2 / n2 < 16) wallParents++; }
  const kids: number[] = [];
  { const l0 = series[pick.t].label, l1 = series[pick.t + 1].label; const cnt = new Map<number, number>(); for (let i = 0; i < l0.length; i++) if (l0[i] === pick.parentId && l1[i] && series[pick.t + 1].byId.has(l1[i])) cnt.set(l1[i], (cnt.get(l1[i]) ?? 0) + 1); for (const [q, n] of cnt) if (n >= 0.3 * series[pick.t + 1].byId.get(q)!.size) kids.push(q); }
  const later = pick.t + 6 < series.length ? kids.map((q) => best(pick.t + 1, q, pick.t + 6)) : [];
  const laterBoth = later.map((id) => (id ? series[pick.t + 6].byId.get(id)!.both : false));
  console.log(JSON.stringify({ layout, seed, divisions: ev.divisions.length, balancedDivisions: balanced.length, pick, daughtersBoth: kids.map((q) => series[pick.t + 1].byId.get(q)!.both), successorsAtT6: later, successorsBoth: laterBoth, wallSide: rawCx < 16, wallParents, mergesRaw: ev.mergesRaw, crop: [cx, cy], sheet: `${out}/division-${layout}-seed${seed}.png` }));
} else if (cmd === "status") {
  // Writes apps/lab/src/tissue/status.json for the watching page: the verdict of the last cells gate that was actually run
  // (re-derived from its series.json files under runs/tissue/<--gate>/, by the same measure code), which rungs exist, and
  // which layers can be switched off. Usage: status [--gate cells-gate] [--out apps/lab/src/tissue/status.json]
  const gateDir = `runs/tissue/${arg("gate", "cells-gate")}`;
  const out = arg("out", "apps/lab/src/tissue/status.json");
  const seedRows = [];
  const reports = [];
  for (const seed of [1, 2, 3]) {
    const run: RunSummary = JSON.parse(Deno.readTextFileSync(`${gateDir}/RUNG1/seed-${seed}/series.json`));
    const control: RunSummary = JSON.parse(Deno.readTextFileSync(`${gateDir}/NO_FOOD/seed-${seed}/series.json`));
    const rep = cellsSeedReport(run, control);
    const fin = run.snaps.at(-1)!;
    const divisions = run.events.divisions.reduce((a, d) => a + d.count, 0);
    reports.push({ seedPass: rep.seedPass, conservationPass: run.conservation.pass && control.conservation.pass, foodMatters: rep.foodMatters, criteria: rep.criteria });
    seedRows.push({ seed, seedPass: rep.seedPass, droplets: fin.shell, divisions, merges: run.events.mergesRaw, conservationPass: run.conservation.pass && control.conservation.pass, failed: Object.entries(rep.criteria).filter(([, c]) => !c.pass).map(([k]) => k) });
  }
  const verdict = cellsVerdict(reports);
  const status = {
    generatedBy: "tools/tissue.ts status",
    gatesHash: gatesHash(),
    ruleVersion: RULE_VERSION,
    rungs: [
      { id: "cells", name: "cells", built: true,
        gate: { ran: true, pass: verdict === "PASS", verdict, label: "pass-1 gate (seeds 1, 2, 3, DIALS-pass1.json)", seeds: seedRows },
        gate2: { ran: false, reason: "withheld: the division events found on the calibration seeds were budding and fragmentation, not one body pinching in two (Amendment 2026-12-09, section E)" } },
      { id: "clusters", name: "mortar and clusters", built: true, probe: true,
        note: "A watched probe on the owner's instruction (pass 3), not a gated rung: the cells gate was not passed, seeds 1, 2, 3 are unspent, no rung is called passed. Probe seeds 21, 22, 23 passed the clusters criteria on 0 of 3 (clusters 1 of 3, lumens 0 of 3, merging not reduced). Source: runs/tissue/mortar-probe/report.json" },
      { id: "vessels", name: "flow and vessels", built: false },
    ],
    layers: [
      { id: "food", built: true },
      { id: "mortar", built: true },
      { id: "repulsion", built: true },
      { id: "flow", built: false },
      { id: "erosion", built: false },
    ],
  };
  await Deno.writeTextFile(out, JSON.stringify(status, null, 1) + "\n");
  console.log(JSON.stringify(status));
} else if (cmd === "clusters" || cmd === "clusters-one") {
  // Mortar probe (Amendment 2026-12-09 pass 3): NOT a gate run unless the reserved gate seeds are explicitly allowed.
  //   deno run -A --no-lock tools/tissue.ts clusters --seeds 21,22,23 [--steps 20000] [--frame-every 2000] [--out name] [--dials '{"kPrecip16":900}'] [--comparator 1] [--arms RUNG2,RUNG1]
  //   starts one process per (arm, seed) ("clusters-one --arm RUNG2 --seeds 21") and then prints the report; "clusters-report --out name --seeds ..." reprints it from series.json.
  // Seeds 1, 2, 3 (gate seeds) need --gate-seeds-ok; seeds 41, 42, 51, 52 (skeptic only) are always refused. There is no default seed list.
  const seedArg = arg("seeds", "");
  if (!seedArg) { console.error("clusters: --seeds is required (no default; 1,2,3 are gate seeds, 41,42,51,52 are skeptic seeds)"); Deno.exit(2); }
  const seeds = seedArg.split(",").map(Number);
  for (const s of seeds) {
    if ([41, 42, 51, 52].includes(s)) { console.error(`clusters: seed ${s} is reserved for the skeptic and is refused`); Deno.exit(2); }
    if ([1, 2, 3].includes(s) && !Deno.args.includes("--gate-seeds-ok")) { console.error(`clusters: seed ${s} is a gate seed; refused without --gate-seeds-ok`); Deno.exit(2); }
  }
  const steps = +arg("steps", String(GATES.clusters.steps));
  const frameEvery = +arg("frame-every", "2000");
  const out = arg("out", "clusters");
  const root = new URL("../runs/tissue/", import.meta.url).pathname + out;
  const dialsArg = arg("dials", "{}");
  if (cmd === "clusters-one") {
    const arm = arg("arm", "RUNG2");
    const seed = seeds[0];
    const dials = { ...frozenDials(), ...JSON.parse(dialsArg) };
    const cfg: TissueConfig = { ...defaultConfig(seed, arm === "RUNG2" ? RUNG2 : RUNG1), ...dials, flags: { ...(arm === "RUNG2" ? RUNG2 : RUNG1) } };
    const w = new TissueWorld(cfg);
    const dir = `${root}/${arm}/seed-${seed}`;
    await Deno.mkdir(dir, { recursive: true });
    const raw = await Deno.open(`${dir}/snaps.bin`, { create: true, write: true, truncate: true });
    const series: SnapDroplets[] = [];
    const snaps = [];
    const cls: ClusterSnap[] = [];
    const trk = new ClusterTracker();
    let maxRes = 0;
    let siteOk = true;
    const t0 = performance.now();
    for (let s = 0; s <= steps; s++) {
      if (s % SNAP_EVERY === 0) {
        const sn = w.snapshot();
        const sd = shellDroplets(sn);
        series.push(sd);
        snaps.push(summarize(sn, sd));
        cls.push(trk.feed(sn, sd));
        // raw state for later questions (W, C1, C2, H, M, 5 x 16384 bytes per snapshot, every SNAP_EVERY steps)
        for (const a of [sn.W, sn.C1, sn.C2, sn.H, sn.M]) await raw.write(a);
        if (frameEvery > 0 && s % frameEvery === 0) await Deno.writeFile(`${dir}/frame-${String(s).padStart(6, "0")}.png`, await encodePng(512, 512, renderFrame(sn)));
      }
      if (s === steps) break;
      w.step();
      const r = Math.abs(w.residual());
      if (r > maxRes) maxRes = r;
      if (!w.siteInvariantOk()) siteOk = false;
      if (r !== 0 || !siteOk) throw new Error(`conservation failure at step ${w.stepCount} (${arm} seed ${seed}): residual ${r}, site ok ${siteOk}`);
      if (s % 1000 === 999) console.error(`clusters ${arm} seed ${seed} step ${s + 1} ${Math.round(((s + 1) / (performance.now() - t0)) * 1000)} steps/s`);
    }
    raw.close();
    const events = trackEvents(series);
    const summary: ClustersRunSummary = { seed, arm, steps, snaps, events, cl: cls.map((c) => ({ ...c })), conservation: { steps, maxAbsResidual: maxRes, siteInvariantOk: siteOk, pass: maxRes === 0 && siteOk } };
    const extra = {
      persistence1000: clusterPersistence(series, cls, 10),
      persistence2000: clusterPersistence(series, cls, 20),
      divisionsInClusters: divisionsInClusters(events, cls),
      dials,
    };
    await Deno.writeTextFile(`${dir}/series.json`, JSON.stringify({ ...summary, extra }));
    console.log(JSON.stringify({ arm, seed, steps, residual: maxRes, siteOk }));
  } else if (cmd === "clusters") {
    const arms = arg("arms", "RUNG2,RUNG1").split(",");
    const jobs: Promise<unknown>[] = [];
    for (const arm of arms) for (const seed of seeds) {
      const args = ["run", "-A", "--no-lock", new URL(import.meta.url).pathname, "clusters-one", "--arm", arm, "--seeds", String(seed), "--steps", String(steps), "--frame-every", String(frameEvery), "--out", out, "--dials", dialsArg];
      if (Deno.args.includes("--gate-seeds-ok")) args.push("--gate-seeds-ok");
      jobs.push(new Deno.Command(Deno.execPath(), { args, stdout: "inherit", stderr: "inherit" }).output().then((o) => { if (!o.success) throw new Error(`clusters-one ${arm} seed ${seed} failed`); }));
    }
    await Promise.all(jobs);
    console.error(`done: ${root}; report with: clusters-report --out ${out} --seeds ${seedArg}`);
  }
} else if (cmd === "clusters-report") {
  const seeds = arg("seeds", "").split(",").filter(Boolean).map(Number);
  const out = arg("out", "clusters");
  const root = new URL("../runs/tissue/", import.meta.url).pathname + out;
  const rows = [];
  for (const seed of seeds) {
    const run = JSON.parse(Deno.readTextFileSync(`${root}/RUNG2/seed-${seed}/series.json`)) as ClustersRunSummary & { extra: unknown };
    const cmp = JSON.parse(Deno.readTextFileSync(`${root}/RUNG1/seed-${seed}/series.json`)) as ClustersRunSummary & { extra: unknown };
    const rep = clustersSeedReport(run, cmp);
    const sl = (r: ClustersRunSummary) => ({ shell: r.snaps.filter((x) => x.step % 2000 === 0).map((x) => x.shell), clusters3: r.cl.filter((x) => x.step % 2000 === 0).map((x) => x.clusters3), maxCluster: r.cl.filter((x) => x.step % 2000 === 0).map((x) => x.sizes[0] ?? 0), lumens: r.cl.filter((x) => x.step % 2000 === 0).map((x) => x.lumens), entombedFrac: r.cl.filter((x) => x.step % 2000 === 0).map((x) => +x.entombedFrac.toFixed(3)), mFrac: r.cl.filter((x) => x.step % 2000 === 0).map((x) => +x.mFrac.toFixed(4)) });
    rows.push({ seed, criteria: rep.criteria, seedPass: rep.seedPass, rung2: { ...sl(run), divisions: run.events.divisions.reduce((a, d) => a + d.count, 0), mergesRaw: run.events.mergesRaw, mergesNet: run.events.mergesNet, extra: (run as { extra: unknown }).extra }, comparator: { ...sl(cmp), divisions: cmp.events.divisions.reduce((a, d) => a + d.count, 0), mergesRaw: cmp.events.mergesRaw, mergesNet: cmp.events.mergesNet } });
  }
  console.log(JSON.stringify({ gate: "clusters", NOT_A_GATE_RUN: "base did not pass the cells gate; seeds are not the gate seeds", gatesHash: gatesHash(), ruleVersion: RULE_VERSION, seeds: rows }, null, 1));
} else {
  console.error("commands built in this pass: cells, look, film, status, clusters, clusters-report");
  Deno.exit(2);
}
