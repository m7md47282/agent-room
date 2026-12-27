// The glasses, sculpted in code (units are centimetres). The front is a signed-distance
// solid meshed with surface nets, so the bridge and nose pads melt into the rims.
import * as THREE from 'three';

const CX = 3.5, bend = x => -x * x / 45;
const HINGE = new THREE.Vector3(6.88, 1.28, bend(6.88) - .24);
const LEN = 14.2;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const seg = (x, y, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};

// Lens opening: a soft squircle, lifted slightly at the temples.
const EYE = Array.from({ length: 160 }, (_, i) => {
  const t = i / 160 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / 2.7;
  const x = 2.5 * Math.sign(c) * Math.abs(c) ** e, y = 2.02 * Math.sign(s) * Math.abs(s) ** e;
  return [CX + x + (y < 0 ? y * .07 * Math.sign(c) * Math.abs(c) : 0), y + .075 * x];
});
function eyeDist(x, y) {
  let d = 1e9, inside = false;
  for (let i = 0, j = EYE.length - 1; i < EYE.length; j = i++) {
    const [ax, ay] = EYE[j], [bx, by] = EYE[i];
    d = Math.min(d, seg(x, y, ax, ay, bx, by));
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
// Returns [distance to lens opening, distance to outer silhouette]
function flat(x, y) {
  x = Math.abs(x);
  const e = eyeDist(x, y), a = Math.atan2(y, x - CX);
  const rim = e - (.43 + .15 * Math.max(0, Math.sin(a)) + .1 * Math.max(0, Math.cos(a)));
  let o = smin(rim, seg(x, y, 0, .62, 1, .5) - .33, .9);
  o = smin(o, seg(x, y, 5.6, 1.2, 6.78, 1.28) - .4, 1.5);
  return [e, o];
}

// Long work is cut into short slices so the intro keeps moving while the model is built.
let since = 0;
const breathe = async () => { if (performance.now() - since > 9) { await new Promise(r => setTimeout(r)); since = performance.now(); } };

async function frontGeometry(h, step) {
  const x0 = -7.5, y0 = -2.95, z0 = -.95;
  const nx = Math.ceil(15 / h) + 1, ny = Math.ceil(5.9 / h) + 1, nz = Math.ceil(1.4 / h) + 1;
  const F = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let j = 0; j < ny; j++) { await breathe(); step(.6 * j / ny); for (let i = 0; i <= nx >> 1; i++) {
    const x = x0 + i * h, y = y0 + j * h, [e, o] = flat(x, y), d2 = Math.max(o, -e), ax = Math.abs(x);
    for (let k = 0; k < nz; k++) {
      const z = z0 + k * h, r = .15, qx = d2 + r, qz = Math.abs(z) - .25 + r;
      let d = Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - r;
      const px = (ax - .83 - (y + .8) * -.16) / .2, py = (y + .75) / .62, pz = (z + .3) / .42; // nose pad
      d = smin(d, (Math.hypot(px, py, pz) - 1) * .22, .22);
      F[id(i, j, k)] = d;
    }
  } }
  // exact mirror; the grid is centred so i <-> nx-1-i (15/h is kept even below)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = (nx >> 1) + 1; i < nx; i++) F[id(i, j, k)] = F[id(nx - 1 - i, j, k)];

  const vert = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  const C = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const E = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) { await breathe(); for (let i = 0; i < nx - 1; i++) {
    const v = C.map(c => F[id(i + c[0], j + c[1], k + c[2])]);
    let neg = 0; for (const q of v) if (q < 0) neg++;
    if (!neg || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]), A = C[a], B = C[b]; n++;
      sx += A[0] + t * (B[0] - A[0]); sy += A[1] + t * (B[1] - A[1]); sz += A[2] + t * (B[2] - A[2]);
    }
    vert[id(i, j, k)] = P.length / 3;
    P.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
  } }
  step(.8);
  const quad = (a, b, c, d, f) => f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c);
  for (let k = 1; k < nz - 1; k++, await breathe()) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, k)] < 0, V = (a, b, c) => vert[id(i - a, j - b, k - c)];
    if (s !== F[id(i + 1, j, k)] < 0) quad(V(0,1,1), V(0,0,1), V(0,0,0), V(0,1,0), s);
    if (s !== F[id(i, j + 1, k)] < 0) quad(V(1,0,1), V(1,0,0), V(0,0,0), V(0,0,1), s);
    if (s !== F[id(i, j, k + 1)] < 0) quad(V(1,1,0), V(0,1,0), V(0,0,0), V(1,0,0), s);
  }
  // Taubin smoothing removes the grid without shrinking the shape
  const n = P.length / 3, sum = new Float32Array(n * 3), cnt = new Float32Array(n);
  for (const f of [.5, -.53, .5, -.53, .5, -.53]) {
    await breathe();
    sum.fill(0); cnt.fill(0);
    for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) {
      const a = I[t + q], b = I[t + (q + 1) % 3]; cnt[a]++;
      for (let m = 0; m < 3; m++) sum[a * 3 + m] += P[b * 3 + m];
    }
    for (let a = 0; a < n; a++) for (let m = 0; m < 3; m++) P[a * 3 + m] += f * (sum[a * 3 + m] / cnt[a] - P[a * 3 + m]);
  }
  const D = new Float32Array(n);
  for (let a = 0; a < n; a++) { D[a] = Math.abs(P[a * 3]); P[a * 3 + 2] += bend(P[a * 3]); }
  return geo(P, I, D);
}
function geo(P, I, D, U) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1));
  if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

