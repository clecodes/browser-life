// Build the offline gallery: one self-contained HTML file per world, the
// Shallows reference, and the gallery page that links them.
// From the checkout root:
//   node docs/emergence/tools/offline.mjs <empty output directory>
// Open <directory>/index.html from disk. Nothing is fetched.
import { build } from "vite";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (!process.argv[2]) throw Error("Supply the output directory");
const out = resolve(process.argv[2]);
const root = fileURLToPath(new URL("../../../apps/lab/", import.meta.url));
const docs = fileURLToPath(new URL("../", import.meta.url));
const entries = JSON.parse(readFileSync(join(docs, "index.json"), "utf8"));
const font = (css) =>
  css.replace(
    /\/fonts\/([\w.-]+\.woff2)/g,
    (_, f) =>
      "data:font/woff2;base64," +
      readFileSync(join(root, "public/fonts", f)).toString("base64"),
  );
const mark =
  "data:image/svg+xml;base64," +
  readFileSync(join(root, "public/favicon.svg")).toString("base64");

async function page(slug, edit = (html) => html) {
  const file = join(root, slug, "index.html");
  const { output } = await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: "error",
    build: {
      write: false,
      assetsInlineLimit: 200000,
      target: "es2023",
      rollupOptions: { input: file },
    },
  });
  const chunks = output.filter((f) => f.type === "chunk");
  if (chunks.length !== 1) throw Error(slug + " did not bundle to one script");
  const code = chunks[0].code;
  const css = font(output.find((f) => f.fileName.endsWith(".css")).source);
  const html = edit(readFileSync(file, "utf8"))
    .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="' + mark + '">')
    // The build gathers every stylesheet of a page into one file: the first
    // link becomes that file and any others go.
    .replace(/<link rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>")
    .replace(/[ \t]*<link rel="stylesheet"[^>]*>\n?/g, "")
    .replace(
      /<script type="module"[^>]*><\/script>/,
      () => '<script type="module">' + code + "</script>",
    )
    .replace("<!--site:header-->", "");
  if (!html.includes(code) || !html.includes(css))
    throw Error("Could not inline " + slug);
  return html;
}

mkdirSync(join(out, "evidence"), { recursive: true });
const slugs = ["shallows", ...entries.map((e) => e.slug)];
for (const slug of slugs) {
  writeFileSync(join(out, slug + ".html"), await page(slug));
  console.log("wrote " + slug + ".html");
}
for (const e of entries) {
  if (e.image !== basename(e.image) || !e.image.endsWith(".png"))
    throw Error("Expected a PNG filename");
  copyFileSync(join(docs, "evidence", e.image), join(out, "evidence", e.image));
}
writeFileSync(
  join(out, "index.html"),
  await page("emergence", (html) =>
    html.replace(
      '<html lang="en">',
      '<html lang="en" data-bundled="' + slugs.join(" ") + '">',
    ),
  ),
);
console.log("wrote index.html · open it from disk");
