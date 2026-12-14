import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
    if (errors.length < 3) console.log(m.type(), m.text().slice(0, 950));
  });
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e);
  });
  page.on("response", (r) => {
    if (!r.ok() || new URL(r.url()).origin !== "http://127.0.0.1:4173")
      errors.push(r.url());
  });
  const shot = (name) =>
    page.screenshot({ path: "qa-output/" + name + ".jpg", quality: 94 });
  // Measure the browser's animation frame ceiling independently of WebGL.
  const baseline = await page.evaluate(async () => {
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(resolve));
    const start = await frame();
    let end;
    for (let n = 0; n < 45; n++) end = await frame();
    return 45000 / (end - start);
  });
  console.log("Blank page FPS", baseline);
  await page.goto("http://127.0.0.1:4173/");
  await page.waitForSelector("#start:enabled");
  await page.waitForTimeout(1650);
  console.log(
    await page.evaluate(() => {
      const gl = document.querySelector("canvas").getContext("webgl2");
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      return ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
    })
  );
  await shot("opening");
  await page.click("#start");
  await page.waitForTimeout(1100);
  const fps = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const start = performance.now();
          let n = 0;
          const frame = (t) => {
            if (t - start < 3600) {
              n++;
              requestAnimationFrame(frame);
            } else resolve((1000 * n) / (t - start));
          };
          requestAnimationFrame(frame);
        })
    );
  console.log("Shallows 1080p FPS", await fps());
  await shot("dive");
  // Let the first pass play out without a redirect or any evasive input.
  await page.waitForFunction(
    () => document.getElementById("health").textContent === "Health 80%",
    null,
    { timeout: 12000 }
  );
  await shot("ignored");
  await page.keyboard.down("w");
  await page.keyboard.down("Shift");
  console.log("Swimming 1080p FPS", await fps());
  await page.keyboard.up("Shift");
  await page.keyboard.up("w");
  await shot("swim");
  await page.keyboard.press("Escape");
  await page.locator("select").selectOption("0");
  await page.getByRole("checkbox").check();
  await page.click("#resume");
  await page.keyboard.press("h");
  assert.ok(await page.locator("#hud").isHidden());
  console.log("Low 1080p FPS", await fps());
  if (process.env.RECORD) {
    await page.keyboard.press("Escape");
    await page.locator("select").selectOption("2");
    await page.click("#resume");
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      const recorder = new MediaRecorder(
        document.querySelector("canvas").captureStream(24),
        { mimeType: "video/webm" }
      );
      const data = [];
      recorder.ondataavailable = (e) => data.push(e.data);
      window.stopVideo = () =>
        new Promise((resolve) => {
          recorder.onstop = () => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.readAsDataURL(new Blob(data));
          };
          recorder.stop();
        });
      recorder.start();
    });
    await page.keyboard.down("w");
    await page.waitForTimeout(3800);
    await page.keyboard.up("w");
    await page.keyboard.press("c");
    await page.mouse.move(900, 600);
    await page.mouse.down();
    await page.mouse.move(1300, 500, { steps: 70 });
    await page.mouse.up();
    await page.waitForTimeout(1000);
    const data = await page.evaluate(() => window.stopVideo());
    await writeFile("qa-output/swim.webm", Buffer.from(data, "base64"));
    // Decode frames from the captured gameplay for visual regression review.
    await page.evaluate(async (data) => {
      const v = document.createElement("video");
      v.src = "data:video/webm;base64," + data;
      v.muted = true;
      v.style.cssText = "width:100vw;position:fixed;inset:0;z-index:99";
      document.body.append(v);
      await new Promise((resolve) => (v.onloadeddata = resolve));
    }, data);
    for (const time of [0.6, 2.3, 4.6]) {
      await page.locator("video").evaluate(
        (v, t) =>
          new Promise((resolve) => {
            v.onseeked = resolve;
            v.currentTime = t;
          }),
        time
      );
      await page
        .locator("video")
        .screenshot({ path: "qa-output/frame" + time + ".jpg" });
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
