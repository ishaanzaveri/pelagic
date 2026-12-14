import { reef, mooring } from "./reef";
import { wildlife } from "./wildlife";
import { shoals } from "./shoals";
import * as T from "three";
import { ocean, water } from "./ocean";
import { terrain, loadTerrainMaps, floor, nearby, arches } from "./terrain";
import { prefs, swim } from "./swim";
import { clamp } from "./math";
import { ui } from "./interface";

async function start() {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  const canvas = renderer.domElement;
  document.body.prepend(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.045, 450);
  const { state, reset, update, onDeck, poseArms } = swim(scene, camera);
  const animals = wildlife(scene, state);
  await loadTerrainMaps();
  const loading = Promise.all([animals, reef(scene)]);
  const light = ocean(scene),
    tiles = terrain(scene),
    boat = mooring(scene),
    fish = shoals(scene);
  const [fauna, coral] = await loading;
  let resized = true;
  function resize() {
    resized = true;
    // Read CSS dimensions so the previous drawing buffer cannot widen the
    // mobile viewport when rotating from landscape back to portrait.
    const { clientWidth: width, clientHeight: height } = canvas;
    camera.aspect = width / height;
    camera.fov = prefs.fov;
    // Widen the view on tall screens so nearby animals stay in frame.
    camera.zoom = Math.sqrt(clamp(camera.aspect, 0.45, 1));
    camera.updateProjectionMatrix();
    renderer.shadowMap.enabled = prefs.quality > 0;
    renderer.setPixelRatio(prefs.resolution);
    renderer.setSize(width, height, false);
    water.clarity.value = prefs.clarity;
  }
  resize();
  window.addEventListener("resize", resize);
  const hud = ui(canvas, state, resize, fauna, reset);
  const { dive } = state;
  let time = 0,
    diveTime = 0,
    last = performance.now();
  function tick(dt: number) {
    if (dive.dead) return;
    time += dt;
    const { playing, audio } = hud.mode;
    state.body.visible = playing;
    if (playing) {
      diveTime += dt;
      if (!dive.aboard) {
        hud.orbit(dt);
        update(dt, diveTime);
        fauna.update(dt, diveTime);
        poseArms(dt, diveTime, state.aim);
        dive.advance(-state.p.y, state.effort, dt);
        if (state.health <= 0) {
          hud.clearInput();
          fauna.disengage();
          reset();
        }
        if (dive.aboard) hud.board();
      }
      if (dive.aboard) onDeck(time);
      audio?.update(camera, state, fauna, diveTime);
      hud.update();
    } else {
      fauna.title(time);
      camera.position.set(
        0.37 * Math.sin(time * 0.15),
        -3 + 0.076 * Math.sin(time * 0.58),
        -19 + Math.max(0, 1.48 - camera.aspect) * 3
      );
      camera.lookAt(0, -2.83, -25);
    }
  }
  function render(dt: number) {
    light(camera, time);
    tiles(camera.position);
    coral(camera);
    boat(time);
    fish(camera.position, state.p, hud.mode.playing ? fauna.all : [], dt, time);
    renderer.render(scene, camera);
    resized = false;
  }
  // A deterministic clock and scene access for local browser regression tests.
  let manual = false;
  if (import.meta.env.DEV && location.search.includes("inspect")) {
    manual = true;
    Object.assign(window, {
      simulation: {
        floor,
        nearby,
        arches,
        state,
        fauna,
        camera,
        renderer,
        step(n = 1) {
          if (!hud.mode.paused) for (let i = 0; i < n; i++) tick(1 / 60);
          render(1 / 60);
        },
        draw() {
          render(0);
        },
      },
    });
  }
  tick(0);
  render(0);
  renderer.setAnimationLoop((now) => {
    const dt = clamp((now - last) / 1000, 0, 0.067);
    last = now;
    if (document.hidden || manual) return;
    if (!hud.mode.paused) tick(dt);
    if (!hud.mode.paused || resized) render(dt);
  });
}
start().catch((e) => {
  console.error(e);
  document.querySelector("#start span")!.textContent =
    "Ocean unavailable · Reload";
});
