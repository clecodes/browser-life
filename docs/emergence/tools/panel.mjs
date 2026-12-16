// Run one round's experiment panel across cores, in a fixed job order.
// From the checkout root:
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/01/run.ts docs/emergence/rounds/01/panel.jsonl [filter]
// The run script prints its job list with `--list` (one line of arguments per
// job) and, given those arguments, prints JSON lines for that job. Each job is
// a separate deterministic process, so the output does not depend on how many
// run at once. An optional filter keeps only jobs whose line contains it.
// Each finished job is also kept in <out>.parts/, so a panel that is stopped
// part way can be started again with the same command and runs only what is
// missing. The parts belong to one job list and one state of the source: a
// different list, or source that has changed since, is refused.
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, linkSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Anything after the filter is handed to the script before `--list`
// (round 4: `--rehearsal`). Pass "" for no filter.
const [script, out, filter, ...flags] = process.argv.slice(2);
if (!script || !out) throw Error("Usage: panel.mjs run.ts out.jsonl [filter] [flags for the script...]");
// The checkout every job runs from: the commit, or the commit and a hash of
// what differs from it. A run script may write it into each line it prints
// (PANEL_SOURCE), and kept parts are only reused by the same source.
// What a tank's numbers can depend on is every file the run script loads
// (asked of deno, so an import remapped by the checkout's configuration is
// followed), that configuration, this tool, and the sizes file beside the
// script. Results written beside the script are not source.
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });
const root = git("rev-parse", "--show-toplevel").trim();
function sourceNow() {
  const graph = JSON.parse(execFileSync("deno", ["info", "--json", "--no-lock", script], { encoding: "utf8", maxBuffer: 1 << 28 }));
  const loaded = graph.modules.filter((m) => m.kind !== "external").map((m) => m.local ?? m.specifier);
  const config = ["deno.json", "deno.jsonc", "package.json", "tsconfig.json", dirname(script) + "/rehearsal.json"].map((f) => resolve(f));
  const files = [...new Set([...loaded, ...config, fileURLToPath(import.meta.url)])].sort();
  const head = git("rev-parse", "HEAD").trim();
  const h = createHash("sha256");
  let clean = true;
  for (const f of files) {
    h.update(f + "\n");
    // A module that is not a file in this checkout cannot be a clean commit's.
    if (!f.startsWith(root + "/")) clean = false;
    if (existsSync(f)) h.update(readFileSync(f));
    else h.update("absent");
  }
  // A file that should be there and is not shows as deleted.
  const inside = files.filter((f) => f.startsWith(root + "/"));
  if (git("status", "--porcelain", "--untracked-files=all", "--ignored", "--", ...inside).trim()) clean = false;
  return { stamp: clean ? head : head + "+changed:" + h.digest("hex").slice(0, 12), files: files.length };
}
const { stamp: source, files: sourceFiles } = sourceNow();
// The source is looked at again before every job starts and once more at the
// end. A batch whose source moved under it stops and writes nothing.
function unmoved() {
  const now = sourceNow().stamp;
  if (now !== source) throw Error("The source changed while the batch ran: " + source + " then " + now + ". Nothing is written; the parts already kept are the first source's.");
}
const deno = (args) =>
  new Promise((resolve, reject) => {
    const p = spawn(
      "deno",
      ["run", "--no-lock", "--allow-read", "--allow-env=PANEL_SOURCE", script, ...args],
      { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PANEL_SOURCE: source } },
    );
    let text = "",
      err = "";
    p.stdout.setEncoding("utf8").on("data", (c) => (text += c));
    p.stderr.setEncoding("utf8").on("data", (c) => (err = (err + c).slice(-2000)));
    p.on("error", reject);
    p.on("close", (code) =>
      code === 0 ? resolve(text) : reject(Error(args.join(" ") + "\n" + err)),
    );
  });
const jobs = (await deno([...flags, "--list"]))
  .trim()
  .split("\n")
  .filter((line) => !filter || line.includes(filter));
if (!jobs.length || !jobs[0]) throw Error("No job matches");
// A part of a panel never replaces a file that is already there.
if (filter && existsSync(out)) throw Error("A filtered batch will not overwrite " + out);
const parts = out + ".parts";
mkdirSync(parts, { recursive: true });
const listed = "source " + source + "\n" + jobs.join("\n") + "\n";
// Each writer's unfinished files have a name of their own, and a file takes
// its place whole: a batch stopped at any moment leaves parts that still open.
const mine = "." + process.pid + "-" + randomBytes(4).toString("hex") + ".tmp";
const put = (path, text) => {
  writeFileSync(path + mine, text);
  renameSync(path + mine, path);
};
// The same, but never in place of a file that is already there: of two
// writers, one wins and the other finds out.
const putNew = (path, text) => {
  writeFileSync(path + mine, text);
  try {
    linkSync(path + mine, path);
    return true;
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    return false;
  } finally {
    unlinkSync(path + mine);
  }
};
// The first batch to get here names the jobs; every batch checks the list
// that won before it touches a part.
putNew(parts + "/jobs.txt", listed);
if (readFileSync(parts + "/jobs.txt", "utf8") !== listed) throw Error(parts + " holds the parts of a different job list or of a different source");
const part = (i) => parts + "/" + String(i).padStart(4, "0") + ".jsonl";
const results = new Array(jobs.length);
const limit = Math.max(1, Math.min(8, availableParallelism() - 2));
let next = 0,
  done = 0,
  kept = 0,
  failed = 0;
const started = Date.now();
async function worker() {
  while (next < jobs.length) {
    const i = next++;
    if (existsSync(part(i))) {
      results[i] = readFileSync(part(i), "utf8");
      kept++;
      done++;
      continue;
    }
    unmoved();
    // A job that throws is recorded and the rest still run.
    let ok = true;
    results[i] = await deno(jobs[i].split(" ")).catch((e) => {
      failed++;
      ok = false;
      return JSON.stringify({ job: "failed", args: jobs[i], error: String(e.message).slice(-600) }) + "\n";
    });
    // Written whole or not at all. A failed job leaves no part, so it runs again.
    if (ok) put(part(i), results[i]);
    done++;
    if (done % 4 === 0 || done === jobs.length)
      console.error(
        done + "/" + jobs.length + " jobs · " + Math.round((Date.now() - started) / 1000) + " s",
      );
  }
}
await Promise.all(Array.from({ length: limit }, worker));
unmoved();
// A batch with a failed job goes to its own file, so that it cannot replace
// a whole panel written earlier.
const where = failed ? out + ".failed" : out;
// The file appears whole. A filtered batch never takes the place of one.
if (filter) {
  if (!putNew(where, results.join(""))) throw Error("A filtered batch will not overwrite " + where);
} else put(where, results.join(""));
console.error("source " + source + " (" + sourceFiles + " files)");
console.error("wrote " + where + (kept ? " · " + kept + " jobs taken from " + parts : "") + (failed ? " · " + failed + " jobs FAILED" : ""));
if (failed) process.exitCode = 1;
