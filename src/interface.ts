import { action, bindInput, keys, touch } from "./input";
import { prefs, type Swimmer } from "./swim";
import { clamp } from "./math";
import type { wildlife } from "./wildlife";
import { instruments, clock } from "./instruments";
import type { Gear } from "./dive";
import { sound } from "./audio";
const el = (id: string) => document.getElementById(id)!;

export function ui(
  canvas: HTMLCanvasElement,
  state: Swimmer,
  resize: () => void,
  fauna: Awaited<ReturnType<typeof wildlife>>,
  reset: () => void
) {
  const dialog = document.querySelector("dialog")!;
  const mode = {
    playing: false,
    paused: false,
    hud: true,
    audio: null as ReturnType<typeof sound> | null,
  };
  const { challenge } = fauna;
  const { dive } = state;
  document.documentElement.classList.toggle("touch", touch);
  el("touch").hidden = !touch;
  el("fullscreen").hidden = !document.fullscreenEnabled;
  if (touch) el("redirect").querySelector("kbd")!.textContent = "Tap";
  action("redirect", fauna.redirect);

  function select(gear: Gear) {
    dive.gear = gear;
    for (const id of ["free", "scuba"])
      el(id).setAttribute("aria-pressed", String(gear === id));
    el("gearInfo").textContent = dive.scuba
      ? "40 m depth limit. Reach 12 m to trigger a 15 s safety stop on ascent. Refill on deck."
      : `A light kit for quick dives. Power kicks spend breath faster. Hold ${
          touch ? "Rise" : "Space"
        } to surface and breathe.`;
  }
  function board() {
    if (!dive.aboard) {
      if (!dive.canBoard(state.p)) return;
      dive.board();
    }
    clearInput();
    fauna.disengage();
    el("hurt").style.opacity = "0";
    el("blackout").style.opacity = "0";
    el("deck").hidden = dive.dead;
    el("death").hidden = !dive.dead;
    if (dive.dead) mode.audio?.pause();
    el("trip").textContent =
      (dive.reason ? dive.reason + " · " : "") +
      "Last dive " +
      clock(dive.elapsed) +
      "  ·  Max " +
      dive.deepest.toFixed(1) +
      " m";
    select(dive.gear);
    showHUD();
  }
  function recover() {
    dive.dead = false;
    el("death").hidden = true;
    el("deck").hidden = false;
    mode.audio?.resume();
  }
  el("recover").onclick = recover;
  function launch() {
    clearInput();
    el("deck").hidden = true;
    reset();
    showHUD();
  }
  el("free").onclick = () => select("free");
  el("scuba").onclick = () => select("scuba");
  action("boatNav", board);
  el("launch").onclick = launch;

  let orbitX = 0,
    orbitY = 0;
  function showHUD() {
    el("hud").hidden = !mode.playing || !mode.hud || mode.paused || dive.aboard;
  }
  function pause() {
    clearInput();
    mode.paused = true;
    showHUD();
    mode.audio?.pause();
    dialog.querySelector("h2")!.textContent = mode.playing
      ? "Dive paused"
      : "Settings";
    el("resume").textContent = mode.playing ? "Resume" : "Done";
    dialog.showModal();
    el("columns").scrollTop = 0;
  }
  function resume() {
    dialog.close();
    mode.paused = false;
    mode.audio?.resume();
    showHUD();
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    resume();
  };
  el("close").onclick = el("resume").onclick = resume;
  el("settings").onclick = pause;
  action("pause", pause);
  el("fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      el("fullscreen").textContent = "Fullscreen unavailable";
    }
  };
  document.onfullscreenchange = () =>
    (el("fullscreen").textContent = document.fullscreenElement
      ? "Exit fullscreen"
      : "Fullscreen");
  const controls = touch
    ? [
        ["Swim · Brake", "Stick up · Down"],
        ["Steer", "Stick left / right"],
        ["Look around", "Drag the water"],
        ["Ascend · Descend", "Hold Rise · Dive"],
        ["Power kick", "Tap Power to toggle"],
        ["Redirect shark", "Tap the teal prompt"],
        ["Board at surface", "Tap Board boat"],
        ["Camera distance", "Pinch the water"],
        ["Free look", "Tap the eye"],
        ["Pause", "Tap Ⅱ"],
      ]
    : [
        ["Swim", "W"],
        ["Board at surface", "B near boat"],
        ["Steer", "A / D"],
        ["Brake", "S"],
        ["Look around", "Drag"],
        ["Ascend · Descend", "Space · Ctrl or Q"],
        ["Power kick", "Shift"],
        ["Redirect shark", "Tap E when prompted"],
        ["Camera distance", "Scroll"],
        ["Free look · HUD", "C · H"],
        ["Pause", "Esc"],
      ];
  el("controls").innerHTML = controls
    .map(([label, key]) => "<div>" + label + "<kbd>" + key + "</kbd></div>")
    .join("");
  function option(
    key: Exclude<keyof typeof prefs, "peaceful">,
    label: string,
    min: number,
    max: number,
    step: number,
    unit = "%",
    scale = 100
  ) {
    const row = document.createElement("label");
    const spec =
      key === "quality"
        ? '<select><option value="0">Low</option><option value="1">Balanced</option><option value="2">High</option></select>'
        : '<input type="range" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '"><output></output>';
    row.innerHTML = "<span>" + label + "</span>" + spec;
    const input = row.querySelector("input,select") as HTMLInputElement;
    const sync = () => {
      input.value = String(prefs[key]);
      const output = row.querySelector("output");
      if (output)
        output.value =
          String(Math.round(prefs[key] * scale * 100) / 100) + unit;
    };
    input.oninput = () => {
      prefs[key] = Number(input.value);
      sync();
      resize();
    };
    el("options").append(row);
    sync();
    return sync;
  }
  option("quality", "Graphics", 0, 2, 1);
  option("resolution", "Resolution", 0.5, 1.5, 0.1);
  option("sensitivity", "Sensitivity", 0.2, 2.5, 0.1);
  const syncCamera = option(
    "distance",
    "Camera distance",
    2.2,
    7,
    0.01,
    " m",
    1
  );
  option("fov", "Field of view", 45, 85, 1, "°", 1);
  option("volume", "Volume", 0, 1, 0.05);
  option("curiosity", "Shark curiosity", 0, 2, 0.1);
  option("clarity", "Visibility", 0.55, 1.55, 0.05);
  const peaceful = document.createElement("label");
  peaceful.innerHTML = '<span>Peaceful mode</span><input type="checkbox">';
  peaceful.onchange = () =>
    (prefs.peaceful = peaceful.querySelector("input")!.checked);
  el("options").append(peaceful);
  el("start").querySelector("span")!.textContent = "Start Diving";
  for (const id of ["start", "settings"]) el(id).removeAttribute("disabled");
  el("start").onclick = () => {
    mode.playing = true;
    el("intro").hidden = true;
    showHUD();
    if (window.AudioContext) {
      mode.audio = sound();
      mode.audio.resume();
    }
  };
  window.onkeydown = (e) => {
    if (!mode.playing || mode.paused || e.metaKey || e.altKey) return;
    if (dive.dead) {
      e.preventDefault();
      if (e.code === "Enter" && !e.repeat) recover();
      return;
    }
    if (e.code === "Escape") {
      pause();
      e.preventDefault();
      return;
    }
    if (dive.aboard) {
      if (e.repeat) return;
      if (e.code === "Digit1") select("free");
      if (e.code === "Digit2") select("scuba");
      if (e.code === "Enter") {
        e.preventDefault();
        launch();
      }
      return;
    }
    if (e.code === "KeyB" && !e.repeat) {
      board();
      return;
    }
    if (e.code === "Space" || e.ctrlKey) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === "KeyH") {
      mode.hud = !mode.hud;
      showHUD();
    }
    if (e.code === "KeyE") fauna.redirect();
    if (e.code === "KeyC") toggleLook();
  };
  function toggleLook() {
    state.free = !state.free;
    if (!state.free) {
      orbitX = Math.atan2(
        Math.sin(state.bearing - state.yaw),
        Math.cos(state.bearing - state.yaw)
      );
      orbitY = state.headingPitch - state.pitch;
    }
  }
  action("freeLook", toggleLook);
  window.onkeyup = (e) => {
    keys.delete(e.code);
  };
  document.onvisibilitychange = () => {
    if (document.hidden && mode.playing && !mode.paused && !dive.dead) pause();
  };
  const release = bindInput(
    canvas,
    () => mode.playing && !mode.paused && !dive.aboard,
    (dx, dy) => {
      orbitX += dx * prefs.sensitivity;
      orbitY += dy * prefs.sensitivity;
    },
    (delta) => {
      prefs.distance = clamp(prefs.distance + delta, 2.2, 7);
      syncCamera();
    }
  );
  function clearInput() {
    release();
    orbitX = orbitY = 0;
  }
  function orbit(dt: number) {
    const amount = 1 - Math.exp(-24 * dt);
    state.yaw += amount * orbitX;
    state.pitch = clamp(state.pitch + amount * orbitY, -1.46, 1.46);
    orbitX *= 1 - amount;
    orbitY *= 1 - amount;
  }
  function update() {
    if (dive.aboard) return;
    const t = dive.elapsed;
    instruments(state);
    const fade = dive.scuba ? 0 : Math.max(0, 1 - dive.air / 0.45);
    el("blackout").style.opacity = String(fade * fade);
    el("timer").hidden = el("depth").hidden = dive.scuba;
    el("readings").querySelector("small")!.hidden = dive.scuba;
    el("depth").textContent = Math.max(0, -state.p.y).toFixed(1);
    el("timer").textContent = clock(t);
    el("health").textContent =
      state.health < 100 ? "Health " + Math.ceil(state.health) + "%" : "";
    if (el("look").hidden === state.free) {
      el("look").hidden = !state.free;
      el("freeLook").setAttribute("aria-pressed", String(state.free));
    }
    el("hurt").style.opacity = String(state.hurt * 0.68);
    const hint = el("hint");
    const game = el("challenge");
    game.hidden = !challenge.active;
    if (challenge.active) {
      const { ready, remaining, duration } = challenge;
      game.classList.toggle("ready", ready);
      el("warning").hidden = ready;
      el("redirect").hidden = !ready;
      if (ready) {
        game.style.setProperty("--remaining", String(remaining / duration));
        el("deadline").textContent =
          (Math.ceil(remaining * 10) / 10).toFixed(1) + " s";
      }
    }
    hint.hidden = challenge.active || (t > 6 && !challenge.feedback);
    hint.textContent = challenge.feedback
      ? challenge.message
      : touch
      ? "Stick ↑ to swim   ·   Drag to look"
      : "W to swim   ·   Drag to look   ·   Esc for controls";
  }
  return { mode, update, orbit, board, clearInput };
}
