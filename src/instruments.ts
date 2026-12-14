import { touch } from "./input";
import { mooringPoint, rules } from "./dive";
import type { Swimmer } from "./swim";
export function clock(seconds: number) {
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
  return two(seconds / 60) + ":" + two(seconds % 60);
}
const el = (id: string) => document.getElementById(id)!;
export function instruments(state: Swimmer) {
  const { dive, p } = state;
  const depth = Math.max(0, -p.y);
  const surface = depth <= rules.surface;
  const distance = dive.distance(p);
  const ready = dive.canBoard(p);
  el("boatArrow").style.transform =
    "rotate(" +
    (Math.atan2(mooringPoint.x - p.x, p.z - mooringPoint.z) - state.yaw) +
    "rad)";
  el("boatLabel").textContent = ready
    ? touch
      ? "Board boat"
      : "B · Board boat"
    : distance < 8
    ? touch
      ? "Rise to board"
      : "Space · Surface to board"
    : "Boat · " + Math.round(distance) + " m";
  el("boatNav").classList.toggle("ready", ready);
  el("boatNav").toggleAttribute("disabled", !ready);
  el("breath").hidden = dive.scuba;
  el("computer").hidden = !dive.scuba;
  const instrument = el(dive.scuba ? "computer" : "breath");
  instrument.style.setProperty("--air", dive.air * 100 + "%");
  const low = dive.air < 0.23 || dive.reserve < depth * 0.7 + dive.stop + 8;
  instrument.classList.toggle("low", low);
  const seconds = clock(Math.ceil(dive.reserve));
  if (!dive.scuba) {
    el("breathLabel").textContent = surface
      ? dive.air < 1
        ? "Recovering"
        : "Full breath"
      : low
      ? "Low breath · Ascend"
      : "Breath";
    el("breathTime").textContent = seconds;
    return;
  }
  const limit = el("limit");
  limit.hidden = depth < rules.maxScubaDepth - 3;
  limit.textContent =
    depth >= rules.maxScubaDepth - 0.01
      ? "Depth limit reached"
      : "Limit · 40 m";
  el("gas").textContent = Math.ceil(dive.air * 200) + " bar";
  el("scubaDepth").textContent = depth.toFixed(1);
  el("deepest").textContent = dive.deepest.toFixed(1) + " m";
  el("elapsed").textContent = clock(dive.elapsed);
  el("rate").textContent =
    (state.velocity.y > 0.08 ? "↑ " : state.velocity.y < -0.08 ? "↓ " : "") +
    Math.abs(state.velocity.y).toFixed(1) +
    " m/s";
  const inBand = Math.abs(depth - rules.stopDepth) <= 1;
  el("stop").classList.toggle("due", dive.stop > 0);
  el("stop").classList.toggle("counting", !!dive.stop && inBand);
  el("stopStatus").textContent = dive.stop
    ? inBand
      ? "Hold · 4–6 m"
      : depth < 4
      ? "Go deeper · 4–6 m"
      : "Stop at 4–6 m"
    : dive.completed
    ? "Stop complete"
    : "No stop due";
  el("stopTime").textContent = dive.stop
    ? clock(Math.ceil(dive.stop))
    : dive.completed
    ? "✓"
    : "—";
  el("gasLabel").textContent = low
    ? surface
      ? "Refill on boat"
      : "Low air · Ascend"
    : "Tank pressure";
}
