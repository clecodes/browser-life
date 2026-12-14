// Run one round's experiment panel across cores, in a fixed job order.
// From the checkout root:
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/01/run.ts docs/emergence/rounds/01/panel.jsonl [filter]
// The run script prints its job list with `--list` (one line of arguments per
// job) and, given those arguments, prints JSON lines for that job. Each job is
// a separate deterministic process, so the output does not depend on how many
// run at once. An optional filter keeps only jobs whose line contains it.
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";

// Anything after the filter is handed to the script before `--list`
// (round 4: `--rehearsal`). Pass "" for no filter.
const [script, out, filter, ...flags] = process.argv.slice(2);
if (!script || !out) throw Error("Usage: panel.mjs run.ts out.jsonl [filter] [flags for the script...]");
const deno = (args) =>
  new Promise((resolve, reject) => {
    const p = spawn(
      "deno",
      ["run", "--no-lock", "--allow-read", script, ...args],
      { stdio: ["ignore", "pipe", "pipe"] },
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
const results = new Array(jobs.length);
const limit = Math.max(1, Math.min(8, availableParallelism() - 2));
let next = 0,
  done = 0,
  failed = 0;
const started = Date.now();
async function worker() {
  while (next < jobs.length) {
    const i = next++;
    // A job that throws is recorded and the rest still run.
    results[i] = await deno(jobs[i].split(" ")).catch((e) => {
      failed++;
      return JSON.stringify({ job: "failed", args: jobs[i], error: String(e.message).slice(-600) }) + "\n";
    });
    done++;
    if (done % 4 === 0 || done === jobs.length)
      console.error(
        done + "/" + jobs.length + " jobs · " + Math.round((Date.now() - started) / 1000) + " s",
      );
  }
}
await Promise.all(Array.from({ length: limit }, worker));
// A batch with a failed job goes to its own file, so that it cannot replace
// a whole panel written earlier.
const where = failed ? out + ".failed" : out;
writeFileSync(where, results.join(""));
console.error("wrote " + where + (failed ? " · " + failed + " jobs FAILED" : ""));
if (failed) process.exitCode = 1;
