#!/usr/bin/env node
// Headless 1280x720 screenshot capture for ecology worlds via Playwright Chromium.
// Usage: node docs/ecology/capture.mjs <roundNum> <slug> <seed> [skipTicks] [port]
import { chromium } from "@playwright/test";
import { mkdirSync, copyFileSync } from "node:fs";
import { resolve } from "node:path";

const [roundArg, slug, seedArg, skipArg = "30720", port = "5347"] = process.argv.slice(2);
if (!roundArg || !slug || !seedArg) {
  console.error("Usage: node docs/ecology/capture.mjs <roundNum> <slug> <seed> [skipTicks] [port]");
  process.exit(1);
}
const rr = String(roundArg).padStart(2, "0");
const seed = Number(seedArg);
const skip = Number(skipArg);
const root = resolve(import.meta.dirname, "../..");
const roundDir = resolve(root, `docs/ecology/rounds/${rr}/evidence`);
const outRound = resolve(roundDir, `seed${seed}-day32.png`);
const outGallery = resolve(root, `docs/ecology/evidence/r${rr}-${slug}.png`);
mkdirSync(roundDir, { recursive: true });

const url = `http://127.0.0.1:${port}/${slug}/?seed=${seed}&skip=${skip}`;
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "load", timeout: 180_000 });
  await page.waitForSelector("canvas", { timeout: 60_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: outRound });
  copyFileSync(outRound, outGallery);
  if (errors.length > 0) {
    console.error("Page errors during capture:", errors);
    process.exitCode = 1;
  } else {
    console.log(`Captured ${outRound} and ${outGallery}`);
  }
} finally {
  await browser.close();
}