// Temple centre line, relative to its hinge
const path = s => {
  const d = Math.max(0, s - 9.2);
  return [.12 * Math.sin(Math.min(1, s / 8) * Math.PI) - .75 * (s / LEN) ** 2, -d * d * .078, -s];
};
const half = s => .47 - .17 * THREE.MathUtils.smoothstep(s, 0, 7.5) + .1 * THREE.MathUtils.smoothstep(s, 9, 13.5);
function templeGeometry(side, rows, cols) {
  const P = [], I = [], D = [];
  for (let r = 0; r <= rows; r++) {
    // crowd the rows at both ends so the tips are round
    const s = LEN * (.5 - .5 * Math.cos(r / rows * Math.PI)), p = path(s), q = path(s + .01);
    const a = Math.atan2(q[1] - p[1], .01), tip = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - (LEN - s) / .42) ** 2));
    const root = Math.min(1, .72 + Math.sqrt(Math.min(1, s / .1)) * .28) * (r ? 1 : 0), k = Math.min(tip, root);
    for (let c = 0; c < cols; c++) {
      const t = c / cols * Math.PI * 2, C = Math.cos(t), S = Math.sin(t), e = 2 / 3.2;
      const u = .185 * k * Math.sign(C) * Math.abs(C) ** e, v = half(s) * k * Math.sign(S) * Math.abs(S) ** e;
      P.push(side * (p[0] + u), p[1] + v * Math.cos(a), p[2] + v * Math.sin(a)); D.push(7 + s);
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * cols + c, b = r * cols + (c + 1) % cols, d = a + cols, e = b + cols;
    side > 0 ? I.push(a, b, d, b, e, d) : I.push(a, d, b, b, d, e);
  }
  return geo(P, I, D);
}
function lensGeometry(side) {
  const R = 18, n = EYE.length, P = [], U = [], I = [], D = [];
  for (let r = 0; r <= R; r++) for (let i = 0; i < n; i++) {
    const k = r / R * 1.035, x = CX + (EYE[i][0] - CX) * k, y = EYE[i][1] * k;
    P.push(side * x, y, bend(x) + .1 * (1 - k * k)); U.push(x / 7, y / 4.4 + .5); D.push(x);
  }
  for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) {
    const a = r * n + i, b = r * n + (i + 1) % n, c = a + n, d = b + n;
    side > 0 ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c);
  }
  return geo(P, I, D, U);
}
// Outline of the right half, drawn by the intro: [silhouette from bridge top round to bridge bottom, lens edge]
export function outline() {
  const cx = 3.4, cy = .6, out = [];
  for (let i = 0; i <= 200; i++) {
    const t = Math.PI * (.999 - i / 200 * 1.998), dx = Math.cos(t), dy = Math.sin(t);
    let r = 1; while (r < 6 && flat(cx + dx * r, cy + dy * r)[1] < 0 && cx + dx * r > 0) r += .04;
    for (let lo = r - .04, k = 0; k < 8; k++) { const m = (lo + r) / 2; if (flat(cx + dx * m, cy + dy * m)[1] < 0) lo = m; else r = m; }
    const x = cx + dx * r; if (x > .04) out.push([x, cy + dy * r, bend(x) + .2]);
  }
  out.unshift([0, out[0][1], .2]); out.push([0, out.at(-1)[1], .2]);
  return [out, EYE.map(([x, y]) => [x, y, bend(x) + .2])];
}

