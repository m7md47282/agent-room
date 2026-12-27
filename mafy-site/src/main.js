import * as THREE from 'three';
import { BRAND, COLORS } from './config.js';
import { glass, lift } from './glass.js';
import * as tryon from './tryon.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import studioFile from '../vendor/studio/studio.exr.js';
import { eyeShape, CX } from './shape.js';
import { Contact, Glasses, geometries, outline, sunPatch, sweep, windowLight, cast, fade } from './glasses.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t), rad = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- camera script: one shot per chapter ----------
   az/el: orbit in degrees. w: how many centimetres fit across the view. x,y,z: what it looks at.
   tw: the same on tall screens. ox/oy: shift of the picture on wide / tall screens (share of the screen). fold, ex(plode): pose.
   b: 0 = full-colour page, 1 = pale page. all: the twelve pairs. sun: light on the floor. */
const base = { az: 0, el: 0, w: 20, tw: 20, x: 0, y: 0, z: 0, roll: 0, ox: 0, oy: 0, fold: 0, ex: 0, b: 0, all: 0, sun: 0, floor: 0 };
const SHOTS = [
  { az: -20, el: 10, w: 20.5, tw: 21.5, ox: 0, z: -2, y: -1.9, floor: 1, oy: .02 },
  { az: 34, el: 20, w: 9.4, x: 4, y: .5, z: -.6, roll: -9, ox: .33, oy: .13 },
  { az: 82, el: 4, w: 14, x: 6, y: .3, z: -4.2, ox: .2, oy: .12, b: 1 },
  { az: 50, el: 17, w: 31, tw: 24, z: -2.6, ex: 1, ox: .17, oy: .1, b: 1 },
  { az: 2, el: 0, w: 6.1, x: 3.5, y: 0, z: 0 },
  { az: 0, el: 9, w: 0, y: -3.4, all: 1, b: 1, oy: .03 },
  { az: -14, el: 9, w: 23, tw: 20.5, y: -1.7, z: -.6, oy: .04, fold: 1, floor: 1 },
].map(s => ({ ...base, tw: s.w, ...s }));
const VIEWS = {
  front: { az: -24, el: 9, w: 30, tw: 23, z: -2.5 },
  side: { az: 84, el: 4, w: 36, tw: 20.5, z: -7.4 },
  folded: { az: -18, el: 16, w: 27, tw: 18.5, fold: 1 },
  sun: { az: -24, el: 28, w: 35, tw: 25, y: -1.4, z: 3, sun: 1 },
};
for (const k in VIEWS) VIEWS[k] = { ...base, b: 1, floor: 1, ox: -.17, oy: .19, ...VIEWS[k] };
const lerpShot = (a, b, t) => { const o = {}; for (const k in base) o[k] = mix(a[k], b[k], t); return o; };

/* ---------- state ---------- */
let cur = Math.max(0, COLORS.findIndex(c => c.id === read('mafy-colour'))), qty = 1, view = 'front';
const inShop = () => ['#shop', '#tryon'].includes(location.hash);
let shop = inShop(), shopT = shop ? 1 : 0, p = 0, keep = 0, yaw = 0, yawT = 0, pitch = 0, pitchT = 0;
let shot = { ...VIEWS.front }, mx = 0, my = 0, sx = 0, sy = 0;
function read(k) { try { return localStorage.getItem(k); } catch { return null; } }

