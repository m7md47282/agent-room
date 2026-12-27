// The outline of the frame, shared by the offline sculptor (sculpt.mjs) and the page. Centimetres.
export const CX = 3.5, LEN = 14.2, BEND = 45;
export const bend = x => -x * x / BEND;
export const HINGE = [6.92, 1.74, bend(6.92) - .2];
export const smoothstep = (x, a, b) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const seg = (x, y, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};

// Traced from photos of the real frame, right half, in centimetres from the middle of the bridge line.
const LENS = [[2.48,1.55],[2.52,1.05],[2.43,.38],[2.31,-.4],[2.04,-1.3],[1.42,-1.86],[.1,-2.08],[-.9,-2],[-1.65,-1.5],[-2.23,-.64],[-2.52,.38],[-2.48,1.05],[-2.15,1.57],[-1.4,1.9],[-.4,2.03],[1.1,2.04],[1.93,1.96],[2.35,1.8]].map(([x, y]) => [CX + x, y]);
const RIM = [[0,1.44],[.48,1.48],[.9,1.72],[1.4,2.02],[2.15,2.24],[3.15,2.34],[4.65,2.36],[5.8,2.29],[6.6,2.2],[7.05,2.14],[7.19,2.02],[7.17,1.7],[7.06,1.52],[6.76,1.37],[6.58,1.05],[6.45,.38],[6.31,-.46],[5.98,-1.4],[5.42,-2.02],[4.45,-2.32],[3.48,-2.4],[2.48,-2.32],[1.73,-1.95],[1.07,-1.07],[.65,-.05],[.44,.6],[.28,.84],[0,.9]];
// smooth closed curve through the points: n even steps, corners eased by about `soft` centimetres
function curve(pts, n, soft) {
  const D = [], m = pts.length;
  for (let i = 0; i < m; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map(q => pts[(i + q + m) % m]); for (let k = 0; k < 40; k++) { const t = k / 40; D.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } }
  const L = [0]; for (let i = 1; i <= D.length; i++) { const a = D[i - 1], b = D[i % D.length]; L.push(L[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  const N = n * Math.ceil(1200 / n), len = L.at(-1), E = []; for (let i = 0, k = 0; i < N; i++) { const s = i / N * len; while (L[k + 1] < s) k++; const t = (s - L[k]) / (L[k + 1] - L[k] || 1), a = D[k], b = D[(k + 1) % D.length]; E.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  const r = Math.ceil(soft * 2.5 / len * N), W = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-(((i - r) * len / N / soft) ** 2) / 2)), sum = W.reduce((a, b) => a + b);
  return Array.from({ length: n }, (_, i) => { const c = Math.round(i / n * N), o = [0, 0]; W.forEach((w, q) => { const p = E[(c + q - r + N) % N]; o[0] += p[0] * w / sum; o[1] += p[1] * w / sum; }); return o; });
}
export const eyeShape = n => curve(LENS, n, .16);
export const rimShape = n => curve([...RIM, ...RIM.slice(1, -1).reverse().map(([x, y]) => [-x, y])], n, .075);
const signed = P => (x, y) => {
  let d = 1e9, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j], [bx, by] = P[i];
    d = Math.min(d, seg(x, y, ax, ay, bx, by));
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
};
// (x, y) => [distance to lens opening, distance to outer silhouette]
export function field(EYE, n = 360) { const eye = signed(EYE), rim = signed(rimShape(n)); return (x, y) => { x = Math.abs(x); return [eye(x, y), rim(x, y)]; }; }
// Centre line of an arm, from its hinge
export const path = s => {
  const d = Math.max(0, s - 9.2);
  return [.1 * Math.sin(Math.min(1, s / 8) * Math.PI) - .75 * (s / LEN) ** 2, -d * d * .078, -s];
};
export const half = s => .335 - .085 * smoothstep(s, 0, 6) + .1 * smoothstep(s, 9, 13.5);
