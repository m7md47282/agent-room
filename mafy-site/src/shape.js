// The outline of the frame, shared by the offline sculptor (sculpt.mjs) and the page. Centimetres.
export const CX = 3.5, LEN = 14.2, BEND = 45;
export const bend = x => -x * x / BEND;
export const HINGE = [6.88, 1.28, bend(6.88) - .225];
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
export const smoothstep = (x, a, b) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const seg = (x, y, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
const box = (x, y, cx, cy, hx, hy, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r; };

// Lens opening: a soft square, fuller at the brow, drawn in towards the cheek.
export const eyeShape = n => Array.from({ length: n }, (_, i) => {
  const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / 2.55;
  const x = 2.5 * Math.sign(c) * Math.abs(c) ** e, y = 2.02 * Math.sign(s) * Math.abs(s) ** e;
  return [CX + x + (y < 0 ? y * .09 * Math.sign(c) * Math.abs(c) : 0), y + .06 * x];
});
export function field(EYE) { // (x, y) => [distance to lens opening, distance to outer silhouette]
  const eye = (x, y) => {
    let d = 1e9, inside = false;
    for (let i = 0, j = EYE.length - 1; i < EYE.length; j = i++) {
      const [ax, ay] = EYE[j], [bx, by] = EYE[i];
      d = Math.min(d, seg(x, y, ax, ay, bx, by));
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -d : d;
  };
  return (x, y) => {
    x = Math.abs(x);
    const e = eye(x, y), a = Math.atan2(y, x - CX);
    const rim = e - (.37 + .13 * smoothstep(Math.sin(a), -.2, 1) + .07 * Math.max(0, Math.cos(a)));
    let o = smin(rim, seg(x, y, 0, .66, 1, .56) - .31, .75);
    o = smin(o, box(x, y, 6.2, 1.25, .87, .43, .13), .6); // squared end piece, flush with the arm
    return [e, o];
  };
}
// Centre line of an arm, from its hinge
export const path = s => {
  const d = Math.max(0, s - 9.2);
  return [.1 * Math.sin(Math.min(1, s / 8) * Math.PI) - .75 * (s / LEN) ** 2, -d * d * .078, -s];
};
export const half = s => .43 - .15 * smoothstep(s, 0, 7.5) + .09 * smoothstep(s, 9, 13.5);
