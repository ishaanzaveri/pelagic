// The timing window uses simulation seconds. Pausing also stops the deadline.
export class RedirectChallenge {
  readonly duration = 3.6;
  remaining = 0;
  charge = 0;
  holding = false;
  target = 0.46;
  readonly width = 0.26;
  message = "";
  feedback = 0;
  get active() {
    return this.remaining > 0;
  }
  get aligned() {
    return (
      this.charge >= this.target && this.charge <= this.target + this.width
    );
  }
  begin(target: number) {
    this.target = target;
    this.remaining = this.duration;
    this.feedback = 0;
    this.cancelHold();
  }
  press() {
    if (this.active) this.holding = true;
  }
  cancelHold() {
    this.holding = false;
    this.charge = 0;
  }
  end(message = "") {
    this.remaining = 0;
    this.cancelHold();
    this.message = message;
    this.feedback = message ? 2 : 0;
  }
  advance(dt: number) {
    this.feedback = Math.max(0, this.feedback - dt);
    if (!this.active) return false;
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.holding) this.charge += dt / 1.55;
    return !this.active || this.charge >= 1;
  }
}
