// Simulation seconds, so pausing also freezes the warning and the input window.
export class RedirectChallenge {
  readonly duration = 2.5;
  readonly warning = 0.9;
  remaining = 0;
  message = "";
  feedback = 0;
  get active() {
    return this.remaining > 0;
  }
  get ready() {
    return this.active && this.remaining <= this.duration;
  }
  begin(secondsToContact: number) {
    this.remaining =
      this.duration +
      Math.min(this.warning, Math.max(0, secondsToContact - this.duration));
    this.feedback = 0;
  }
  open() {
    this.remaining = Math.min(this.remaining, this.duration);
  }
  end(message = "") {
    this.remaining = 0;
    this.message = message;
    this.feedback = message ? 1.5 : 0;
  }
  advance(dt: number) {
    this.feedback = Math.max(0, this.feedback - dt);
    if (!this.active) return false;
    this.remaining = Math.max(0, this.remaining - dt);
    return !this.active;
  }
}