/* ---------- page ---------- */
// Swatches are chips of acetate cut to the outline of the lens.
const chip = 'M' + eyeShape(56).map(([x, y]) => `${(x - CX).toFixed(2)} ${(-y).toFixed(2)}`).join('L') + 'Z';
const spots = [[-2.3, -1.5, 1.7, 1, 12], [1.5, -.5, .75, 1.7, 24], [-1.1, 1.1, 1.2, .5, -14], [2.7, 1.5, .7, .5, 0], [.1, -1.7, .5, .3, 0]];
const swatch = (c, i) => `<button type="button" data-c="${i}" aria-label="${c.name}" title="${c.name}" style="--i:${i};--f:${c.frame}"><svg viewBox="-3.4 -2.9 6.8 5.8" aria-hidden="true"><path class="ring" d="${chip}"/><g class="chip"><path fill="${c.frame}" d="${chip}"/>${c.spots ? `<g clip-path="url(#lens)" filter="url(#melt)" fill="${c.spots}">${spots.map(([x, y, a, b, t]) => `<ellipse rx="${a}" ry="${b}" transform="translate(${x} ${y}) rotate(${t})"/>`).join('')}</g>` : ''}<path class="edge" fill="url(#sheen)" d="${chip}"/></g></svg></button>`;
document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><clipPath id="lens"><path d="${chip}"/></clipPath><filter id="melt"><feGaussianBlur stdDeviation=".34"/></filter><linearGradient id="sheen" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient></defs></svg>`);
$$('.picker').forEach(e => e.innerHTML = COLORS.map(swatch).join(''));
$('#product').textContent = BRAND.product;
$('#price').textContent = BRAND.price || 'Price on request';
$('#track').style.height = `${SHOTS.length * 130}vh`;
const chapters = $$('.chapter'), labels = $$('.label'), N = SHOTS.length;

/* ---------- 3D ---------- */
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, powerPreference: 'high-performance' }); }
catch { document.body.classList.add('flat', 'live'); document.body.classList.remove('intro'); }

const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 400), rig = new THREE.Group();
let ground, tilt = 0, floorY = 0, hero, chorus = [], sun, W = 1, H = 1, dpr = Math.min(Math.max(devicePixelRatio, 1.75), 2); // drawn finer than a plain screen shows, for clean edges in motion
scene.add(rig);

let room, night, studioMap;
const key = new THREE.DirectionalLight('#fff6ec', 1.5);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.blurSamples = 16; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
// A real photographed studio lights the glasses, with the page colour bouncing up from the floor.
// `dark` is the intro: only thin strips of light in a black room.
function studio(dark) {
  const s = new THREE.Scene(), box = (c, i, w, h, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  const ball = o => { const m = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), new THREE.MeshBasicMaterial({ side: THREE.BackSide, ...o })); s.add(m); return m; };
  if (dark) {
    box('#fff', 22, 1.1, 26, [-15, 2, 9]); box('#fff', 20, 1, 26, [14, 3, -10]); box('#fff', 14, .8, 24, [6, -2, 17]); box('#fff', 12, .8, 24, [-8, 0, -16]);
    box('#fff', 14, 22, 1.2, [0, 14, -9]); box('#fff', 9, 20, 1, [0, -13, 9]); ball({ color: new THREE.Color(.03, .032, .04) });
  } else {
    ball({ map: studioMap, color: new THREE.Color(1, 1, 1).multiplyScalar(LIGHT.level) }).rotation.y = LIGHT.turn;
    // the paper sweep behind and around, brightest at the horizon, and one large softbox overhead
    const tint = new THREE.Color(COLORS[cur].pale).lerp(new THREE.Color('#fff'), .45);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(38, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: tint } },
      vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p;uniform vec3 c;void main(){float back=smoothstep(.75,-.6,p.z);gl_FragColor=vec4(c*(.1+.42*back*smoothstep(-.5,.1,p.y))+vec3(.05)*smoothstep(-.1,.9,p.y),1.);}' }));
    s.add(sky);
    // softboxes: one overhead, and two tall ones at the sides that draw long highlights down the edges
    for (const [w, h, power, pos] of [[24, 11, 9, [-3, 19, 7]], [4.5, 26, 11, [-19, 4, 9]], [3, 26, 8, [18, 3, 5]]]) {
      const soft = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { i: { value: power } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying vec2 v;uniform float i;void main(){vec2 q=smoothstep(vec2(0.),vec2(.1,.1),v)*smoothstep(vec2(0.),vec2(.1,.1),1.-v);gl_FragColor=vec4(vec3(1.,.985,.96)*i*(.6+.6*v.y),q.x*q.y);}' }));
      soft.position.set(...pos); soft.lookAt(0, 0, 0); s.add(soft);
    }
    const fl = new THREE.Mesh(new THREE.CircleGeometry(39, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, uniforms: { c: { value: new THREE.Color(COLORS[cur].pale).lerp(new THREE.Color(COLORS[cur].bg), .5).multiplyScalar(.38) } },
      vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 c;void main(){float r=length(p.xz);gl_FragColor=vec4(c*(.35+.65*smoothstep(2.,16.,r)),smoothstep(38.,20.,r));}' }));
    fl.position.y = -7; s.add(fl);
  }
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0, .1, 100, { size: 512 }); g.dispose();
  s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  if (dark) return night = t;
  room?.dispose(); room = t; scene.environment = t.texture;
}
const soften = n => { key.shadow.mapSize.set(n, n); key.shadow.map?.dispose(); key.shadow.map = null; };
const LIGHT = { level: .4, turn: 1.05 }; // turn: the photographed lamps stand left and right, never in front

const PITCH = { x: 20, y: 9.6 };
let cols = 4;
const slot = i => { const r = Math.ceil(COLORS.length / cols); return [(i % cols - (cols - 1) / 2) * PITCH.x, ((r - 1) / 2 - Math.floor(i / cols)) * PITCH.y]; };
// Draws the scene. When a word is showing, the floor behind the lenses is drawn first on its own, for the glass to bend.
let words = true;
const back = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), near = new THREE.WebGLRenderTarget(4, 4, { samples: 4 }), flat = new THREE.MeshBasicMaterial(), size = new THREE.Vector2(), named = ['#through', '#bigname'].map(q => $(q));
const vec = (v, c, a) => { c.getRGB(tmp3, THREE.SRGBColorSpace); return a === undefined ? v.set(tmp3.r, tmp3.g, tmp3.b) : v.set(tmp3.r, tmp3.g, tmp3.b, a); }, tmp3 = {};
function present(bg, ink) {
  const seen = named.map(e => +e.style.opacity || 0), on = !document.body.classList.contains('intro') && Math.max(...seen) > .01 && frame.s.all < .05;
  glass.u_ref.value = on ? mix(.45, 1, seen[0]) : 0;
  if (on) {
    if (words) { words = false; named.forEach((e, i) => lift(e, i + 1)); }
    renderer.getDrawingBufferSize(size); if (back.width !== size.x || back.height !== size.y) { back.setSize(size.x, size.y); near.setSize(size.x, size.y); }
    glass.u_res.value.copy(size); glass.u_back.value = back.texture; glass.u_near.value = near.texture; vec(glass.u_bg.value, bg);
    const box = renderer.domElement.getBoundingClientRect(), a = {}, b = {}; bg.getRGB(a, THREE.SRGBColorSpace); ink.getRGB(b, THREE.SRGBColorSpace);
    named.forEach((e, i) => {
      const n = i + 1, c = glass['u_c' + n].value; if (seen[i] < .01 || !e.lifted) return c.set(0, 0, 0, 0);
      const q = e.getBoundingClientRect(), z = q.width / e.offsetWidth, m = i ? .16 : 1;
      glass['u_r' + n].value.set((q.left + q.width / 2 - box.left) / box.width, 1 - (q.top + q.height / 2 - box.top) / box.height, e.lifted[0] * z / box.width, e.lifted[1] * z / box.height);
      c.set(mix(a.r, b.r, m), mix(a.g, b.g, m), mix(a.b, b.b, m), seen[i]);
    });
    const show = v => { hero.visible = v; };
    renderer.shadowMap.autoUpdate = false; show(false); renderer.setRenderTarget(back); renderer.clear(); renderer.render(scene, cam); show(true);
    cam.layers.set(3); scene.overrideMaterial = flat; renderer.setRenderTarget(near); renderer.clear(); renderer.render(scene, cam); scene.overrideMaterial = null; cam.layers.set(0);
    renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = true;
  }
  renderer.render(scene, cam);
}
function layout() {
  W = innerWidth; H = innerHeight; cam.aspect = W / H; cols = W / H > 1.15 ? 4 : W / H > .75 ? 3 : 2;
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); words = true;
}
function aim(s, dAz, dEl) {
  const [cx, cy] = slot(cur), rows = Math.ceil(COLORS.length / cols), a = s.all, tall = W / H < 1, fit = Math.min(W / H, 1.65);
  const gridW = Math.max(cols * PITCH.x, (rows * PITCH.y + 9) * fit) * 1.06;
  const w = mix(tall ? s.tw : s.w, gridW, a), d = w / (2 * Math.tan(13 * rad) * fit);
  const az = (s.az + dAz) * rad, el = (s.el + dEl) * rad, X = s.x - cx * a, Y = s.y - cy * a;
  cam.position.set(X + d * Math.sin(az) * Math.cos(el), Y + d * Math.sin(el), s.z + d * Math.cos(az) * Math.cos(el));
  cam.up.set(Math.sin(s.roll * rad), Math.cos(s.roll * rad), 0); cam.lookAt(X, Y, s.z);
  cam.near = Math.max(.1, d / 50); cam.far = d + 120;
  cam.setViewOffset(W, H, tall ? 0 : -s.ox * W, tall ? s.oy * H : 0, W, H);
}

/* ---------- intro: a line draws the frame while the model builds, then becomes it ---------- */
const FRONT = { ...base, w: 21, tw: 18.5 };
const plain = shop || calm.matches; // straight to the page, no show
let load = 0, drawn = 0, intro = null, look = cur, rush = 1;
const shapes = outline(), paths = $$('#intro path');
function sketch() {
  W = innerWidth; H = innerHeight; aim(FRONT, 0, 0); cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const v = new THREE.Vector3();
  paths.forEach((el, n) => {
    const s = n < 2 ? 1 : -1, pts = shapes[n % 2].map(([x, y, z]) => { v.set(s * x, y, z).project(cam); return `${((v.x + 1) / 2 * W).toFixed(1)} ${((1 - v.y) / 2 * H).toFixed(1)}`; });
    el.setAttribute('d', 'M' + pts.join('L') + (n % 2 ? 'Z' : '')); el.setAttribute('pathLength', 1);
  });
}
function draw(now) {
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
  drawn = Math.min(load, drawn + dt / (calm.matches ? .01 : 1.7)); // real progress, but never faster than the pen
  paths.forEach((el, n) => { const q = smooth(clamp(n % 2 ? drawn * 1.6 - .6 : drawn * 1.25)); el.style.strokeDasharray = `${q} 2`; el.style.opacity = q > .001 ? 1 : 0; });
  if (drawn < 1) return requestAnimationFrame(draw);
  document.body.classList.add('ready');
  if (plain) reveal(); else light(false), intro = { t: 0, n: 0, dt: .016, show: [7, 3, 5, 9, 1, 8, 2].filter(i => i !== cur).slice(0, HITS.length).map(i => COLORS[i]) };
  requestAnimationFrame(frame);
}
function reveal() { // the page itself arrives
  if (panel) landed();
  scene.environmentRotation.y = 0; light(true); look = cur;
  document.body.classList.remove('intro'); document.body.classList.add('live');
  if (location.hash === '#tryon') { intro = null; wearIt(); }
}
for (const n of ['pointerdown', 'wheel', 'keydown']) addEventListener(n, () => { if (intro) rush = 3; }, { passive: true }); // impatient? play it faster
const over = (t, a, b) => clamp((t - a) / (b - a));
// The opening, one pair only: darkness and a creeping light, then five colours, each given its moment, while the camera
// draws back in one unbroken sweep and settles into the first scroll shot. The words arrive as it slows. No cuts, no shake.
const NIGHT = { frame: '#08080a', bg: '#050506' };
const HITS = [2.7, 3.65, 4.6, 5.55, 6.5], LAST = 7.45, SLIDE = 1.15; // colours glide across; the last is the visitor's own
const OPEN = 9, END = 10.6;
const PATH = [ // [time, camera]
  [0, FRONT],
  [2.5, { az: -45, el: -40, w: 6, tw: 5, x: -5.2, y: -.9, z: -.5, roll: -12 }],
  [4.1, { az: -20, el: -20, w: 10.5, tw: 8.2, x: -2, y: -.3, z: -1, roll: -6 }],
  [5.8, { az: 18, el: 4, w: 19, tw: 15.5, x: .3, z: -1.8, roll: -1 }],
  [7.4, { az: 26, el: 13, w: 26, tw: 24, y: -.8, z: -2.2 }],
  [END, SHOTS[0]],
].map(([t, c]) => [t, { ...base, ...c }]);
// smooth curve through the keys (monotone cubic): speed never jumps and nothing overshoots
const CURVES = Object.fromEntries(Object.keys(base).map(k => {
  const zoom = k === 'w' || k === 'tw', T = PATH.map(p => p[0]), Y = PATH.map(p => zoom ? Math.log(p[1][k]) : p[1][k]), n = T.length;
  const g = T.slice(1).map((t, i) => (Y[i + 1] - Y[i]) / (t - T[i])), M = Y.map((_, i) => !i || i === n - 1 || g[i - 1] * g[i] <= 0 ? 0 : 2 * g[i - 1] * g[i] / (g[i - 1] + g[i]));
  return [k, t => {
    let i = 0; while (i < n - 2 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = clamp((t - T[i]) / h), v = 1 - u, y = v * v * (1 + 2 * u) * Y[i] + u * v * v * h * M[i] + u * u * (3 - 2 * u) * Y[i + 1] - u * u * v * h * M[i + 1];
    return zoom ? Math.exp(y) : y;
  }];
}));
function light(on) { scene.environment = (on ? room : night).texture; key.intensity = on ? .95 : 0; windowLight.value = on ? 1 : .35; }
// A full-height panel of colour slides in from the right; the glasses change exactly where its edge crosses them.
let panel = null;
function slideIn(c, sec, after) {
  if (panel) landed();
  hero.dye(c); sweep.on.value = 1; panel = { t: 0, sec, bg: c.bg, after };
  $('#slide').style.background = c.bg; slide(0);
}
const flow = k => k < .5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2; // leaves softly, arrives softly
function slide(dt) {
  if (!panel) return;
  const k = clamp((panel.t += dt) / panel.sec), x = 1 - flow(k);
  sweep.x.value = x * W * dpr; $('#slide').style.transform = `translateX(${x * 100}%)`;
  if (k === 1) landed();
}
function landed() {
  rgb.bg.set(panel.bg); hero.set(); sweep.on.value = 0; const f = panel.after; panel = null; f?.();
  document.documentElement.style.setProperty('--bg', rgb.bg.getStyle()); $('#slide').style.transform = 'translateX(100%)';
}
function play(dt, film) {
  const o = intro; o.dt += (dt - o.dt) * .15; // even out the clock, so one slow frame is not seen as a jerk
  const step = o.dt * rush, t = o.t += step, next = c => { slideIn(c, SLIDE); look = COLORS.indexOf(c); };
  if (o.n < HITS.length && t >= HITS[o.n]) { if (!o.n) light(true); next(o.show[o.n++]); }
  if (!o.last && t >= LAST) { o.last = 1; next(COLORS[cur]); }
  slide(step);
  const s = {}; for (const k in base) s[k] = CURVES[k](t);
  scene.environmentRotation.y = o.n ? 0 : mix(-2.2, 1.5, over(t, 0, HITS[0])); // in the dark, one strip of light travels round the frame
  if (!o.open && t >= OPEN) { o.open = 1; reveal(); }
  if (t >= END) intro = null;
  return o.open ? lerpShot(s, film, smooth(over(t, OPEN, END))) : s; // hand over to the scroll while still gliding
}

async function start() {
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  { // unpacked in place, not fetched: strict hosts refuse to fetch data: addresses
    const x = new EXRLoader().parse(Uint8Array.from(atob(studioFile.split(',')[1]), c => c.charCodeAt(0)).buffer);
    studioMap = new THREE.DataTexture(x.data, x.width, x.height, x.format, x.type); studioMap.colorSpace = x.colorSpace; studioMap.minFilter = studioMap.magFilter = THREE.LinearFilter; studioMap.generateMipmaps = false; studioMap.needsUpdate = true;
  }
  studioMap.mapping = THREE.EquirectangularReflectionMapping;
  { const d = studioMap.image.data, top = THREE.DataUtils.toHalfFloat(60); for (let i = 0; i < d.length; i++) d[i] = d[i] & 0x8000 ? 0 : Math.min(d[i], top); } // tame the bare bulb, it only makes sparkles
  load = .4;
  studio(true); studio(); key.position.set(-6, 12, 9); scene.add(key, key.target);
  const [high, low] = await geometries(); load = .7;
  hero = new Glasses(high, true); rig.add(hero);
  hero.traverse(o => { if (o.isMesh && !hero.lenses.includes(o)) o.layers.enable(3); }); [tilt, floorY] = hero.stance(); ground = new Contact(floorY); rig.add(ground);
  hero.dye(plain ? COLORS[cur] : NIGHT, true);
  sun = sunPatch(); rig.add(sun);
  chorus = COLORS.map((c, i) => {
    const g = new Glasses(low); g.dye(c, true); g.visible = false;
    const hit = new THREE.Mesh(new THREE.BoxGeometry(15, 7, 3), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 }));
    hit.userData.i = i; g.add(hit); g.hit = hit; scene.add(g); return g;
  });
  tryon.setup({ renderer, scene, rig, key, cast, fade, pose: f => hero.pose(f, 0), sharp: r => { if (Math.abs(renderer.getPixelRatio() - r) > .02) renderer.setPixelRatio(r); }, max: () => dpr,
    home: () => { scene.add(rig); key.position.set(-6, 12, 9); key.target.position.set(0, 0, 0); key.intensity = .95; soften(2048); layout(); }, soften, W: () => W, H: () => H });
  layout(); load = .9;
  await renderer.compileAsync(scene, cam).catch(() => {});
  // Dress rehearsal: draw every state once so nothing compiles mid-show, then pick the sharpness this device can hold.
  const px = new Uint8Array(4), gl = renderer.getContext(), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  aim(SHOTS[0], 0, 0); chorus.forEach(g => g.visible = true); sun.visible = ground.visible = true; ground.draw(renderer, scene, rig, 'warm');
  for (const on of [false, true]) { light(on); renderer.render(scene, cam); done(); }
  chorus.forEach(g => g.visible = false); sun.visible = false;
  for (;;) { const t = performance.now(); for (let i = 0; i < 3; i++) { renderer.render(scene, cam); done(); } if ((performance.now() - t) / 3 < 13 || dpr <= 1) break; dpr = Math.max(1, dpr - .5); layout(); }
  load = 1;
}

/* ---------- colour ---------- */
const rgb = {}, tmp = new THREE.Color();
for (const k of ['bg', 'ink', 'pale', 'dark']) rgb[k] = new THREE.Color(COLORS[cur][k]);
function pick(i) {
  if (i === cur) return;
  cur = look = i; const c = COLORS[i];
  try { localStorage.setItem('mafy-colour', c.id); } catch {}
  if (hero) { hero.dye(c, frame.s?.all > .5); studio(); }
  paint();
}
function paint() {
  const c = COLORS[cur];
  $$('.picker button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.c === cur));
  $$('.cname').forEach(e => e.textContent = c.name);
  const big = $('#bigname'); big.innerHTML = `<span>${c.name}</span>`; words = true; big.style.setProperty('--n', c.name.length);
  if (!calm.matches) big.firstChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' });
}

/* ---------- loop ---------- */
let settle = 0, last = 0, slow = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000 || .016); 
  if (now - last > 34 && now - last < 400) { if (++slow > 40 && dpr > 1) { dpr = Math.max(1, dpr - .5); slow = 0; layout(); } } else slow = Math.max(0, slow - 1);
  last = now;
  const ease = r => calm.matches ? 1 : 1 - Math.exp(-dt * r);

  // Scroll is only a playhead: it moves the film, never the page.
  if (tryon.ar.on) { hero.tick(dt); return tryon.tick(); }
  const max = document.documentElement.scrollHeight - H;
  if (!shop) p += ((max > 0 ? clamp(scrollY / max) : 0) * (N - 1) - p) * ease(5.5);
  shopT += ((shop ? 1 : 0) - shopT) * ease(4.2); if (Math.abs(shopT - +shop) < .0005) shopT = +shop;

  const i = Math.min(N - 2, Math.floor(p)), f = p - i;
  const film = lerpShot(SHOTS[i], SHOTS[i + 1], .86 * smooth(clamp(i ? (f - .16) / .68 : (f - .02) / .82)) + .14 * f);
  const V = VIEWS[view]; for (const k in base) shot[k] += (V[k] - shot[k]) * ease(4.5);
  let s = shopT === 0 ? film : shopT === 1 ? { ...shot } : lerpShot(film, shot, smooth(shopT));
  if (intro) s = play(dt, s);
  frame.s = s;

  yaw += (yawT - yaw) * ease(8); pitch += (pitchT - pitch) * ease(8);
  sx += (mx - sx) * ease(3); sy += (my - sy) * ease(3);
  const t = now / 1000, idle = calm.matches ? 0 : 1 - s.sun;

  // the twelve
  const [cx, cy] = slot(cur), a = s.all;
  const wave = (x, y) => (Math.sin(x * .09 + y * .2 + t * .9) * .07 * idle) * a;
  chorus.forEach((g, j) => {
    const [x, y] = slot(j), far = Math.hypot(x - cx, y - cy) / 60, k = smooth(clamp((a - .12 - far * .55) / .4));
    g.visible = k > .001 && j !== cur;
    if (!g.visible) return;
    g.position.set(x - cx, y - cy, (1 - k) * -40); g.scale.setScalar(.4 + .6 * k); g.rotation.y = wave(x, y) + (1 - k) * 2.4;
  });

  hero.tick(dt); hero.pose(s.fold, s.ex);
  settle = intro ? 0 : settle + (1 - settle) * ease(1.5);
  rig.rotation.set(pitch * smooth(shopT), wave(cx, cy) + yaw * smooth(shopT), 0);
  hero.position.y = Math.sin(t * 1.1) * .08 * idle * (1 - a) * settle * (1 - s.floor);
  hero.rotation.x = tilt * s.floor * (1 - s.fold);
  ground.k.value = s.floor * s.floor * (1 - s.sun) * clamp(1 - Math.abs(pitch) * 3); ground.visible = ground.k.value > .01;
  if (ground.visible) ground.draw(renderer, scene, rig, s.fold.toFixed(2) + hero.rotation.x.toFixed(3) + s.ex.toFixed(2));
  sun.visible = s.sun > .01; sun.material.uniforms.k.value = smooth(clamp(s.sun * 1.6 - .6));
  sun.material.uniforms.lens.value.lerp(tmp.set(COLORS[cur].frame), ease(4));

  // camera
  aim(s, sx * 5 * (1 - a * .5) * settle, sy * 3 * settle);

  // page colour
  const c = COLORS[look]; if (!intro || intro.open) for (const k in rgb) rgb[k].lerp(tmp.set(c[k]), ease(5));
  const mixed = (a, b) => tmp.copy(a).lerp(b, smooth(clamp(s.b))), css = (a, b) => mixed(a, b).getStyle(), root = document.documentElement.style;
  root.setProperty('--bg', css(rgb.bg, rgb.pale)); root.setProperty('--ink', tmp.copy(s.b > .5 ? rgb.dark : rgb.ink).getStyle());

  // words
  chapters.forEach((e, j) => {
    const q = p - j, o = (1 - smooth(clamp((Math.abs(q) - .16) / .2))) * (1 - clamp(shopT * 3));
    e.style.visibility = o > .01 ? 'visible' : 'hidden'; e.style.opacity = o; e.inert = o < .5;
    e.style.setProperty('--q', calm.matches ? 0 : q.toFixed(4));
  });
  const word = (el, at) => {
    const q = p - at, o = (1 - smooth(clamp((Math.abs(q) - .22) / .3))) * (1 - clamp(shopT * 2.5));
    el.style.opacity = o; el.style.visibility = o > .01 ? 'visible' : 'hidden';
    if (o > .01) { el.style.transform = `translate(-50%,-50%) scale(${(1 + q * .35).toFixed(3)})`; }
  };
  word($('#through'), 4);
  // the colour's name stays behind the glasses, stepping aside only for the scenes that fill the background themselves
  const quiet = Math.max(1 - smooth(clamp((Math.abs(p - 4) - .45) / .3)), smooth(clamp(s.all * 4)), smooth(clamp(s.ex * 3))) * (1 - shopT);
  $('#bigname').style.opacity = 1 - quiet; $('#bigname').style.setProperty('--s', smooth(shopT));
  $('#dock').style.opacity = 1 - clamp(shopT * 3); $('#dock').inert = shop;
  $('#panel').style.setProperty('--k', smooth(clamp(shopT * 1.6 - .6))); 

  // part names follow the exploded pieces
  const lo = clamp((s.ex - .8) / .2) * (1 - clamp(shopT * 3));
  scene.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  if (lo > 0) PARTS.forEach((f, j) => {
    const v = f().project(cam); labels[j].style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px)`;
  });
  labels.forEach(e => { e.style.opacity = lo; e.style.visibility = lo ? 'visible' : 'hidden'; });
  present(mixed(rgb.bg, rgb.pale).clone(), s.b > .5 ? rgb.dark : rgb.ink);
}
const at = (o, x, y, z) => o.localToWorld(new THREE.Vector3(x, y, z));
const PARTS = [
  () => at(hero.lenses[1], -3.5, 1.95, -.2), () => at(hero.front, 0, 1.44, 0),
  () => at(hero.hinges[0], 0, .3, 0), () => at(hero.temples[1], 0, .3, -5),
];

