// node tools/neritic/film.mjs ROUND SEED EVENT_TICK [URL] [NAME] [BODY]
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
const [r, s, t, base = "http://localhost:5847/neritic/"] =
  process.argv.slice(2);
const stem = "docs/neritic/plates/" + (process.argv[6] || r.padStart(2, "0"));
const stride = Number(process.env.NERITIC_STEP ?? 1);
const frames = Number(process.env.NERITIC_FRAMES ?? 42);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto(
    base +
      "?round=" +
      r +
      "&seed=" +
      s +
      "&tick=" +
      (+t - 16) +
      "&quiet=1&paused=1&mode=" + (process.env.NERITIC_ARM || "live") +
      (process.argv[7] ? "&lens=" + Number(process.argv[7]) : ""),
  );
  await page.waitForFunction(() => typeof window.advanceTime === "function");
  if (process.argv[7]) {
    const lens = await page.evaluate(
      () => JSON.parse(window.render_game_to_text()).lens,
    );
    if (lens !== Number(process.argv[7]))
      throw Error("Subject missing at start of clip");
  }
  const out = spawn(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      "12",
      "-i",
      "-",
      "-an",
      "-vcodec",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-movflags",
      "+faststart",
      stem + ".mp4",
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(out, "exit");
  for (let i = 0; i < frames; i++) {
    const [jpg, tick, births] = await page.evaluate(
      (step) => {
        window.advanceTime((1000 * step) / 12);
        const { tick, births } = JSON.parse(window.render_game_to_text());
        return [
          document
            .querySelector("canvas")
            .toDataURL("image/jpeg", 0.93)
            .split(",")[1],
          tick,
          births,
        ];
      },
      i === 0 ? 1 : stride,
    );
    if (i === 0 || i === 15 || i === frames - 1)
      console.log(r, s, tick, births);
    if (i === 21) await page.screenshot({ path: stem + ".jpg", quality: 91 });
    if (!out.stdin.write(Buffer.from(jpg, "base64")))
      await once(out.stdin, "drain");
  }
  out.stdin.end();
  if ((await done)[0] || errors.length) throw Error(String(errors));
} finally {
  await browser.close();
}
