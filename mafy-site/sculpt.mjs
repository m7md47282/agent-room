// Offline sculptor: `npm run sculpt` writes src/model.bin.js. Run it after changing src/shape.js.
// Exact surface normals, corner shading (AO) and material thickness are baked per vertex here, so the page only has to draw.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptSimplifier as Simp, MeshoptEncoder as Enc } from 'meshoptimizer';
import { eyeShape, field, bend, path, half, HINGE, LEN, smoothstep } from './src/shape.js';
await Simp.ready; await Enc.ready;

// 2D fields on a fine grid, read back with a smooth (Catmull-Rom) filter
const G = .02, X0 = -.12, Y0 = -3.3, NX = 400, NY = 330, FE = new Float64Array(NX * NY), FO = new Float64Array(NX * NY), f2 = field(eyeShape(720), 1400);
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const [e, o] = f2(X0 + i * G, Y0 + j * G); FE[j * NX + i] = e; FO[j * NX + i] = o; }
const w = t => [(-t + 2 * t * t - t ** 3) / 2, (2 - 5 * t * t + 3 * t ** 3) / 2, (t + 4 * t * t - 3 * t ** 3) / 2, (-t * t + t ** 3) / 2];
function read(F, x, y) {
  const u = Math.min(NX - 3, Math.max(1, (x - X0) / G)), v = Math.min(NY - 3, Math.max(1, (y - Y0) / G)), i = Math.floor(u), j = Math.floor(v), a = w(u - i), b = w(v - j);
  let s = 0; for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) s += a[n] * b[m] * F[(j + m - 1) * NX + i + n - 1]; return s;
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const smax = (a, b, k) => -smin(-a, -b, k);
function solid(x, y, z) { // the front, before it is bent round the face
  const ax = Math.abs(x), e = read(FE, ax, y), o = read(FO, ax, y), d2 = smax(o, -e, .03), r = .085;
  const h = .19 - .035 * Math.exp(Math.min(0, d2) / .1); // milled flat, eased towards the edges
  const qx = d2 + r, qz = Math.abs(z) - h + r;
  let d = Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - r;
  const px = (ax - 1.0 + (y + .45) * .4 + (z + .3) * .35) / .13, py = (y + .45) / .62, pz = (z + .36) / .4; // nose pads
  const k = Math.hypot(px, py, pz); d = smin(d, (k - 1) * .17, .16);
  return d;
}
function nets(h) {
  const x0 = -7.6, y0 = -3, z0 = -.95, nx = 2 * Math.round(7.6 / h) + 1, ny = Math.ceil(5.9 / h), nz = Math.ceil(1.3 / h), id = (i, j, k) => i + nx * (j + ny * k);
  const F = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i <= nx >> 1; i++) F[id(i, j, k)] = F[id(nx - 1 - i, j, k)] = solid(x0 + i * h, y0 + j * h, z0 + k * h);
  const vert = new Int32Array(F.length).fill(-1), P = [], I = [];
  const C = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]], E = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = C.map(c => F[id(i + c[0], j + c[1], k + c[2])]); let neg = 0; for (const q of v) if (q < 0) neg++;
    if (!neg || neg === 8) continue;
    const s = [0, 0, 0]; let n = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); n++; for (let m = 0; m < 3; m++) s[m] += C[a][m] + t * (C[b][m] - C[a][m]); }
    vert[id(i, j, k)] = P.length / 3; P.push(x0 + (i + s[0] / n) * h, y0 + (j + s[1] / n) * h, z0 + (k + s[2] / n) * h);
  }
  const quad = (a, b, c, d, f) => f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, k)] < 0, V = (a, b, c) => vert[id(i - a, j - b, k - c)];
    if (s !== F[id(i + 1, j, k)] < 0) quad(V(0,1,1), V(0,0,1), V(0,0,0), V(0,1,0), s);
    if (s !== F[id(i, j + 1, k)] < 0) quad(V(1,0,1), V(1,0,0), V(0,0,0), V(0,0,1), s);
    if (s !== F[id(i, j, k + 1)] < 0) quad(V(1,1,0), V(0,1,0), V(0,0,0), V(1,0,0), s);
  }
  // pull every vertex onto the exact surface and take the exact normal, then bend both
  const N = [], grad = (x, y, z, e = .012) => [solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e)].map(v => v / (2 * e));
  for (let a = 0; a < P.length; a += 3) {
    let p = [P[a], P[a + 1], P[a + 2]], g;
    for (let q = 0; q < 4; q++) { g = grad(...p); const d = solid(...p), l = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1; p = p.map((v, m) => v - .9 * d * g[m] / l); }
    g = grad(...p, .04); const sl = 2 * p[0] / 45, n = [g[0] + g[2] * sl, g[1], g[2]], l = Math.hypot(...n) || 1; // normal of z' = z - x²/45
    P[a] = p[0]; P[a + 1] = p[1]; P[a + 2] = p[2] + bend(p[0]); N.push(n[0] / l, n[1] / l, n[2] / l);
  }
  return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint32Array(I) };
}
function arm(rows, corner) { // right arm, a polished bar with small radius edges
  const ring = []; const r = .085;
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= corner; i++) { const a = (a0 + i / corner) * Math.PI / 2; ring.push([sx, sy, Math.cos(a), Math.sin(a)]); }
  const P = [], N = [], I = [], n = ring.length;
  const at = (s, q) => {
    const left = LEN - s, end = left < .55 ? Math.sqrt(Math.max(0, 1 - (1 - left / .55) ** 2)) : 1, tk = left < .2 ? Math.sqrt(Math.max(0, 1 - (1 - left / .2) ** 2)) : 1, start = Math.min(1, .86 + 3.5 * s);
    const hx = (.165 - .03 * smoothstep(s, 0, 5)) * tk * start, hy = half(s) * end * (.9 + .1 * start), rr = Math.min(r, hx * .95, hy * .95);
    const p = path(s), p2 = path(s + .01), a = Math.atan2(p2[1] - p[1], .01), u = q[0] * (hx - rr) + q[2] * rr, v = q[1] * (hy - rr) + q[3] * rr;
    return [p[0] + u, p[1] + v * Math.cos(a), p[2] + v * Math.sin(a)];
  };
  const S = Array.from({ length: rows + 1 }, (_, i) => { const t = i / rows; return LEN * (t < .08 ? t / .08 * .012 : t > .75 ? 1 - .06 * Math.cos(0) * (1 - Math.sin((t - .75) / .25 * Math.PI / 2)) : .012 + (t - .08) / .67 * .928); });
  for (const s of S) for (const q of ring) P.push(...at(Math.min(s, LEN - 1e-4), q));
  for (let i = 0; i < rows; i++) for (let c = 0; c < n; c++) { const a = i * n + c, b = i * n + (c + 1) % n; I.push(a, b, a + n, b, b + n, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); N.push(...g.attributes.normal.array);
  const c0 = P.length / 3; P.push(0, 0, 0); N.push(0, 0, 1); // cut face at the hinge
  for (let c = 0; c < n; c++) { P.push(...P.slice(c * 3, c * 3 + 3)); N.push(0, 0, 1); }
  for (let c = 0; c < n; c++) I.push(c0, c0 + 1 + (c + 1) % n, c0 + 1 + c);
  // make sure faces look outwards
  const o = new THREE.Vector3().fromArray(N, 60 * n * 3), q = new THREE.Vector3().fromArray(P, 60 * n * 3), m = new THREE.Vector3(...path(S[60])); if (o.dot(q.sub(m)) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; for (let i = 0; i < c0 * 3; i++) N[i] = -N[i]; }
  return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint32Array(I) };
}
function simplify(m, target, err) {
  const [I, e] = Simp.simplifyWithAttributes(m.I, m.P, 3, m.N, 3, [1.6, 1.6, 1.6], null, Math.min(target * 3, m.I.length), err);
  const map = new Map(), P = [], N = [], J = I.map(i => { let k = map.get(i); if (k === undefined) { map.set(i, k = map.size); P.push(...m.P.subarray(i * 3, i * 3 + 3)); N.push(...m.N.subarray(i * 3, i * 3 + 3)); } return k; });
  console.log(`  ${m.I.length / 3} -> ${I.length / 3} triangles, ${map.size} points, error ${e.toFixed(5)}`);
  return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint32Array(J) };
}
console.time('sculpt');
const front = nets(.02), right = arm(260, 9);
const parts = { front: simplify(front, 120000, .00025), arm: simplify(right, 9000, .0005), frontLow: simplify(front, 5200, .01), armLow: simplify(right, 900, .01) };
console.timeEnd('sculpt');