/* ---------- input ---------- */
document.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) pick(+b.dataset.c); });
$$('.picker').forEach(e => e.addEventListener('keydown', k => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[k.key]; if (!d) return; k.preventDefault();
  pick((cur + d + COLORS.length) % COLORS.length); e.children[cur].focus();
}));
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1; } });

const ray = new THREE.Raycaster(), stage = $('#gl'); let drag = null;
const hitAt = e => { ray.setFromCamera(new THREE.Vector2(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2), cam); return ray.intersectObjects(chorus.filter(g => g.visible).map(g => g.hit))[0]?.object.userData.i; };
stage.addEventListener('click', e => { if (!shop && frame.s?.all > .8) { const i = hitAt(e); if (i != null) pick(i); } });
stage.addEventListener('pointerdown', e => { if (shop) { drag = [e.clientX, e.clientY, yawT, pitchT]; stage.setPointerCapture(e.pointerId); } });
stage.addEventListener('pointermove', e => {
  if (drag) { yawT = drag[2] + (e.clientX - drag[0]) * .009; pitchT = clamp(drag[3] + (e.clientY - drag[1]) * .006, view === 'sun' ? 0 : -.7, view === 'sun' ? 0 : .9); }
  else stage.style.cursor = shop ? 'grab' : frame.s?.all > .8 && hitAt(e) != null ? 'pointer' : '';
});
for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, () => drag = null);
addEventListener('wheel', e => { if (shop && !e.ctrlKey && !e.target.closest?.('#panel')) { yawT += (e.deltaY + e.deltaX) * .0022; } }, { passive: true });

