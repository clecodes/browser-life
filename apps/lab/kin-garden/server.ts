import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { setImmediate } from "node:timers/promises";
import type { Plugin } from "vite";
import { advance, decode, edition, encode, founders } from "../src/kin-garden/dawn.ts";
import { Recorder } from "../src/kin-garden/history.ts";

// One local Vite process owns the clock. A request names the dawn it saw,
// so simultaneous visitors and retries can only produce one successor.
export function gardenStore(dir: string) {
  mkdirSync(dir, { recursive: true });
  const file = (n: number) => join(dir, n + ".json");
  function save(n: number, record: string) {
    writeFileSync(file(n) + ".part", record);
    renameSync(file(n) + ".part", file(n));
  }
  if (!existsSync(file(0))) save(0, encode(founders()));
  let head = readdirSync(dir).reduce((n, f) => /^\d+\.json$/.test(f) ? Math.max(n, parseInt(f)) : n, 0);
  let pending: Promise<void> | undefined;
  const read = (n: number) => readFileSync(file(n), "utf8");
  // These are disposable derivatives. Older gardens need no migration.
  const cachePath = (n: number, hash: string, kind: string) => join(dir, `${n}-${hash}-v1.${kind}.gz`);
  function cache(n: number, hash: string, recorder: Recorder) {
    for (const [kind, json] of [["events", JSON.stringify(recorder.history)], ["frames", encode(recorder.frames)]]) {
      const path = cachePath(n, hash, kind);
      writeFileSync(path + ".part", gzipSync(json, { level: 2 }));
      renameSync(path + ".part", path);
    }
  }
  const rebuilding = new Map<number, Promise<void>>();
  return {
    read,
    current: () => head,
    async history(n: number, kind: "events" | "frames") {
      if (!Number.isInteger(n) || n < 1 || n > head) throw Error("Unknown dawn");
      const expected = decode(read(n), n);
      const path = cachePath(n, expected.hash, kind);
      if (!existsSync(path)) {
        if (!rebuilding.has(n)) {
          const from = decode(read(n - 1), n - 1);
          const recorder = new Recorder(from.state);
          rebuilding.set(n, advance(from, setImmediate, recorder).then(actual => {
            if (encode(actual) !== encode(expected)) throw Error("Replay differs from saved dawn");
            cache(n, expected.hash, recorder);
          }).finally(() => rebuilding.delete(n)));
        }
        await rebuilding.get(n);
      }
      return readFileSync(path);
    },
    async next(expected: number) {
      if (head !== expected) return;
      if (pending) return pending;
      const from = decode(read(head), head);
      const recorder = new Recorder(from.state);
      pending = advance(from, setImmediate, recorder).then(dawn => {
        save(dawn.number, encode(dawn));
        head = dawn.number;
        try { cache(head, dawn.hash, recorder); }
        catch (error) { console.warn("Kin replay cache will be rebuilt on demand", error); }
      }).finally(() => { pending = undefined; });
      await pending;
    },
  };
}

export function kinGarden(root: string): Plugin {
  return {
    name: "local-kin-garden",
    apply: "serve",
    configureServer(server) {
      let store: ReturnType<typeof gardenStore> | undefined;
      server.middlewares.use(async (req, res, next) => {
        const route = /^\/kin-garden\/record\/(head|\d+)(?:\/(events|frames))?$/.exec(req.url ?? "");
        if (!route) return next();
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "application/json");
        try {
          const port = req.socket.localPort;
          store ??= gardenStore(join(root, edition, String(port)));
          const n = Number(route[1]);
          if (route[2]) {
            if (req.method !== "GET" || !(n >= 1 && n <= store.current())) {
              res.writeHead(400).end();
              return;
            }
            const data = await store.history(n, route[2] as "events" | "frames");
            res.setHeader("Content-Encoding", "gzip");
            res.end(data);
          } else if (req.method === "GET" && route[1] === "head") {
            res.end(JSON.stringify(store.current()));
          } else if (req.method === "GET" && n <= store.current()) {
            res.end(store.read(n));
          } else if (req.method === "POST" && req.headers["sec-fetch-site"] === "same-origin" &&
              req.headers["x-kin-garden"] === edition && n <= store.current()) {
            await store.next(n);
            res.end(JSON.stringify(store.current()));
          } else res.writeHead(400).end();
        } catch (error) {
          console.error(error);
          res.writeHead(500).end();
        }
      });
    },
  };
}
