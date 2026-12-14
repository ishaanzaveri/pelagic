import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  const width = Number(process.env.WIDTH || 960);
  const page = await browser.newPage({
    viewport: { width, height: Math.round((width * 9) / 16) },
  });
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
    if (errors.length < 3) console.log(m.type(), m.text().slice(0, 950));
  });
  page.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  await page.goto("http://127.0.0.1:5173/?inspect");
  await page.waitForFunction(() => !!window.simulation);
  const step = (n) => page.evaluate((n) => window.simulation.step(n), n);
  const key = (k) => page.keyboard.press(k);
  const state = () =>
    page.evaluate(() => {
      const { state: s, fauna, renderer } = window.simulation;
      const a = fauna.all[0];
      return [
        s.p.toArray().map((x) => +x.toFixed(2)),
        a.mode,
        a.nose.distanceTo(s.p).toFixed(2),
        renderer.info.render.triangles,
      ];
    });
  const shot = async (name) => {
    console.log(name, await state());
    await page.screenshot({ path: "qa-output/" + name + ".jpg", quality: 95 });
  };
  await step(105);
  await shot("title");
  await page.click("#settings");
  await shot("settings");
  await page.click("#resume");
  await page.click("#start");
  await step(10);
  await shot("shallows");
  let count = 0;
  while (
    !(await page.evaluate(() => window.simulation.fauna.near)) &&
    count++ < 45
  )
    await step(15);
  await shot("approach");
  await key("e");
  await step(25);
  await shot("redirect");
  await key("c");
  await page.mouse.move(200, 240);
  await page.mouse.down();
  await page.mouse.move(584, 231, { steps: 5 });
  await page.mouse.up();
  await step(12);
  await shot("side");
  await key("h");
  await step(50);
  await shot("hidden");
  await key("Escape");
  assert.ok(await page.locator("dialog").isVisible());
  await key("Escape");
  await key("h");
  await key("c");
  const view = async (name, p, yaw, pitch) => {
    await page.evaluate(
      ({ p, yaw, pitch }) => {
        const s = window.simulation.state;
        s.p.fromArray(p);
        s.yaw = yaw;
        s.pitch = pitch;
        s.bearing = yaw;
        s.velocity.set(0, 0, 0);
      },
      { p, yaw, pitch }
    );
    await step(7);
    await shot(name);
  };
  await view("reef", [0, -4.28, -20], -0.47, -0.21);
  await view("window", [0, -4, -21], 0, 1.08);
  await view("boat", [0, -1.31, -3], -2.65, 0.065);
  await view("surface", [0, -0.18, -3], -2.65, -0.12);
  await view("edge", [0, -9.1, -56], 0.35, -0.67);
  await view("wall", [1, -16, -69], -1.95, -0.43);
  await view("deep", [0, -61, -102], -0.47, 0.1);
  await page.evaluate(() => {
    const { state, fauna } = window.simulation,
      a = fauna.all[3];
    a.p.set(0, -5.3, -37);
    a.yaw = -1.34;
    a.cooldown = 20;
    a.change("cruise");
    a.goal.set(-14, -5.3, -34);
  });
  await view("hammerhead", [0, -5.2, -33], 0, 0.06);
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await step(190);
  await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  await shot("kick");
  assert.ok((await state())[0][2] < -38);
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