// bake: how much sky each point sees (AO), and how thick the acetate is under it
const world = [];
const add = (m, sx, o) => { for (const i of m.I) world.push(m.P[i * 3] * sx + o[0] * sx, m.P[i * 3 + 1] + o[1], m.P[i * 3 + 2] + o[2]); };
add(parts.front, 1, [0, 0, 0]); add(parts.arm, 1, HINGE); add(parts.arm, -1, HINGE);
const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(world, 3));
const bvh = new MeshBVH(wg), ray = new THREE.Ray(), dir = new THREE.Vector3(), n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), RAYS = 128;
function bake(m, off) {
  const B = new Uint8Array(m.P.length / 3 * 2);
  for (let v = 0; v < m.P.length / 3; v++) {
    n.fromArray(m.N, v * 3).normalize(); t1.set(Math.abs(n.x) < .7 ? 1 : 0, Math.abs(n.x) < .7 ? 0 : 1, 0).cross(n).normalize(); t2.crossVectors(n, t1);
    let open = 0;
    for (let k = 0; k < RAYS; k++) {
      const u = (k + .5) / RAYS, a = k * 2.399963, r = Math.sqrt(u);
      dir.copy(n).multiplyScalar(Math.sqrt(1 - u)).addScaledVector(t1, r * Math.cos(a)).addScaledVector(t2, r * Math.sin(a));
      ray.origin.set(m.P[v * 3] + off[0], m.P[v * 3 + 1] + off[1], m.P[v * 3 + 2] + off[2]).addScaledVector(n, .02); ray.direction.copy(dir);
      const h = bvh.raycastFirst(ray, THREE.DoubleSide); open += h && h.distance < 4 ? (h.distance / 4) ** 1.3 : 1;
    }
    ray.origin.addScaledVector(n, -.04); ray.direction.copy(n).negate();
    const h = bvh.raycastFirst(ray, THREE.DoubleSide);
    B[v * 2] = Math.round(open / RAYS * 255); B[v * 2 + 1] = Math.round(Math.min(1, h ? h.distance : 1) * 255);
  }
  return B;
}
console.time('bake'); const out = {};
for (const k in parts) {
  const m = parts[k], B = bake(m, k.startsWith('arm') ? HINGE : [0, 0, 0]), nv = m.P.length / 3, [remap, count] = Enc.reorderMesh(m.I, true, true); // reorders the index in place
  const buf = new ArrayBuffer(count * 16), i16 = new Int16Array(buf), u8 = new Uint8Array(buf);
  for (let v = 0; v < nv; v++) { const q = remap[v]; if (q === 0xffffffff) continue; // position /8, octahedral-free normal in bytes, bake
    for (let c = 0; c < 3; c++) i16[q * 8 + c] = Math.round(m.P[v * 3 + c] / 16 * 32767), i16[q * 8 + 3 + c] = Math.round(Math.max(-1, Math.min(1, m.N[v * 3 + c])) * 32767);
    u8[q * 16 + 12] = B[v * 2]; u8[q * 16 + 13] = B[v * 2 + 1]; }
  out[k] = { n: count, i: m.I.length, v: Buffer.from(Enc.encodeVertexBuffer(u8, count, 16)).toString('base64'), t: Buffer.from(Enc.encodeIndexBuffer(new Uint8Array(m.I.buffer, m.I.byteOffset, m.I.byteLength), m.I.length, 4)).toString('base64') };
}
console.timeEnd('bake');
writeFileSync('src/model.bin.js', '// Written by sculpt.mjs, do not edit\nexport default ' + JSON.stringify(out) + ';\n');
