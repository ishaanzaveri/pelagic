import { shoals } from "./shoals";
import { reef, mooring } from "./reef";
import { wildlife } from "./wildlife";
import * as T from "three";
import { ocean } from "./ocean";
import { terrain } from "./terrain";
import { prefs, keys, swim } from "./swim";
import { clamp } from "./math";
async function start() {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  const canvas = renderer.domElement;
  document.body.prepend(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.045, 450);
  const light = ocean(scene),
    tiles = terrain(scene),
    player = swim(scene, camera);
  const { state } = player;
  const [fauna, coral] = await Promise.all([
    wildlife(scene, state),
    reef(scene),
  ]);
  const boat = mooring(scene);
  const fish = shoals(scene);
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = prefs.fov;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(prefs.resolution);
    renderer.setSize(innerWidth, innerHeight);
  }
  resize();
  window.addEventListener("resize", resize);
  window.onkeydown = (e) => {
    keys.add(e.code);
    if (e.code === "KeyE") fauna.redirect();
    if (e.code === "KeyC" && !e.repeat) state.free = !state.free;
  };
  window.onkeyup = (e) => keys.delete(e.code);
  window.onblur = () => keys.clear();
  canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (e) => {
    if (!e.buttons) return;
    state.yaw += e.movementX * 0.004 * prefs.sensitivity;
    state.pitch = clamp(
      state.pitch - e.movementY * 0.004 * prefs.sensitivity,
      -1.46,
      1.46
    );
  };
  canvas.onwheel = (e) =>
    (prefs.distance = clamp(prefs.distance + e.deltaY * 0.004, 2.2, 7));
  let last = performance.now(),
    time = 0;
  renderer.setAnimationLoop((now) => {
    const dt = clamp((now - last) / 1000, 0, 0.06);
    last = now;
    time += dt;
    player.update(dt, time);
    fauna.update(dt, time);
    if (state.health <= 0) player.reset();
    if (location.hash === "#title") {
      state.body.visible = false;
      fauna.title(time);
      camera.position.set(0, -3, -19);
      camera.lookAt(0, -2.83, -25);
    }
    light(camera, time);
    tiles(camera.position);
    coral(camera);
    boat(time);
    fish(
      camera.position,
      state.p,
      location.hash === "#title" ? [] : fauna.all,
      dt,
      time
    );
    renderer.render(scene, camera);
  });
}
start().catch(console.error);