// While `on` is 1 the colour change follows a vertical edge crossing the screen (in pixels) instead.
export const sweep = { on: { value: 0 }, x: { value: 0 } };

// Acetate / lens material whose colour floods outward from the bridge.
function dyed(opts, lens) {
  const u = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, a2: { value: new THREE.Color() }, b2: { value: new THREE.Color() },
    oa: { value: 1 }, ob: { value: 1 }, p: { value: 1 } };
  const m = new THREE.MeshPhysicalMaterial({ transparent: true, side: THREE.DoubleSide, ...opts });
  m.onBeforeCompile = s => {
    for (const k in u) s.uniforms['u_' + k] = u[k]; s.uniforms.u_on = sweep.on; s.uniforms.u_x = sweep.x;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aD; varying float vD; varying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=aD; vO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vD; varying vec3 vO;
      uniform vec3 u_a,u_b,u_a2,u_b2; uniform float u_oa,u_ob,u_p,u_on,u_x;
      float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `
        float nn=n3(vO*1.5+3.)*.7+n3(vO*3.3)*.3;
        float e=smoothstep(0.,1.1,u_p*24.-vD-nn*1.4);
        if(u_on>.5) e=smoothstep(u_x-1.,u_x+1.,gl_FragCoord.x);
        float sp=smoothstep(.44,.6,nn);
        diffuseColor.rgb=mix(mix(u_a,u_a2,sp),mix(u_b,u_b2,sp),e);
        diffuseColor.a=mix(u_oa,u_ob,e);
        ${lens ? 'diffuseColor.a*=mix(.62,1.,smoothstep(-1.9,1.6,vO.y));' : ''}`)
      // highlights stay solid even where the material is see-through
      .replace('#include <opaque_fragment>', `diffuseColor.a=clamp(diffuseColor.a+dot(totalSpecular,vec3(.33))*${lens ? '.8' : '1.2'},0.,1.);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => lens ? 'lens' : 'frame';
  m.u = u; return m;
}

export async function geometries(low, step = () => {}) {
  const h = low ? 15 / 130 : 15 / 270;
  return { front: await frontGeometry(h, step), lens: [1, -1].map(lensGeometry), temple: [1, -1].map(s => templeGeometry(s, low ? 40 : 130, low ? 14 : 40)) };
}

export class Glasses extends THREE.Group {
  constructor(G, full) {
    super();
    const frame = this.frame = dyed({ roughness: .2, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1 });
    const lens = this.lens = dyed({ roughness: .04, metalness: 0, clearcoat: 1, clearcoatRoughness: .01, depthWrite: false, side: THREE.FrontSide }, true);
    lens.side = THREE.DoubleSide; lens.forceSinglePass = true;
    const metal = new THREE.MeshStandardMaterial({ color: '#e9e4da', metalness: 1, roughness: .22 });
    this.front = new THREE.Mesh(G.front, frame); this.add(this.front);
    this.lenses = G.lens.map(g => { const m = new THREE.Mesh(g, lens); m.renderOrder = 2; this.add(m); return m; });
    this.hinges = []; 
    this.temples = [1, -1].map((s, i) => {
      const t = new THREE.Group(); t.add(new THREE.Mesh(G.temple[i], frame));
      if (full) {
        const hg = new THREE.Group();
        for (const y of [-.19, 0, .19]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .17, 24), metal); c.position.y = y; hg.add(c); }
        const pl = new THREE.Mesh(new THREE.CapsuleGeometry(.13, .5, 6, 16), metal); pl.rotation.x = Math.PI / 2; pl.scale.x = .35; pl.position.set(s * .06, 0, -.35); hg.add(pl);
        hg.position.set(s * (HINGE.x - .2), HINGE.y, HINGE.z + .02); this.add(hg); this.hinges.push(hg);
      }
      this.add(t); return t;
    });
    this.pose(0, 0);
  }
  pose(fold, ex) {
    this.front.position.z = ex * 1.2;
    this.lenses.forEach(l => l.position.z = ex * 4.4);
    [1, -1].forEach((s, i) => {
      const t = this.temples[i];
      t.position.set(s * (HINGE.x + ex * .5), HINGE.y, HINGE.z - fold * (i ? .5 : .12) - ex * 2.6);
      t.rotation.y = s * fold * (i ? 1.5 : 1.56);
      if (this.hinges[i]) this.hinges[i].position.z = HINGE.z + .02 - ex * .9;
    });
  }
  dye(c, instant) {
    for (const [m, col, spot, op] of [[this.frame, c.frame, c.spots || c.frame, c.alpha ?? 1], [this.lens, c.lens, c.lens, .8]]) {
      const u = m.u;
      if (u.p.value > .5) { u.a.value.copy(u.b.value); u.a2.value.copy(u.b2.value); u.oa.value = u.ob.value; }
      u.b.value.set(col); u.b2.value.set(spot); if (m === this.lens) for (const q of [u.b, u.b2]) q.value.lerp(new THREE.Color(c.frame), .4); u.ob.value = op; u.p.value = instant ? 1 : 0;
    }
  }
  set() { for (const m of [this.frame, this.lens]) m.u.p.value = 1; }
  tick(dt) { for (const m of [this.frame, this.lens]) m.u.p.value = Math.min(1, m.u.p.value + dt / 1.15); }
}

// Sunlight falling through the glasses onto the floor: sharp at the rim, softer further out,
// with the lens areas in the lens colour.
export function sunPatch() {
  const w = 320, h = 128, d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [e, o] = flat((i / (w - 1) - .5) * 16, (j / (h - 1) - .5) * 6.4), q = (j * w + i) * 4, c = v => Math.max(0, Math.min(255, 127.5 + v * 127.5));
    d[q] = c(e); d[q + 1] = c(o); d[q + 3] = 255;
  }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: t }, lens: { value: new THREE.Color() }, k: { value: 0 } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform sampler2D t;uniform vec3 lens;uniform float k;
      float box(vec2 q,vec2 b,float r){vec2 d=abs(q)-b;return smoothstep(r,-r,length(max(d,0.))+min(max(d.x,d.y),0.));}
      void main(){
        float z=-p.y+p.x*p.x/45.; vec2 q=vec2(p.x-z*.16,z/1.75-2.55);
        float soft=.05+max(z,0.)*.045;
        vec2 uv=vec2(q.x/16.+.5,q.y/6.4+.5); vec2 s=texture2D(t,uv).rg*2.-1.;
        float inb=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        float eye=smoothstep(soft,-soft,s.x)*inb, all=smoothstep(soft,-soft,s.y)*inb, fr=clamp(all-eye,0.,1.);
        float tm=max(box(vec2(p.x-6.9,-p.y+4.),vec2(.12,7.5),.7),box(vec2(p.x+6.6,-p.y+4.),vec2(.12,7.5),.7))*.45;
        float sh=max(fr*.62,tm*(1.-all)*.7);
        float a=max(sh,eye*.72); vec3 c=mix(vec3(.03,.02,.03),lens,eye/(eye+sh+.001));
        gl_FragColor=vec4(c,a*k);
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30, 32), m);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = -2.62; mesh.renderOrder = -1;
  return mesh;
}
