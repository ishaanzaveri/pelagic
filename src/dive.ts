import { V, type Vec } from "./math";

export const mooringPoint = new V(-5.7, 0, 4);
export type Gear = "free" | "scuba";

// Compressed game mechanics, intentionally independent of dive tables.
export const rules = {
  free: 90,
  scuba: 720,
  maxScubaDepth: 40,
  trigger: 12,
  stopDepth: 5,
  stopSeconds: 15,
  surface: 0.45,
};
export class Dive {
  gear: Gear = "free";
  aboard = false;
  dead = false;
  reason = "";
  air = 1;
  elapsed = 0;
  deepest = 0;
  stop = 0;
  completed = false;
  get scuba() {
    return this.gear === "scuba";
  }
  get reserve() {
    return rules[this.gear] * this.air;
  }
  distance(p: Vec) {
    return Math.hypot(p.x - mooringPoint.x, p.z - mooringPoint.z);
  }
  canBoard(p: Vec) {
    return this.distance(p) < 8 && p.y >= -rules.surface && !this.stop;
  }
  launch() {
    this.aboard = false;
    this.dead = false;
    this.reason = "";
    this.air = 1;
    this.elapsed = this.deepest = this.stop = 0;
    this.completed = false;
  }
  limitDepth(p: Vec, velocity: Vec) {
    if (this.scuba && p.y <= -rules.maxScubaDepth) {
      p.y = -rules.maxScubaDepth;
      velocity.y = Math.max(0, velocity.y);
    }
  }
  // Level automatically on ascent. Descending again pauses the countdown.
  limitAscent(p: Vec, velocity: Vec) {
    if (this.stop > 0 && p.y >= -rules.stopDepth) {
      p.y = -rules.stopDepth;
      velocity.y = Math.min(velocity.y, 0);
    }
  }
  advance(depth: number, effort: number, dt: number) {
    if (this.aboard) return;
    this.elapsed += dt;
    this.deepest = Math.max(this.deepest, depth);
    if (this.scuba && depth >= rules.trigger) {
      this.completed = false;
      this.stop = rules.stopSeconds;
    }
    if (this.stop && Math.abs(depth - rules.stopDepth) <= 1) {
      this.stop = Math.max(0, this.stop - dt);
      if (!this.stop) this.completed = true;
    }
    if (depth <= rules.surface) {
      if (this.stop) this.board("Safety stop missed");
      else if (!this.scuba) this.air = Math.min(1, this.air + dt / 6);
      return;
    }
    const cost =
      1 + Math.max(0, effort - 0.13) * 0.45 + (this.scuba ? depth / 24 : 0);
    this.air = Math.max(0, this.air - (dt * cost) / rules[this.gear]);
    if (!this.air) {
      this.dead = !this.scuba;
      this.board(this.scuba ? "Tank empty · Rescued" : "Out of breath");
    }
  }
  board(reason = "") {
    this.aboard = true;
    this.reason = reason;
  }
}
