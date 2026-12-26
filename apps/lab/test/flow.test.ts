// The running diagrams on /how-it-works/ (src/flow): the words fit the drawings, the drawings fit the rules they
// sketch, and every "Turn something" button does what its line says.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultConfig as jarDefaults, PRESETS } from "@bl/schema";
import { defaultConfig as myceliumDefaults } from "../../../tools/mycelium/world.ts";
import { DEFAULT_MUTATION, TAPE } from "../../../tools/soup/bff.ts";
import { roam3dConfigForWorld } from "../../../packages/softroam3d-ref/src/presets.ts";
import { FOUNDER_GENOME, RULES } from "../src/bodies/model.ts";
import { DEFAULT_OPTIONS, foundWorld, viewerConfig } from "../src/dropgenes/viewer-core.ts";
import { along, drawn, layoutKey } from "../src/flow/drawn.ts";
import scenes from "../src/flow/scenes.json";
import { FLOW_WORLDS, values, type FlowWorld } from "../src/flow/worlds.ts";
import { DRAWN, LAB_WORLDS, worldBar } from "../src/site-chrome.ts";
import { softRoamConfig } from "../src/softroam/view.ts";
import { garden } from "../src/vesicle/worlds.ts";
import { init, load, step, view, type Program } from "../src/vendor/sluice/sluice.mjs";
import type { Scene } from "../src/vendor/sluice/diagram.mjs";

const flow = new URL("../src/flow/", import.meta.url).pathname;
const vendor = new URL("../src/vendor/sluice/", import.meta.url).pathname;
const text = (id: string) => readFileSync(`${flow}models/${id}.sluice`, "utf8");
interface Param { id: string; value: number; min?: number; max?: number; label?: string }
interface Inner { model: { params: Param[]; plots: string[] }; nodes: { id: string; type: string }[]; flows: { id: string; label?: string }[] }
const inner = (p: Program) => p as unknown as Inner;
const program = (id: string) => { const l = load(text(id)); expect(l.errors, id).toEqual([]); return l.program!; };
const param = (id: string, name: string) => inner(program(id)).model.params.find((p) => p.id === name)!.value;
/** Matter in a model: the chart's circles, and the coloured ones beside it (droplets' genes and parasites). */
const matter = (w: FlowWorld, now: Record<string, number>) => Object.keys(w.tones).reduce((s, id) => s + now[id]!, 0);

function run(id: string, params: Record<string, number>, steps: number, seed = 1) {
  return watch(id, params, steps, seed).now;
}
/** The state after `steps`, and the most each circle held on the way. */
function watch(id: string, params: Record<string, number>, steps: number, seed = 1) {
  const p = program(id), s = init(p, { seed, params }), most = values(view(p, s));
  for (let k = 0; k < steps && !s.ended; k++) {
    step(p, s);
    for (const [n, v] of Object.entries(values(view(p, s)))) if (v > most[n]!) most[n] = v;
  }
  return { now: values(view(p, s)), most };
}

