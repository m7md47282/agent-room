// Takes the tremble out of tracked values without making them lag: heavy smoothing when still, almost none when moving (1-euro filter).
const alpha = (hz, dt) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
export class Steady {
  constructor(still, follow, dead = 0) { this.still = still; this.follow = follow; this.dead = dead; // speed below `dead` counts as trembling
    this.x = null; }
  next(v, dt) { // v: array of numbers
    if (!this.x) { this.x = [...v]; this.raw = [...v]; this.d = v.map(() => 0); return this.x; }
    const a = alpha(1.5, dt); this.d = this.d.map((d, i) => d + a * ((v[i] - this.raw[i]) / dt - d)); this.raw = [...v];
    const k = alpha(this.still + this.follow * Math.max(0, Math.hypot(...this.d) - this.dead), dt); this.x = this.x.map((x, i) => x + k * (v[i] - x));
    return this.x;
  }
}
