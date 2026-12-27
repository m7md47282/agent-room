// Takes the tremble out of tracked values without lag. `grip` is the size of the trembling: changes smaller than it are smoothed,
// larger ones pass almost untouched, so however fast the head moves the result is never more than half a grip behind.
export class Steady {
  constructor(grip, calm = .06) { this.g2 = grip * grip; this.calm = calm; this.x = null; }
  next(v) { // v: array of numbers
    if (!this.x) return this.x = [...v];
    let r2 = 0; v.forEach((a, i) => r2 += (a - this.x[i]) ** 2);
    const k = this.calm + (1 - this.calm) * r2 / (r2 + this.g2);
    return this.x = this.x.map((x, i) => x + k * (v[i] - x));
  }
}
