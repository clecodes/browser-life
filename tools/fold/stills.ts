// Fold world stills: one PNG per snapshot (`.fsnap`, apps/lab/src/fold/snapshot-io.ts), and optionally a labelled
// contact sheet, for judging morphology by eye (a person's or a reviewing model's). Painting is
// apps/lab/src/fold/paint.ts, the same code the lab runs.
//
//   deno run -A --no-lock tools/fold/stills.ts <files.fsnap | dir> ... --out DIR [--mode micro|plain|genes]
//     [--size 1024] [--fit] [--gene 6] [--dark] [--sheet sheet.png --cols 4 --tile 512]
//
// A directory argument contributes every *.fsnap in it, sorted by name. Each snapshot is written to
// DIR/<stem>.png (DIR/<stem>-<mode>.png when --mode is not micro). --fit frames the live wall beads (fitView) instead
// of the whole dish. --gene picks the byte coloured in genes mode (default 6, G_C0); --dark paints on near-black
// (dark field in micro). --sheet writes DIR/<sheet> (or <sheet> itself when it holds a /) with the stills shrunk to at most --tile pixels (default 512),
// --cols to a row (default 4), each labelled with its file stem.
import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { contactSheet, fitView, paint, shrink, type PaintMode, type Tile } from "../../apps/lab/src/fold/paint.ts";
import { decodeSnapshot } from "../../apps/lab/src/fold/snapshot-io.ts";
import { encodePng } from "../lib/png.ts";

const USAGE = "usage: deno run -A --no-lock tools/fold/stills.ts <files.fsnap | dir> ... --out DIR [--mode micro|plain|genes] [--size 1024] [--fit] [--gene 6] [--dark] [--sheet sheet.png --cols 4 --tile 512]";

const args = parseArgs(Deno.args, {
  string: ["out", "mode", "size", "sheet", "cols", "tile", "gene"],
  boolean: ["fit", "dark", "help"],
  default: { mode: "micro", size: "1024", cols: "4", tile: "512" },
});

function fail(msg: string): never {
  console.error(msg);
  console.error(USAGE);
  Deno.exit(2);
}

if (args.help) {
  console.log(USAGE);
  Deno.exit(0);
}
const out = args.out ?? fail("--out is required");
const mode = args.mode as PaintMode;
if (mode !== "micro" && mode !== "plain" && mode !== "genes") fail(`unknown --mode ${args.mode}`);
const size = Number(args.size), cols = Number(args.cols), tileMax = Number(args.tile);
if (!Number.isInteger(size) || size < 16) fail(`bad --size ${args.size}`);
if (!Number.isInteger(cols) || cols < 1) fail(`bad --cols ${args.cols}`);
if (!Number.isInteger(tileMax) || tileMax < 16) fail(`bad --tile ${args.tile}`);
const gene = args.gene === undefined ? undefined : Number(args.gene);

const files: string[] = [];
for (const a of args._.map(String)) {
  const info = await Deno.stat(a).catch(() => fail(`no such file or directory: ${a}`));
  if (info.isDirectory) {
    const found: string[] = [];
    for await (const e of Deno.readDir(a)) if (e.isFile && e.name.endsWith(".fsnap")) found.push(`${a.replace(/\/+$/, "")}/${e.name}`);
    files.push(...found.sort());
  } else files.push(a);
}
if (files.length === 0) fail("no snapshots given (pass .fsnap files or a directory holding them)");

await Deno.mkdir(out, { recursive: true });
const tiles: Tile[] = [];
for (const f of files) {
  const stem = f.replace(/^.*\//, "").replace(/\.fsnap$/, "");
  const s = decodeSnapshot(await Deno.readFile(f));
  const t0 = performance.now();
  const rgba = paint(s, {
    width: size, height: size, mode, gene,
    view: args.fit ? fitView(s) : undefined,
    background: args.dark ? "dark" : undefined,
  });
  const ms = performance.now() - t0;
  const rgb = new Uint8Array(size * size * 3);
  for (let p = 0; p < size * size; p++) {
    rgb[p * 3] = rgba[p * 4];
    rgb[p * 3 + 1] = rgba[p * 4 + 1];
    rgb[p * 3 + 2] = rgba[p * 4 + 2];
  }
  const path = `${out}/${stem}${mode === "micro" ? "" : `-${mode}`}.png`;
  await Deno.writeFile(path, await encodePng(size, size, rgb));
  console.log(`${path}  step ${s.step}  n ${s.n}  ${ms.toFixed(0)} ms`);
  if (args.sheet) tiles.push({ ...shrink(rgba, size, size, Math.ceil(size / tileMax)), label: stem });
}

if (args.sheet) {
  const sheet = contactSheet(tiles, cols);
  const rgb = new Uint8Array(sheet.width * sheet.height * 3);
  for (let p = 0; p < sheet.width * sheet.height; p++) {
    rgb[p * 3] = sheet.rgba[p * 4];
    rgb[p * 3 + 1] = sheet.rgba[p * 4 + 1];
    rgb[p * 3 + 2] = sheet.rgba[p * 4 + 2];
  }
  const path = args.sheet.includes("/") ? args.sheet : `${out}/${args.sheet}`;
  await Deno.writeFile(path, await encodePng(sheet.width, sheet.height, rgb));
  console.log(`${path}  ${sheet.width}x${sheet.height}, ${tiles.length} tiles`);
}
