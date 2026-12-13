// Bundle the development-only page with its local fonts for offline viewing.
import { build } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (!process.argv[2]) throw Error("Supply an output HTML path");
const root = fileURLToPath(new URL("../../apps/lab/", import.meta.url));
const page = resolve(root, process.argv[3] + "/index.html");
const { output } = await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: "error",
  build: {
    write: false,
    assetsInlineLimit: 200000,
    target: "es2023",
    rollupOptions: { input: page },
  },
});
const code = output.find((f) => f.type === "chunk").code;
const css = output
  .find((f) => f.fileName.endsWith(".css"))
  .source.replace(
    /\/fonts\/([\w.-]+\.woff2)/g,
    (_, f) =>
      "data:font/woff2;base64," +
      readFileSync(resolve(root, "public/fonts", f)).toString("base64"),
  );
const html = readFileSync(page, "utf8")
  .replace(/<link rel="icon".*>/, '<link rel="icon" href="data:,">')
  .replace(/<link rel="stylesheet".*>/, () => "<style>" + css + "</style>")
  .replace(
    /<script type="module".*<\/script>/,
    () => '<script type="module">' + code + "</script>",
  )
  .replace(
    "<!--site:header-->",
    '<header class="site-header"><div class="shell header-inner" style="justify-content:space-between"><b>Cadence Garden</b></div></header>',
  );
if (!html.includes(code) || !html.includes(css))
  throw Error("Could not inline assets");
writeFileSync(process.argv[2], html);
