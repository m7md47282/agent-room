import * as THREE from 'three';
import { BRAND, COLORS } from './config.js';
import { film, strike } from './film.js';
import { focused } from './focus.js';
import { glass } from './glass.js';
import { Word, ready } from './space.js';
import * as tryon from './tryon.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import studioFile from '../vendor/studio/studio.exr.js';
import { eyeShape, CX } from './shape.js';
import { Contact, Glasses, geometries, outline, sunPatch, sweep, windowLight, cast, fade, BOXES, lamps } from './glasses.js';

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
  macro: { az: 30, el: 16, w: 9.5, tw: 8.2, x: 5.1, y: 1.1, z: -.4, oy: .27 }, // close enough to read the polish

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
    for (const [w, h, power, pos] of BOXES) {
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
const LIGHT = { level: .35, turn: 1.05 }; // turn: the photographed lamps stand left and right, never in front

const PITCH = { x: 20, y: 9.6 };
let cols = 4;
const slot = i => { const r = Math.ceil(COLORS.length / cols); return [(i % cols - (cols - 1) / 2) * PITCH.x, ((r - 1) / 2 - Math.floor(i / cols)) * PITCH.y]; };
// The room behind the glasses: the colour's name stands on the floor in giant letters, far enough back to be out of focus.
const nameW = new Word(), lookW = new Word(), dirt = new THREE.Color(), dirt2 = new THREE.Color(); scene.add(nameW, lookW);
let named = null, fresh = 1; // what is written, and how far its arrival has got
const reach = v => (W / H < 1 ? v.tw : v.w) / (2 * Math.tan(13 * rad) * Math.min(W / H, 1.65)); // how far the camera stands in a shot
function stand(s, bg, ink, dt) {
  const tall = W / H < 1, inside = shopT > .5, side = tall && !inside, at = COLORS[cur].name + side, on = clear * (1 - (s.all > 0) * smooth(clamp(s.all * 4))) * smooth(Math.abs(shopT * 2 - 1));
  if (named !== at + inside) { fresh -= dt * 6; if (fresh <= 0 || named === null) { fresh = 0; named = at + inside; nameW.write([COLORS[cur].name], side ? 'semi-expanded' : 'expanded'); } } else fresh = Math.min(1, fresh + dt * 2.2);
  const put = (g, v, back, width, turn, op, face, edge) => {
    const d = reach(v), D = d * back, room = (d + D) * 2 * Math.tan(13 * rad); // height of the view that far away
    const len = side && g === nameW ? Math.min(room * .8, room * W / H * .74 / (g.ratio * .72)) : Math.min(room * W / H * width, (g === lookW ? room * .7 : v.y + d * Math.sin(v.el * rad) + (d + D) * Math.tan((11.6 - v.el) * rad) - floorY) / (g.ratio * .72));
    g.visible = op > .004; if (!g.visible) return; g.size(len, side && g === nameW, len * .07);
    const az = turn * rad; g.rotation.y = az; const from = (v.az + (s.az - v.az) * (inside ? 1 : .8)) * rad; // in the shop it stays behind the glasses, clear of the panel
    g.position.set(s.x * (g === lookW ? 1 : .4) - Math.sin(from) * D, 0, s.z - Math.cos(from) * D);
    g.position.y = g === lookW ? s.y + room * .035 : side ? v.y - Math.sin(v.el * rad) * D + room * .07 : mix(s.y - Math.sin(s.el * rad) * D + room * .1, floorY - g.low, s.floor);
    g.u.a.value = op; g.foot.material.uniforms.a.value = op * s.floor; g.u.haze.value = g === lookW || side ? 0 : .75;
    g.ink(dirt.copy(bg).lerp(ink, face), dirt2.copy(bg).lerp(ink, edge));
  };
  const look4 = 1 - smooth(clamp((Math.abs(p - 4) - .3) / .3)), quiet = Math.max(look4, smooth(clamp(s.ex * 3))) * (1 - shopT), lone = 1 - clamp(shopT * 3);
  // it turns less than the camera does, so moving round the glasses shows its sides
  put(nameW, inside ? VIEWS.front : SHOTS[0], side ? .95 : .5, inside && !tall ? .49 : .92, s.az * (inside ? .85 : .62), on * fresh * (1 - quiet), .24, .56);
  put(lookW, SHOTS[4], 3.1, .78, s.az * .55 - 7, clear * look4 * lone, .96, .5);
}

// Draws the scene. What stands behind the lenses is drawn first on its own, in focus, for the glass to bend.
const back = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), near = new THREE.WebGLRenderTarget(4, 4, { samples: 4 }), flat = new THREE.MeshBasicMaterial(), size = new THREE.Vector2();
const vec = (v, c) => { c.getRGB(tmp3, THREE.SRGBColorSpace); return v.set(tmp3.r, tmp3.g, tmp3.b); }, tmp3 = {};
let clear = 0; // the room and the glass come to life once the opening is over
function present(s, bg, ink, dt) {
  if (intro) {
    clear = 0; hero.lens.depthWrite = false; nameW.visible = lookW.visible = false; reel.focus = cam.userData.reach; vec(reel.bgA, bg); if (wave) vec(reel.bgB, wave.bg);
    reel.edge.set(sweep.x.value, sweep.soft.value, SLANT, wave ? 1 : 0); glass.u_ref.value = 0; return film(renderer, scene, cam, reel);
  }
  clear = Math.min(1, clear + dt * .9); stand(s, bg, ink, dt);
  const on = s.all < .05 && (nameW.visible || lookW.visible), focus = far => { nameW.u.far.value = lookW.u.far.value = far; };
  glass.u_ref.value = on ? smooth(clear) * mix(.5, 1, lookW.visible ? lookW.u.a.value : 0) : 0;
  if (on) {
    renderer.getDrawingBufferSize(size); if (back.width !== size.x || back.height !== size.y) { back.setSize(size.x, size.y); near.setSize(size.x, size.y); }
    glass.u_res.value.copy(size); glass.u_back.value = back.texture; glass.u_near.value = near.texture; vec(glass.u_bg.value, bg);
    renderer.shadowMap.autoUpdate = false; hero.visible = false; focus(0); renderer.setRenderTarget(back); renderer.clear(); renderer.render(scene, cam); hero.visible = true;
    cam.layers.set(3); scene.overrideMaterial = flat; renderer.setRenderTarget(near); renderer.clear(); renderer.render(scene, cam); scene.overrideMaterial = null; cam.layers.set(0);
    renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = true;
  }
  focus(1); hero.lens.depthWrite = true; // through the lenses things stay as sharp as the lens itself
  // the closer the camera, the shallower its focus, as with a real macro lens
  const depth = deep ? clamp(6 / (W / H < 1 ? s.tw : s.w || 99), .3, .8) * (1 - smooth(clamp(s.all * 4))) * smooth(clear) : 0;
  depth > .02 ? focused(renderer, scene, cam, cam.userData.reach, depth) : renderer.render(scene, cam);
}
let deep = true; // dropped first on a device that cannot keep up
function layout() {
  W = innerWidth; H = innerHeight; cam.aspect = W / H; cols = W / H > 1.15 ? 4 : W / H > .75 ? 3 : 2;
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
}
function aim(s, dAz, dEl) {
  const [cx, cy] = slot(cur), rows = Math.ceil(COLORS.length / cols), a = s.all, tall = W / H < 1, fit = Math.min(W / H, 1.65);
  const gridW = Math.max(cols * PITCH.x, (rows * PITCH.y + 9) * fit) * 1.06;
  const w = mix(tall ? s.tw : s.w, gridW, a), d = w / (2 * Math.tan(13 * rad) * fit);
  const az = (s.az + dAz) * rad, el = (s.el + dEl) * rad, X = s.x - cx * a, Y = s.y - cy * a;
  cam.position.set(X + d * Math.sin(az) * Math.cos(el), Y + d * Math.sin(el), s.z + d * Math.cos(az) * Math.cos(el));
  cam.up.set(Math.sin(s.roll * rad), Math.cos(s.roll * rad), 0); cam.lookAt(X, Y, s.z);
  cam.userData.reach = d; cam.near = Math.max(.1, d / 50); cam.far = d * 2.2 + 120;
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
  if (plain) reveal(); else light(false), intro = { t: 0, n: 0, dt: .016, show: [11, 10, 1, 8, 7, 5].filter(i => i !== cur).slice(0, WAVES.length - 1).map(i => COLORS[i]) };
  requestAnimationFrame(frame);
}
function reveal() { // the page itself arrives
  while (wave) landed();
  if (!intro) light(true); look = cur;
  document.body.classList.remove('intro'); document.body.classList.add('live');
  if (location.hash === '#tryon') { intro = null; wearIt(); }
}
for (const n of ['pointerdown', 'wheel', 'keydown']) addEventListener(n, () => { if (intro) rush = 3; }, { passive: true }); // impatient? play it faster
const over = (t, a, b) => clamp((t - a) / (b - a));
// The opening, cut like a product film. Three close shots in the dark, where the camera barely drifts and the light does the
// moving; then one long pull back while the lights come up and the colours pass, right to left, down to the visitor's own.
// `turn` is where the strips of light stand; they travel through each shot. `blur` opens the aperture; focus is on the target.
const NIGHT = { frame: '#0b0b0d', bg: '#050506' };
const CUTS = [
  { at: 0, end: 2.3, turn: [-1.9, .3], from: { az: -30, el: 24, w: 6.2, tw: 5, x: -5.6, y: 1.7, z: -.6, roll: -10, blur: 2.6 }, to: { az: -20, el: 20, w: 5.4, tw: 4.4, x: -2.2, y: 1.6, z: -.1, roll: -6, blur: 2.6 } },
  { at: 2.3, end: 4.4, turn: [.4, 2], from: { az: 62, el: 8, w: 6.4, tw: 5, x: 6.6, y: 1.2, z: -1.6, roll: 5, blur: 2.2 }, to: { az: 70, el: 12, w: 7.2, tw: 5.6, x: 6.7, y: 1.3, z: -3, roll: 3, blur: 2.2 } },
  { at: 4.4, end: 6.4, turn: [2.4, 4.3], from: { az: -34, el: -14, w: 8.4, tw: 6.6, x: -3.4, y: -.2, z: -.2, roll: -8, blur: 1.5 }, to: { az: -22, el: -9, w: 9.2, tw: 7.2, x: -3, y: -.1, z: -.2, roll: -5, blur: 1.5 } },
];
const PULL = 6.4, WAVES = [6.6, 7.5, 8.4, 9.3, 10.2, 11.1], WAVE = 1.25; // five colours, then the visitor's own
const OPEN = 11.9, END = 13.6;
const PATH = [ // the pull back: [time, camera]
  [PULL, { az: 24, el: -16, w: 8.5, tw: 6.8, x: 2.6, y: .3, z: -.3, roll: 7, blur: 1.6 }],
  [8.6, { az: 12, el: -4, w: 15, tw: 13, x: 1, y: 0, z: -1, roll: 3, blur: 1 }],
  [11, { az: -8, el: 7, w: 22.5, tw: 22, x: 0, y: -1.3, z: -1.8, blur: .5 }],
  [END, { ...SHOTS[0], blur: 0 }],
].map(([t, c]) => [t, { ...base, ...c }]);
// smooth curve through the keys (monotone cubic): speed never jumps and nothing overshoots
const CURVES = Object.fromEntries([...Object.keys(base), 'blur'].map(k => {
  const zoom = k === 'w' || k === 'tw', T = PATH.map(p => p[0]), Y = PATH.map(p => zoom ? Math.log(p[1][k]) : p[1][k] || 0), n = T.length;
  const g = T.slice(1).map((t, i) => (Y[i + 1] - Y[i]) / (t - T[i])), M = Y.map((_, i) => i === n - 1 || (i && g[i - 1] * g[i] <= 0) ? 0 : i ? 2 * g[i - 1] * g[i] / (g[i - 1] + g[i]) : g[0] * .5);
  return [k, t => {
    let i = 0; while (i < n - 2 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = clamp((t - T[i]) / h), v = 1 - u, y = v * v * (1 + 2 * u) * Y[i] + u * v * v * h * M[i] + u * u * (3 - 2 * u) * Y[i + 1] - u * u * v * h * M[i + 1];
    return zoom ? Math.exp(y) : y;
  }];
}));
function light(on) { scene.environment = (on ? room : night).texture; key.intensity = on ? 1.25 : 0; windowLight.value = on ? 1 : .35; lamps.value = on ? 1 : 0; }
// The next colour arrives from the right behind a soft, slanted edge, over the backdrop and the glasses alike.
let wave = null; const SLANT = .22, FEATHER = .16;
function washIn(c) { if (wave) landed(); hero.dye(c); sweep.on.value = 1; wave = { t: 0, bg: new THREE.Color(c.bg) }; wash(0); }
function wash(dt) {
  if (!wave) return;
  const k = clamp((wave.t += dt) / WAVE), px = W * dpr, py = H * dpr, soft = px * FEATHER; sweep.soft.value = soft; sweep.slant.value = SLANT;
  sweep.x.value = mix(px + py * SLANT + soft, -soft, k * k * k * (k * (k * 6 - 15) + 10));
  if (k === 1) landed();
}
function landed() { rgb.bg.copy(wave.bg); hero.set(); sweep.on.value = 0; wave = null; }
const reel = { focus: 10, blur: 0, expo: 0, grade: 1, hand: 0, bgA: new THREE.Vector3(), bgB: new THREE.Vector3(), edge: new THREE.Vector4(), spot: new THREE.Vector2(.5, .54) };
function play(dt, next) {
  const o = intro; o.dt += (dt - o.dt) * .15; // even out the clock, so one slow frame is not seen as a jerk
  const step = o.dt * rush, t = o.t += step, s = {}, cut = CUTS.find(c => t < c.end);
  if (cut) {
    const u = clamp((t - cut.at) / (cut.end - cut.at)), a = { ...base, ...cut.from }, b = { ...base, ...cut.to };
    for (const k in a) s[k] = mix(a[k], b[k], u);
    scene.environmentRotation.y = mix(...cut.turn, u);
    reel.expo = smooth(over(t, cut.at, cut.at + .7)) * (1 - smooth(over(t, cut.end - .3, cut.end)));
  } else {
    if (!o.day) { o.day = 1; light(true); hero.dye(o.show[0], true); rgb.bg.set(o.show[0].bg); }
    if (o.n < WAVES.length - 1 && t >= WAVES[o.n]) { o.n++; washIn(o.show[o.n] || COLORS[cur]); look = COLORS.indexOf(o.show[o.n] || COLORS[cur]); }
    wash(step);
    for (const k in CURVES) s[k] = CURVES[k](t);
    scene.environmentRotation.y = mix(-1.1, 0, smooth(over(t, PULL, OPEN))); reel.expo = smooth(over(t, PULL, PULL + 1));
  }
  reel.blur = s.blur; reel.grade = 1 - smooth(over(t, WAVES[4], OPEN + .7)); reel.hand = smooth(over(t, OPEN, OPEN + .8));
  scene.environmentIntensity = cut ? 1 : mix(.75, 1, 1 - reel.grade);
  if (!o.open && t >= OPEN) { o.open = 1; reveal(); }
  if (t >= END) { intro = null; scene.environmentIntensity = 1; strike(); }
  return o.open ? lerpShot(s, next, smooth(over(t, OPEN, END))) : s; // hand over to the scroll while still gliding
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
  const [high, low] = await geometries(); await ready(); lookW.write(['look', 'through']); load = .7;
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
  if (dpr < 1.5) deep = false; else { focused(renderer, scene, cam, 20, .5); done(); }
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
}

/* ---------- loop ---------- */
let settle = 0, last = 0, slow = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000 || .016); 
  if (now - last > 34 && now - last < 400) { if (++slow > 40 && (deep || dpr > 1)) { deep ? deep = false : dpr = Math.max(1, dpr - .5); slow = 0; layout(); } } else slow = Math.max(0, slow - 1);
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
  $('#dock').style.opacity = 1 - clamp(shopT * 3); $('#dock').inert = shop;
  $('#panel').style.setProperty('--k', smooth(clamp(shopT * 1.6 - .6))); 

  // part names follow the exploded pieces
  const lo = clamp((s.ex - .8) / .2) * (1 - clamp(shopT * 3));
  scene.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  if (lo > 0) PARTS.forEach((f, j) => {
    const v = f().project(cam); labels[j].style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px)`;
  });
  labels.forEach(e => { e.style.opacity = lo; e.style.visibility = lo ? 'visible' : 'hidden'; });
  present(s, mixed(rgb.bg, rgb.pale).clone(), s.b > .5 ? rgb.dark : rgb.ink, dt);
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
  hero.pose(0, 0); hero.position.y = 0; hero.rotation.x = 0; ground.visible = false; rig.rotation.set(0, 0, 0); sun.visible = false; chorus.forEach(g => g.visible = false); nameW.visible = lookW.visible = false; glass.u_ref.value = 0; hero.lens.depthWrite = false;
  tryon.open(); document.body.classList.add('trying');
}
$('#try').onclick = () => { if (!hero) return; location.hash = '#tryon'; wearIt(); tryon.camera(); };
history.scrollRestoration = 'manual';
{ // a trace of grain, so the soft light on the paper never shows rings
  const c = Object.assign(document.createElement('canvas'), { width: 192, height: 192 }), x = c.getContext('2d'), d = x.createImageData(192, 192);
  for (let i = 0; i < d.data.length; i += 4) { const n = Math.random() + Math.random() - 1; d.data[i] = d.data[i + 1] = d.data[i + 2] = n > 0 ? 255 : 0; d.data[i + 3] = Math.abs(n) * 9; }
  x.putImageData(d, 0, 0); document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()}) 0 0/96px`);
}

setQty(1); paint(); route();
if (renderer) {
  if (!plain) { rgb.bg.set(NIGHT.bg); rgb.ink.set('#fff'); }
  document.documentElement.style.setProperty('--bg', (shop ? rgb.pale : rgb.bg).getStyle());
  document.documentElement.style.setProperty('--ink', (shop ? rgb.dark : rgb.ink).getStyle());
  addEventListener('resize', () => { layout(); sketch(); });
  sketch(); requestAnimationFrame(draw);
  start().catch(e => { console.error(e); $('#nogl').textContent = 'The glasses could not load. Reload the page to try again.'; document.body.classList.add('flat', 'live'); document.body.classList.remove('intro'); });
}
