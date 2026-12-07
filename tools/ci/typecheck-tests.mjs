// Typechecks the test code that `pnpm typecheck` does not cover (packages/*/test, tools/test, experiments/test, plus the
// tool code they import) against a recorded baseline, and fails only when a NEW error appears.
//
// Run: node tools/ci/typecheck-tests.mjs            check against tools/ci/typecheck-tests-baseline.txt
//      node tools/ci/typecheck-tests.mjs --update   re-record the baseline (say why in the commit)
//
// Why a baseline and not a clean run: some of these test files are hash-pinned by recorded experiments and must not be
// edited, so the existing errors cannot all be fixed in one go. The baseline is a ratchet: it should only shrink. Entries
// drop the line and column so moving code does not churn it; duplicates are kept (the same file can repeat an error).
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const BASELINE = fileURLToPath(new URL("./typecheck-tests-baseline.txt", import.meta.url));
const LINE = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/;

// `root` (optional) is the checkout directory: its occurrences inside messages (TS7016 quotes absolute paths) become
// "<root>", so the same code gives the same entries from a checkout at any path.
export function normalise(tscOutput, root) {
  const rootFwd = root ? root.replace(/\\/g, "/").replace(/\/+$/, "") : "";
  const out = [];
  for (const raw of tscOutput.split(/\r?\n/)) {
    const m = LINE.exec(raw);
    if (!m) continue;
    let message = m[5];
    if (rootFwd) message = message.replace(/\\/g, "/").split(rootFwd).join("<root>");
    out.push(`${m[1].replace(/\\/g, "/")}: ${m[4]}: ${message}`);
  }
  return out.sort();
}

// Errors tsc prints without a file position (bad config, missing type roots). normalise() skips them, so they must be
// caught separately or they would pass silently.
export function globalErrors(tscOutput) {
  return tscOutput.split(/\r?\n/).filter((l) => /^error TS\d+:/.test(l));
}

function counts(list) {
  const c = new Map();
  for (const e of list) c.set(e, (c.get(e) ?? 0) + 1);
  return c;
}

export function compare(current, baseline) {
  const cur = counts(current);
  const base = counts(baseline);
  const diff = (a, b) => {
    const r = [];
    for (const [k, n] of a) for (let i = 0; i < n - (b.get(k) ?? 0); i++) r.push(k);
    return r;
  };
  return { added: diff(cur, base), fixed: diff(base, cur) };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--update")) {
    console.error("usage: node tools/ci/typecheck-tests.mjs [--update]");
    process.exit(2);
  }
  const res = spawnSync("node_modules/.bin/tsc", ["-p", "tsconfig.tests.json", "--pretty", "false"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (res.error) {
    console.error(`could not run tsc: ${res.error.message}`);
    process.exit(2);
  }
  // tsc exits 0 (clean), 1 or 2 (diagnostics). A signal or any other status means it died, so its output is partial.
  if (res.signal || res.status === null || ![0, 1, 2].includes(res.status)) {
    console.error(`tsc did not finish normally (status ${res.status}, signal ${res.signal}); output is partial, not comparing`);
    process.exit(2);
  }
  const globals = globalErrors(res.stdout);
  if (globals.length) {
    console.error(`tsc reported errors with no file position:\n${globals.join("\n")}`);
    process.exit(2);
  }
  const current = normalise(res.stdout, ROOT);
  if (current.length === 0 && res.status !== 0) {
    console.error(`tsc exited ${res.status} with no parsable errors:\n${res.stdout}${res.stderr}`);
    process.exit(2);
  }
  if (args[0] === "--update") {
    writeFileSync(BASELINE, current.length ? current.join("\n") + "\n" : "");
    console.log(`baseline recorded: ${current.length} errors`);
    return;
  }
  const baseline = readFileSync(BASELINE, "utf8").split(/\r?\n/).filter(Boolean);
  const { added, fixed } = compare(current, baseline);
  if (added.length) {
    for (const e of added) console.error(`new: ${e}`);
    console.error("new type errors in test code; fix them, or if they are intended run with --update and say why in the commit");
    process.exit(1);
  }
  let line = `test typecheck: ${current.length} errors, none new`;
  if (fixed.length) line += `; ${fixed.length} fixed, run with --update so the baseline shrinks`;
  console.log(line);
}

// Compare real paths: run through a symlink, argv[1] keeps the link while import.meta.url resolves it.
function isEntryPoint() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (isEntryPoint()) main();