describe("the diagrams on How it works", () => {
  it("there is one for each lab world and each has a model, and the links point at them", () => {
    const ids = FLOW_WORLDS.map((w) => w.id);
    expect(readdirSync(`${flow}models`).map((f) => f.replace(".sluice", "")).sort()).toEqual([...ids].sort());
    expect(DRAWN).toEqual(Object.fromEntries(FLOW_WORLDS.map((w) => [w.path, w.id])));
    for (const w of LAB_WORLDS) expect(ids, w.path).toContain(DRAWN[w.path]);
    expect(worldBar("/softroam3d/")).toContain('href="/how-it-works/#softroam3d"');
    // A view with other rules and no drawing of its own is not sent to its parent's.
    expect(worldBar("/fern/")).not.toContain("/how-it-works/");
    for (const w of FLOW_WORLDS) expect(() => readFileSync(new URL(`../../../${w.code}`, import.meta.url)), w.code).not.toThrow();
  });

  it.each(FLOW_WORLDS)("$id: every circle and arrow has words, and nothing else does", (w) => {
    const p = program(w.id), d = inner(drawn(p));
    expect(Object.keys(w.notes).sort()).toEqual([...d.nodes.map((n) => n.id), ...d.flows.map((f) => f.id)].sort());
    for (const [id, words] of Object.entries(w.notes)) expect(words, id).toMatch(/^[A-Z0-9].{15,}[.]$/s);
    for (const id of Object.keys(w.tones)) expect(d.nodes.find((n) => n.id === id)?.type, id).toBe("pool");
    for (const id of inner(p).model.plots) expect(w.tones, id).toHaveProperty(id);
    for (const id of [...w.sliders, ...w.tries.flatMap((t) => Object.keys(t.params))]) {
      const q = inner(p).model.params.find((x) => x.id === id);
      expect(q?.label, id).toBeTruthy();
      expect(q!.min! < q!.max!, id).toBe(true);
    }
    for (const m of w.missing) expect(m).toMatch(/^.*?[.]\s/s);
    expect(JSON.stringify([w.notes, w.gist, w.read, w.missing, w.tries, d.nodes])).not.toMatch(/\w'\w/);
  });

  it.each(FLOW_WORLDS)("$id: the saved layout is this model's, and no two labels share a place", (w) => {
    const p = program(w.id), saved = (scenes as unknown as Record<string, { key: string; wide: Scene; narrow: Scene }>)[w.id]!;
    expect(saved.key, "run tools/flow-scenes.ts").toBe(layoutKey(p));
    for (const s of [saved.wide, saved.narrow]) {
      expect(s.flows.map((f) => f.id).sort()).toEqual(inner(p).flows.map((f) => f.id).sort());
      for (const f of s.flows) expect(f.label, f.id).not.toContain("…");
      for (const f of s.flows) {
        const off = Math.min(...along(s.lines.find((l) => l.id === f.id)!.d).map((q) => Math.hypot(q.x - f.x, q.y - f.y)));
        expect(off, `${f.label} is beside its arrow`).toBeLessThan(3);
      }
      for (const [k, a] of s.flows.entries()) for (const b of s.flows.slice(0, k)) {
        // Half the words' own width: `labelWidth` carries 8 units of padding and a generous width for each letter.
        const near = Math.abs(a.x - b.x) < (a.labelWidth + b.labelWidth) / 2 - 8 && Math.abs(a.y - b.y) < 16;
        expect(near, `${a.label} / ${b.label}`).toBe(false);
      }
    }
  });

  it.each(FLOW_WORLDS.filter((w) => w.id !== "bodies"))("$id: a closed world keeps its matter", (w) => {
    const p = program(w.id), s = init(p, { seed: 3 }), start = matter(w, values(view(p, s)));
    for (let k = 1; k <= 5000 && !s.ended; k++) {
      step(p, s);
      if (k <= 10 || k % 100 === 0 || s.ended) expect(Math.abs(matter(w, values(view(p, s))) / start - 1), `step ${k}`).toBeLessThan(1e-9);
    }
  });

  it("settings marked “from the code” are the code's", () => {
    const jar = { ...jarDefaults(), ...PRESETS.find((p) => p.id === "spots")!.cfg };
    expect(param("jar", "light")).toBe(jar.lightBase + jar.lightAmp);
    expect(param("soup", "mutation")).toBe(DEFAULT_MUTATION / 2 ** 30);
    expect(TAPE).toBe(64);
    const m = myceliumDefaults();
    expect([param("mycelium", "light"), m.maxEat, m.splitMatter, m.splitEnergy, m.maxParticles]).toEqual([m.light, 16, 48, 384, 8192]);
    expect(run("mycelium", {}, 0)).toMatchObject({ Nutrient: m.width * m.height * m.nutrient0, Bodies: m.founders * m.founderMatter, Particles: m.founders,
      Energy: m.width * m.height * m.nutrient0 * m.eA + m.founders * m.founderEnergy });
    expect([param("bodies", "supply"), param("bodies", "upkeep"), FOUNDER_GENOME[0], RULES.C]).toEqual([RULES.SUPPLY, RULES.UPK, 16, 3]);
    expect(run("bodies", {}, 0).Food).toBe(RULES.N * RULES.INIT_FOOD);
    const v = garden(1);
    expect([param("vesicle", "light"), param("vesicle", "copying"), param("vesicle", "making")]).toEqual([v.p.kLight, v.p.kRep, v.p.kLip]);
    for (const line of [`Loose -> Walls : ${v.p.kIn} *`, `Walls -> Loose : ${v.p.kOut} *`, `Loose -> Waste : ${v.p.kLipDecay} *`, `Insides -> Waste : ${v.p.kDecay} *`]) expect(text("vesicle")).toContain(line);
    expect(run("vesicle", {}, 0).Food).toBe(v.food.reduce((a: number, b: number) => a + b, 0));
    const d = viewerConfig(DEFAULT_OPTIONS);
    expect([param("droplets", "light"), param("droplets", "parasite"), param("droplets", "decay")]).toEqual([d.kLight, d.mutPar, d.kDeg]);
    expect(foundWorld(d)).toBeTruthy();
    const r = softRoamConfig({ seed: 1, start: "bodies" });
    expect([param("softroam", "patch"), param("softroam", "winter"), param("softroam", "side") / 1000, param("softroam", "life")]).toEqual([r.patchFood, r.winter, r.leakSide, r.life]);
    for (const line of [`patch * season every ${r.patchEvery} strict`, `step % ${r.year}`, `sides * side / 1000 + ${r.leakCell}`, `hold / ${r.minStore},`, `min(${r.bite} * Cells`]) expect(text("softroam")).toContain(line);
    expect(matter(FLOW_WORLDS.find((w) => w.id === "softroam")!, run("softroam", {}, 0))).toBe(r.matter);
    const t = roam3dConfigForWorld("tank");
    expect([param("softroam3d", "patch"), param("softroam3d", "sink"), param("softroam3d", "recycle"), param("softroam3d", "life")]).toEqual([t.patchFood, t.sink, t.recycle, t.life]);
    expect(text("softroam3d")).toContain(`patch every ${t.patchEvery} strict`);
    expect(text("softroam3d")).toContain(`cap=${t.cap} `);
    expect(matter(FLOW_WORLDS.find((w) => w.id === "softroam3d")!, run("softroam3d", {}, 0))).toBe(t.matter);
  });

  const luckless = FLOW_WORLDS.filter((w) => w.id !== "soup").flatMap((w) => w.tries.map((t) => ({ w, t, name: `${w.id}: ${t.label}` })));
  it.each(luckless)("$name does what it says", ({ w, t }) => {
    const { now: changed, most } = watch(w.id, t.params, t.steps), usual = run(w.id, {}, t.steps);
    expect(t.holds(changed, usual, most), JSON.stringify({ changed, usual })).toBe(true);
  });

  it("the soup's two claims hold for most rolls of the dice", () => {
    const [soon, mistakes] = FLOW_WORLDS.find((w) => w.id === "soup")!.tries;
    const share = (t: typeof soon) => Array.from({ length: 20 }, (_, k) => { const r = watch("soup", t!.params, t!.steps, k + 1); return t!.holds(r.now, {}, r.most); }).filter(Boolean).length;
    expect(share(soon)).toBeGreaterThanOrEqual(16);
    expect(share(mistakes)).toBe(20);
  });

  it("the sketch keeps to limits the real worlds have", () => {
    // Full to the edges, no bud can land; a particle holds 4,096 energy at most.
    const early = run("bodies", { supply: 64 }, 6000), late = run("bodies", { supply: 64 }, 16000);
    expect(late.Bodies - early.Bodies).toBeLessThan(early.Bodies * 0.02 + 1);
    const m = run("mycelium", { laying: 1 }, 12000);
    expect((m.Energy - 4 * m.Nutrient) / m.Particles).toBeLessThan(myceliumDefaults().energyMax * 1.05);
  });

  it("the Sluice files are the bytes PIN.json names", () => {
    const pin = JSON.parse(readFileSync(`${vendor}PIN.json`, "utf8")) as { files: Record<string, string>; handWritten: string[] };
    expect(readdirSync(vendor).sort()).toEqual([...Object.keys(pin.files), ...pin.handWritten, "PIN.json"].sort());
    for (const [f, sha] of Object.entries(pin.files)) expect(createHash("sha256").update(readFileSync(vendor + f)).digest("hex"), f).toBe(sha);
  });
});
