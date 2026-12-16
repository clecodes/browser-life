// node docs/programme/export.mjs <directory containing the offline experiments>
import { build } from "vite";
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (!process.argv[2]) throw Error("Supply the output directory");
const out = resolve(process.argv[2]);
const root = fileURLToPath(new URL("../../apps/lab/", import.meta.url));
const page = join(root, "programme/index.html");
const entries = JSON.parse(
  readFileSync(new URL("index.json", import.meta.url), "utf8"),
);
const images = new Set(["credence-1200.png", ...entries.map((e) => e.image)]);
const { output } = await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: "error",
  build: { write: false, target: "es2023", rollupOptions: { input: page } },
});
const code = output.find((f) => f.type === "chunk" && f.isEntry).code;
const css = output
  .find((f) => f.fileName.endsWith(".css"))
  .source.replace(
    /\/fonts\/([\w.-]+\.woff2)/g,
    (_, font) =>
      "data:font/woff2;base64," +
      readFileSync(join(root, "public/fonts", font)).toString("base64"),
  );

mkdirSync(join(out, "evidence"), { recursive: true });
for (const image of images) {
  if (image !== basename(image) || !image.endsWith(".png"))
    throw Error("Expected a PNG filename");
  copyFileSync(
    join(import.meta.dirname, "evidence", image),
    join(out, "evidence", image),
  );
}
const bundled = readdirSync(out)
  .filter((f) => /^[\w-]+\.html$/.test(f))
  .map((f) => basename(f, ".html"));
const mark = readFileSync(join(root, "public/favicon.svg")).toString("base64");
const html = readFileSync(page, "utf8")
  .replace(
    '<html lang="en">',
    '<html lang="en" data-bundled="' + bundled.join(" ") + '">',
  )
  .replace(
    'href="/favicon.svg"',
    'href="data:image/svg+xml;base64,' + mark + '"',
  )
  .replace(/<link rel="stylesheet".*>/, () => "<style>" + css + "</style>")
  .replace(
    "<!--site:header-->",
    '<header class="site-header"><div class="shell header-inner" style="justify-content:space-between"><span class="site-brand"><img width="30" height="30" alt="" src="data:image/svg+xml;base64,' +
      mark +
      '"><span>Cadence<span class="brand-light"> Garden</span></span></span></div></header>',
  )
  .replace(
    /<script type="module".*<\/script>/,
    () => '<script type="module">' + code + "</script>",
  );
if (
  !html.includes(code) ||
  !html.includes(css) ||
  !html.includes("data-bundled=")
)
  throw Error("Could not inline programme assets");
writeFileSync(join(out, "index.html"), html);
