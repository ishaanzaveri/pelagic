import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({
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
  // Keep the random visitor out of unrelated scenes.
  await page.evaluate(() => (window.simulation.fauna.visitor.cooldown = 999));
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
    await page.screenshot({
      path: "qa-output/" + (process.env.WEBKIT ? "wk-" : "") + name + ".jpg",
      quality: 95,
    });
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
  assert.equal((await state())[1], "close");
  assert.ok(await page.isVisible("#warning"));
  const initialGap = Number((await state())[2]);
  await key("e"); // Early input does not pre-arm a redirect.
  assert.equal((await state())[1], "close");
  await step(55);
  assert.ok(await page.isVisible("#redirect"));
  const remaining = () =>
    page.evaluate(() => window.simulation.fauna.challenge.remaining);
  const windowStart = await remaining();
  assert.ok(windowStart >= 2.1 && windowStart <= 2.5);
  await key("Escape");
  await step(120);
  assert.equal(await remaining(), windowStart);
  await key("Escape");
  await step(60);
  assert.ok(initialGap - Number((await state())[2]) > 1.65);
  await shot("timing");
  await key("e");
  assert.equal((await state())[1], "intercept");
  const contact = () =>
    page.evaluate(() => {
      const { state: s, fauna: f } = window.simulation;
      const a = f.all[0];
      const nose = a.p.clone().add(a.rig.snout());
      return { gap: s.palm().distanceTo(nose), x: nose.x, yaw: a.yaw };
    });
  for (let i = 0; i < 36 && (await state())[1] === "intercept"; i++)
    await step(4);
  assert.equal((await state())[1], "redirect");
  const start = await contact();
  await shot("redirect");
  await step(22);
  const pushed = await contact();
  console.log("Shark contact", start, pushed);
  assert.ok(start.gap < 0.08 && pushed.gap < 0.08);
  assert.ok(
    Math.abs(pushed.x - start.x) > 0.12 &&
      Math.abs(pushed.yaw - start.yaw) > 0.15
  );
  await shot("push");
  await step(13);
  assert.equal(await page.evaluate(() => window.simulation.state.aim), null);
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
  assert.ok(await page.locator("#hud").isHidden());
  await key("Escape");
  assert.ok(await page.locator("dialog").isVisible());
  await key("Escape");
  await key("h");
  await key("c");
  await step(37);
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
  await view("reef", [0, -4.28, -20], 0.65, -0.21);
  await view("coral", [-1.1, -3.8, -23.5], -1.26, -0.26);
  await view("window", [0, -4, -21], 0, 1.08);
  await view("boat", [-1, -2.1, 8], -1.24, 0.13);
  await view("surface", [0, -0.18, -3], -2.65, -0.12);
  await view("edge", [0, -9.1, -56], 0.35, -0.67);
  await view("wall", [1, -16, -69], -1.95, -0.43);
  await view("deep", [0, -61, -102], -0.47, 0.1);
  assert.ok((await state())[0][1] < -60);
  await page.evaluate(() => {
    const { state, fauna } = window.simulation,
      a = fauna.all[3];
    a.p.set(0, -5.3, -37);
    a.yaw = -1.34;
    a.cooldown = 20;
    a.change("cruise");
    a.goal.set(-14, -5.3, -34);
  });
  await view("hammerhead", [1.55, -6.6, -34], -0.27, 0.12);
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await step(190);
  await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  await shot("kick");
  assert.ok((await state())[0][2] < -38);
  const hold = async (k, n) => {
    await page.keyboard.down(k);
    await step(n);
    await page.keyboard.up(k);
  };
  await hold("s", 60);
  assert.ok(
    await page.evaluate(() => window.simulation.state.velocity.length() < 0.2)
  );
  await hold("d", 45);
  assert.ok(await page.evaluate(() => window.simulation.state.bearing > 0.4));
  await hold("a", 45);
  await hold("q", 60);
  const depth = (await state())[0][1];
  await hold("Space", 105);
  assert.ok((await state())[0][1] > depth);
  await page.mouse.wheel(0, 170);
  await page.waitForTimeout(100);
  await key("Escape");
  assert.ok(
    Number(await page.locator('input[type="range"]').nth(2).inputValue()) > 3.68
  );
  await page.locator('input[type="checkbox"]').check();
  await key("Escape");
  const encounter = () =>
    page.evaluate(() => {
      const { state: s, fauna } = window.simulation;
      fauna.disengage();
      const a = fauna.all[0];
      s.p.set(0, -2, 0);
      s.velocity.set(0, 0, 0);
      a.p.set(0, -2, -2.8);
      a.yaw = Math.PI;
      a.pitch = 0;
      a.change("approach");
      a.speed = 0.45;
      a.turn = 0;
    });
  const health = () => page.evaluate(() => window.simulation.state.health);
  await encounter();
  await step(75);
  assert.equal(await health(), 100);
  await key("Escape");
  await page.locator('input[type="checkbox"]').uncheck();
  await key("Escape");
  await encounter();
  await step(70);
  await shot("bite");
  assert.equal(await health(), 80);
  await step(680);
  assert.ok((await health()) > 80);
  await page.evaluate(() => {
    window.simulation.state.health = 20;
  });
  await encounter();
  await step(222);
  assert.equal(await health(), 100);
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await step(840);
  await shot("channel");
  await step(600);
  await shot("crossing");
  await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  assert.ok((await state())[0][2] < -58);
  await step(160);
  const whale = await page.evaluate(() =>
    window.simulation.fauna.whale.p.toArray()
  );
  await key("h");
  await view("whale", [whale[0], whale[1] - 1.5, whale[2] + 11], 0, 0.075);
  await view("blue", [0, -24, -98], Math.PI, 0.35);
  await key("h");
  const profile = () => page.evaluate(() => window.simulation.state.dive);
  await key("b");
  assert.equal((await profile()).aboard, false);
  await page.evaluate(() => (window.simulation.state.dive.air = 0.18));
  await step(1);
  assert.ok(await page.locator("#breath.low").isVisible());
  assert.ok(
    Number(await page.locator("#blackout").evaluate((e) => e.style.opacity)) >
      0.3
  );
  await shot("lowBreath");
  await page.evaluate(() => (window.simulation.state.dive.air = 0.0005));
  await step(10);
  assert.equal((await profile()).aboard, true);
  assert.ok(await page.locator("#death").isVisible());
  await shot("blackout");
  await key("Enter");
  await shot("rescue");
  await page.click("#free");
  await page.click("#launch");
  await step(180);
  assert.ok((await profile()).air < 0.98);
  await hold("Space", 160);
  assert.equal((await profile()).air, 1);
  await shot("boarding");
  await key("b");
  await step(4);
  assert.equal((await profile()).aboard, true);
  await key("2");
  await step(5);
  await shot("deck");
  await key("Enter");
  await step(180);
  assert.ok((await profile()).air > 0.99);
  assert.ok(await page.locator("#computer").isVisible());
  await shot("scuba");
  await key("c");
  await page.mouse.move(220, 220);
  await page.mouse.down();
  await page.mouse.move(530, 244, { steps: 5 });
  await page.mouse.up();
  await step(50);
  await shot("rig");
  await key("c");
  await step(30);
  await view("limit", [0, -39.8, -95], 0, -0.24);
  await hold("q", 90);
  assert.equal((await profile()).deepest, 40);
  assert.equal((await state())[0][1], -40);
  await shot("limit");
  await view("descent", [0, -18, -83], 0, -0.23);
  assert.equal((await profile()).stop, 15);
  await hold("Space", 570);
  assert.ok(Math.abs((await state())[0][1] + 5) < 0.01);
  await shot("stop");
  const atStop = await profile();
  await key("Escape");
  await step(120);
  assert.deepEqual(await profile(), atStop);
  await key("Escape");
  await hold("q", 100);
  const partial = (await profile()).stop;
  assert.ok(partial < 15 && partial > 0);
  await step(60);
  assert.equal((await profile()).stop, partial);
  await hold("Space", 1150);
  assert.equal((await profile()).completed, true);
  assert.ok((await state())[0][1] > -0.45);
  const reserve = (await profile()).air;
  await step(50);
  assert.equal((await profile()).air, reserve);
  await view("emptyTank", [0, -8, -77], 0, 0);
  await page.evaluate(() => (window.simulation.state.dive.air = 0.0002));
  await step(20);
  assert.ok((await profile()).reason.includes("Tank"));
  await key("1");
  await key("Enter");
  await step(2);
  assert.ok(await page.locator("#breath").isVisible());
  // Back the blade tips into the cliff and a coral head with the torso clear.
  const collisions = await page.evaluate(async () => {
    const { state: s, step, fauna } = window.simulation;
    const { floor, nearby } = window.simulation;
    fauna.disengage();
    s.yaw = s.bearing = s.pitch = 0;
    const results = [];
    for (const site of ["wall", "coral"]) {
      const tip = s.finSamples()[4];
      let target;
      if (site === "wall") {
        target = s.p.clone().set(0, floor(0, -63) - 1, -63);
      } else {
        const head = nearby({ x: -5, z: -15 })
          .filter(
            (b) =>
              b.p.distanceTo(s.p.clone().set(-5, -3, -15)) < 4 && b.r.x < 1.15
          )
          .sort((a, b) => b.p.y + b.r.y - (a.p.y + a.r.y))[0];
        target = head.p.clone();
        target.y += head.r.y * 0.83;
      }
      s.p.copy(target).sub(tip);
      s.velocity.set(0, 0, 0);
      const clearance = () =>
        Math.min(
          ...s.finSamples().map((offset) => {
            const p = offset.add(s.p);
            return Math.min(
              p.y - floor(p.x, p.z),
              ...nearby(p).map(
                (b) => p.clone().sub(b.p).divide(b.r).length() - 1
              )
            );
          })
        );
      const before = clearance();
      step(3);
      results.push({ site, before, after: clearance() });
    }
    return results;
  });
  console.log("Blade clearance", collisions);
  for (const { before, after } of collisions)
    assert.ok(before < 0 && after >= 0);
  // Exercise the wildlife's own steering and encounter logic.
  const visits = await page.evaluate(() => {
    const { state: s, fauna: f, step } = window.simulation;
    f.disengage();
    s.dive.launch();
    s.dive.gear = "scuba";
    s.p.set(0, -8, -101);
    s.velocity.set(0, 0, 0);
    s.yaw = s.bearing = s.pitch = 0;
    const v = f.visitor;
    v.cooldown = 0;
    v.side = 1;
    const whale = f.whale;
    whale.p.set(-31, -10, -112);
    whale.yaw = Math.PI / 2;
    whale.cooldown = 0;
    const dolphin = f.dolphins[0];
    dolphin.p.set(15, -7, -104);
    dolphin.yaw = -Math.PI / 2;
    dolphin.cooldown = 0;
    step(1);
    const active = [v, whale, dolphin].map((a) => a.visit > 0);
    step(240);
    return {
      active,
      pod: dolphin.p.distanceTo(s.p),
      whale: whale.p.distanceTo(s.p),
    };
  });
  console.log("Wildlife visits", visits);
  assert.ok(
    visits.active.every(Boolean) && visits.pod < 11 && visits.whale < 30
  );
  await page.evaluate(() => {
    const { state: s, fauna: f } = window.simulation;
    const delta = f.dolphins[0].p.clone().sub(s.p);
    s.yaw = Math.atan2(delta.x, -delta.z);
    s.free = true;
    s.pitch = -0.14;
  });
  await step(1);
  await shot("pod");
  await page.evaluate(() => (window.simulation.state.free = false));
  await step(1574);
  const visitor = await page.evaluate(() => {
    const { fauna: f, state: s } = window.simulation;
    return {
      d: f.visitor.p.distanceTo(s.p),
      attacks: f.visitor.shark,
      p: f.visitor.p.toArray(),
    };
  });
  console.log("Whale shark", visitor);
  assert.ok(visitor.d < 19 && !visitor.attacks);
  await view(
    "visitor",
    [visitor.p[0], visitor.p[1] + 1.8, visitor.p[2] + 5.7],
    0,
    -0.25
  );
  for (const id of [3, 5]) {
    const pass = await page.evaluate((id) => {
      const { state: s, fauna: f, step } = window.simulation;
      f.disengage();
      s.p.set(0, -6, -125);
      s.velocity.set(0, 0, 0);
      const a = f.all[id];
      a.change("cruise");
      a.cooldown = 0;
      a.p.set(0, -6, -134);
      a.yaw = Math.PI;
      a.turn = a.pitch = 0;
      let frames = 0;
      while (!f.near && frames++ < 90) step(10);
      // An optional circle can leave an active approach at the time limit.
      while (!f.near && a.mode === "approach" && frames++ < 170) step(10);
      return [a.kind, a.mode];
    }, id);
    console.log("Close pass", pass);
    assert.equal(pass[1], "close");
    await shot(pass[0]);
    // Catch each species as soon as the input window opens.
    while ((await remaining()) > 2.5) await step(2);
    await key("e");
    const touch = await page.evaluate((id) => {
      const { step, fauna: f, state: s } = window.simulation;
      const a = f.all[id];
      for (let i = 0; i < 42 && a.mode === "intercept"; i++) step(4);
      return [a.mode, s.palm().distanceTo(a.p.clone().add(a.rig.snout()))];
    }, id);
    console.log("Palm contact", pass[0], touch);
    assert.equal(touch[0], "redirect");
    assert.ok(touch[1] < 0.1);
    await shot("touch-" + pass[0]);
    await step(45);
  }
  const motion = await page.evaluate(() => {
    const { state: s, fauna: f, step } = window.simulation;
    const turtle = f.all.find((a) => a.kind === "green-sea-turtle");
    turtle.p.copy(s.p).add(s.p.clone().set(0, 0, -60));
    const distances = [];
    for (let i = 0; i < 20; i++) {
      const old = turtle.p.clone();
      step(1);
      distances.push(old.distanceTo(turtle.p));
    }
    return [Math.min(...distances), Math.max(...distances)];
  });
  console.log("Distant turtle displacement per frame", motion);
  assert.ok(motion[0] > 0 && motion[1] < 0.02);
  // Keep a diver beside the tiger in the narrowest part of each arch.
  // Check both exits and ensure it swims out without a collision teleport.
  const crossings = await page.evaluate(() => {
    const { state: s, fauna: f, arches } = window.simulation;
    f.disengage();
    const shark = f.all[0];
    const results = [];
    for (const { x, y, z } of arches)
      for (const sign of [-1, 1]) {
        s.p.set(x - 0.66, y + 1.5, z);
        s.velocity.set(0, 0, 0);
        shark.p.set(x + 0.19, y + 1.6, z + 0.12);
        shark.yaw = sign > 0 ? Math.PI : 0;
        shark.pitch = shark.turn = 0;
        shark.speed = shark.pace;
        shark.change("cruise");
        shark.cooldown = 30;
        shark.goal.set(x, y + 1.6, z + sign * 10);
        let largestStep = 0;
        for (let i = 0; i < 360; i++) {
          const before = shark.p.clone();
          f.update(1 / 60, i / 60);
          largestStep = Math.max(largestStep, before.distanceTo(shark.p));
        }
        results.push({
          x,
          z,
          sign,
          progress: (shark.p.z - z) * sign,
          largestStep,
          cleared: shark.exit === null,
        });
      }
    return results;
  });
  console.log("Tiger shark crossings", crossings);
  for (const crossing of crossings) {
    assert.ok(
      crossing.progress > 5 && crossing.largestStep < 0.1 && crossing.cleared,
      JSON.stringify(crossing)
    );
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
