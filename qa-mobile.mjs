import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";

const wk = !!process.env.WEBKIT;
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || "chrome",
      args: ["--enable-unsafe-swiftshader"],
    });

try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.setDefaultTimeout(15000);
  await page.goto("http://127.0.0.1:5173/?inspect");
  await page.waitForFunction(() => !!window.simulation);
  const step = (n) => page.evaluate((n) => window.simulation.step(n), n);
  const state = () =>
    page.evaluate(() => {
      const { state: s, fauna } = window.simulation;
      return {
        depth: -s.p.y,
        z: s.p.z,
        effort: s.effort,
        yaw: s.yaw,
        bearing: s.bearing,
        mode: fauna.all[0].mode,
        speed: s.velocity.length(),
        scuba: s.dive.scuba,
      };
    });
  const shot = (name) =>
    page.screenshot({
      path: "qa-output/mobile-" + (wk ? "wk-" : "") + name + ".jpg",
      quality: 90,
      scale: "css",
    });
  const tap = (selector) => page.locator(selector).tap();
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        )
    );
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height });
    await settle();
    assert.deepEqual(await page.locator("canvas").boundingBox(), {
      x: 0,
      y: 0,
      width,
      height,
    });
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    await step(1);
  };
  const point = async (selector, dx = 0, dy = 0) => {
    const box = await page.locator(selector).boundingBox();
    return { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy };
  };
  // Chromium exposes simultaneous contacts. WebKit supports taps, with mouse
  // drags exercising the same pointer capture path for sustained holds.
  const session = wk ? null : await page.context().newCDPSession(page);
  const contacts = new Map();
  async function contact(type, id, position) {
    if (wk) {
      if (position) await page.mouse.move(position.x, position.y);
      if (type === "touchStart") await page.mouse.down();
      if (type === "touchEnd") await page.mouse.up();
      return;
    }
    if (position) contacts.set(id, { id, ...position });
    const points =
      type === "touchCancel"
        ? []
        : type === "touchEnd"
        ? [contacts.get(id)]
        : [...contacts.values()];
    if (!position) contacts.delete(id);
    await session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points,
    });
    // Wait for coalesced touch moves before stepping the manual game clock.
    if (type === "touchMove") await settle();
  }
  const hold = async (selector, dx = 0, dy = 0) =>
    contact("touchStart", 1, await point(selector, dx, dy));
  const release = () => contact("touchEnd", 1);
  await step(100);
  await shot("title");
  await resize(667, 300);
  await shot("title-wide");
  await resize(390, 844);
  await tap("#settings");
  assert.match(await page.innerText("#controls"), /Stick/);
  await shot("settings");
  await tap("#resume");
  await tap("#start");
  await step(10);
  assert.ok(await page.isVisible("#stick"));
  await shot("start");
  for (let i = 0; i < 48 && !(await page.isVisible("#redirect")); i++)
    await step(15);
  await shot("prompt");
  await tap("#redirect");
  assert.equal((await state()).mode, "intercept");
  await step(180);
  await hold("#rise");
  await step(120);
  await release();
  await tap("#boatNav");
  await tap("#scuba");
  await shot("deck");
  await resize(844, 390);
  await shot("deck-wide");
  await tap("#launch");
  await step(5);
  assert.ok((await state()).scuba);
  await shot("scuba");
  if (wk) await tap("#power");
  await hold("#stick", 0, -35);
  if (session) {
    await contact("touchStart", 2, await point("#power"));
    await contact("touchEnd", 2);
    assert.equal(await page.getAttribute("#power", "aria-pressed"), "true");
    await contact("touchStart", 2, await point("#descend"));
  }
  await step(60);
  const moving = await state();
  assert.equal(moving.effort, 1);
  assert.ok(moving.z < -0.5);
  if (session) {
    assert.ok(moving.depth > 2.3);
    await contact("touchEnd", 2);
    await contact("touchStart", 2, { x: 390, y: 150 });
    await contact("touchMove", 2, { x: 490, y: 160 });
    await step(15);
    assert.ok((await state()).yaw > 0.5);
    await contact("touchEnd", 2);
  }
  await contact("touchMove", 1, await point("#stick", 36, 0));
  await step(30);
  assert.ok((await state()).bearing > 0.3);
  await contact("touchMove", 1, await point("#stick", 0, 36));
  await step(60);
  assert.ok((await state()).speed < 0.15, JSON.stringify(await state()));
  await release();
  if (session) {
    await contact("touchStart", 1, { x: 330, y: 140 });
    await contact("touchStart", 2, { x: 480, y: 140 });
    await contact("touchMove", 2, { x: 560, y: 140 });
    await contact("touchEnd", 2);
    await release();
    assert.ok(
      Number(await page.locator('input[type="range"]').nth(2).inputValue()) < 3
    );
  }
  await tap("#freeLook");
  await step(1);
  assert.equal(await page.getAttribute("#freeLook", "aria-pressed"), "true");
  await hold("#descend");
  await step(50);
  if (session) await contact("touchCancel", 1);
  else await release();
  await step(1);
  assert.equal((await state()).effort, 0.13);
  await shot("free-look");
  if (session) {
    await hold("#stick", 0, -35);
    await contact("touchStart", 2, await point("#pause"));
    await contact("touchEnd", 2);
    await release();
  } else await tap("#pause");
  await shot("pause-wide");
  await tap("#resume");
  await step(1);
  assert.equal((await state()).effort, 0.13);
  assert.equal(await page.getAttribute("#power", "aria-pressed"), "false");
  await resize(375, 667);
  await shot("scuba-tall");
  await resize(667, 320);
  await shot("scuba-small");
  // Check a short landscape viewport and a small phone with the stop active.
  await page.evaluate(() => {
    const { state, fauna } = window.simulation;
    fauna.disengage();
    state.p.set(0, -39, -102);
    state.health = 80;
    state.velocity.set(0, 0, 0);
  });
  for (const [width, height] of [
    [568, 280],
    [320, 568],
  ]) {
    await resize(width, height);
    await shot("stop-" + width);
    const overlap = await page.evaluate(() => {
      const boxes = [
        ...document.querySelectorAll(
          "#computer, #boatNav, #pause, #freeLook, #stick, #power, #rise, #descend, #health, #look"
        ),
      ].map((el) => el.getBoundingClientRect());
      return boxes.some(
        (a, i) =>
          a.left < 0 ||
          a.top < 0 ||
          a.right > innerWidth ||
          a.bottom > innerHeight ||
          boxes
            .slice(i + 1)
            .some(
              (b) =>
                a.left < b.right &&
                b.left < a.right &&
                a.top < b.bottom &&
                b.top < a.bottom
            )
      );
    });
    assert.equal(overlap, false, "HUD collision at " + width);
  }
  await page.evaluate(() => (window.simulation.state.dive.air = 0));
  await step(2);
  await tap("#free");
  await tap("#launch");
  await step(2);
  await page.evaluate(() => (window.simulation.state.dive.air = 0));
  await step(2);
  await tap("#recover");
  assert.ok(await page.isVisible("#deck"));
  assert.deepEqual(errors, []);
  console.log(wk ? "WebKit" : "Chrome", "mobile gameplay passed");
} finally {
  await browser.close();
}