$$('[data-view]').forEach(b => b.onclick = () => {
  view = b.dataset.view; yawT = Math.round(yawT / (2 * Math.PI)) * 2 * Math.PI; pitchT = 0;
  $$('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b));
});
const setQty = n => { qty = clamp(n, 1, 10); $('#qty').textContent = qty; $('#less').disabled = qty === 1; $('#more').disabled = qty === 10; };
$('#less').onclick = () => setQty(qty - 1); $('#more').onclick = () => setQty(qty + 1);
$('#order').href = BRAND.instagram;
$('#order').onclick = async () => {
  const text = `Hi mafy! I'd like to order ${qty} x ${BRAND.product} in ${COLORS[cur].name}.`;
  let ok = true; try { await navigator.clipboard.writeText(text); } catch { ok = false; }
  $('#note').textContent = ok ? 'Order message copied. Paste it in the chat.' : text;
};

function route() {
  const was = shop, trying = location.hash === '#tryon'; shop = inShop();
  if (shop && !was) { keep = scrollY; view = 'front'; $('[data-view=front]').click(); yaw = yawT = 0; }
  document.body.classList.toggle('shopping', shop); $('#panel').inert = !shop || trying; $('header').inert = trying; if (!trying) document.body.classList.remove('trying');
  $$('nav a').forEach(a => a.toggleAttribute('aria-current', (a.hash === '#shop') === shop));
  if (hero && trying !== tryon.ar.on) trying ? wearIt() : tryon.close();
  if (!shop && was) scrollTo(0, keep);
  document.title = shop ? 'mafy shop' : 'mafy glasses';
}
addEventListener('hashchange', route);
function wearIt() {
  hero.pose(0, 0); hero.position.y = 0; hero.rotation.x = 0; ground.visible = false; rig.rotation.set(0, 0, 0); sun.visible = false; chorus.forEach(g => g.visible = false);
  tryon.open(); document.body.classList.add('trying');
}
$('#try').onclick = () => { if (!hero) return; location.hash = '#tryon'; wearIt(); tryon.camera(); };
history.scrollRestoration = 'manual';

setQty(1); paint(); route(); document.fonts?.ready.then(() => { words = true; });
if (renderer) {
  if (!plain) { rgb.bg.set(NIGHT.bg); rgb.ink.set('#fff'); }
  document.documentElement.style.setProperty('--bg', (shop ? rgb.pale : rgb.bg).getStyle());
  document.documentElement.style.setProperty('--ink', (shop ? rgb.dark : rgb.ink).getStyle());
  addEventListener('resize', () => { layout(); sketch(); });
  sketch(); requestAnimationFrame(draw);
  start().catch(e => { console.error(e); $('#nogl').textContent = 'The glasses could not load. Reload the page to try again.'; document.body.classList.add('flat', 'live'); document.body.classList.remove('intro'); });
}
