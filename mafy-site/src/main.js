import * as THREE from 'three';
import { BRAND, COLORS } from './config.js';
import { Glasses, geometries, outline, sunPatch } from './glasses.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t), rad = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- camera script: one shot per chapter ----------
   az/el: orbit in degrees. w: how many centimetres fit across the view. x,y,z: what it looks at.
   tw: the same on tall screens. ox/oy: shift of the picture on wide / tall screens (share of the screen). fold, ex(plode): pose.
   b: 0 = full-colour page, 1 = pale page. all: the twelve pairs. sun: light on the floor. */
const base = { az: 0, el: 0, w: 20, tw: 20, x: 0, y: 0, z: 0, roll: 0, ox: 0, oy: 0, fold: 0, ex: 0, b: 0, all: 0, sun: 0 };
const SHOTS = [
  { az: -16, el: 7, w: 20, tw: 18.5, z: -2, y: -1.9, oy: .02 },
  { az: 38, el: 22, w: 8.6, x: 4.2, y: .5, z: -.6, roll: -9, ox: .33, oy: .13 },
  { az: 82, el: 4, w: 14, x: 6, y: .3, z: -4.2, ox: .2, oy: .12, b: 1 },
  { az: 50, el: 17, w: 31, tw: 24, z: -2.6, ex: 1, ox: .17, oy: .1, b: 1 },
  { az: 2, el: 0, w: 6.1, x: 3.5, y: 0, z: 0 },
  { az: 0, el: 9, w: 0, y: -3.4, all: 1, b: 1, oy: .03 },
  { az: -27, el: 27, w: 23, y: -1.6, z: 3, ox: .13, oy: .13, sun: 1 },
].map(s => ({ ...base, tw: s.w, ...s }));
const VIEWS = {
  front: { az: -24, el: 9, w: 30, tw: 19.5, z: -2.5 },
  side: { az: 84, el: 4, w: 36, tw: 20.5, z: -7.4 },
  folded: { az: -18, el: 16, w: 27, tw: 18.5, fold: 1 },
  sun: { az: -24, el: 28, w: 35, tw: 25, y: -1.4, z: 3, sun: 1 },
};
for (const k in VIEWS) VIEWS[k] = { ...base, b: 1, ox: -.17, oy: .19, ...VIEWS[k] };
const lerpShot = (a, b, t) => { const o = {}; for (const k in base) o[k] = mix(a[k], b[k], t); return o; };

/* ---------- state ---------- */
let cur = Math.max(0, COLORS.findIndex(c => c.id === read('mafy-colour'))), qty = 1, view = 'front';
let shop = location.hash === '#shop', shopT = shop ? 1 : 0, p = 0, keep = 0, yaw = 0, yawT = 0, pitch = 0, pitchT = 0;
let shot = { ...VIEWS.front }, mx = 0, my = 0, sx = 0, sy = 0;
function read(k) { try { return localStorage.getItem(k); } catch { return null; } }

/* ---------- page ---------- */
const swatch = (c, i) => `<button type="button" data-c="${i}" aria-label="${c.name}" style="--i:${i};--f:${c.frame};--l:${c.spots || c.frame}"${c.alpha ? ' class="clear"' : ''}><i></i></button>`;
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
let hero, chorus = [], sun, W = 1, H = 1, dpr = Math.min(devicePixelRatio, 2);
scene.add(rig);

let room;
function studio() { // softboxes that give the acetate its long highlights
  const s = new THREE.Scene(), box = (c, i, w, h, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS[cur].pale).lerp(new THREE.Color('#fff'), .35).multiplyScalar(.5), side: THREE.BackSide })));
  box('#fff', 7, 16, 5, [0, 17, 6]); box('#fff', 5, 3, 18, [-17, 4, 9]); box('#fff', 3.4, 5, 14, [18, 3, 3]);
  box('#fff', 3, 12, 3, [3, 8, -18]); box('#fff', 2.2, 2, 12, [9, 1, 17]); box('#000', 1, 26, 12, [0, -16, 4]);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .012); g.dispose(); room?.dispose(); room = t;
  s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); scene.environment = t.texture;
}

const PITCH = { x: 20, y: 9.6 };
let cols = 4;
const slot = i => { const r = Math.ceil(COLORS.length / cols); return [(i % cols - (cols - 1) / 2) * PITCH.x, ((r - 1) / 2 - Math.floor(i / cols)) * PITCH.y]; };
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
  cam.near = Math.max(.1, d / 50); cam.far = d + 120;
  cam.setViewOffset(W, H, tall ? 0 : -s.ox * W, tall ? s.oy * H : 0, W, H);
}

/* ---------- intro: a line draws the frame while the model builds, then becomes it ---------- */
const FRONT = { ...base, w: 21, tw: 18.5 };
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
  if (calm.matches || shop) finish(); else intro = { t: 0, n: 0, show: [6, 2, 8, 4, 1, 7, 3, 5].filter(i => i !== cur).slice(0, 6).concat(cur) };
  requestAnimationFrame(frame);
}
function finish() {
  scene.environmentRotation.y = 0; chorus.forEach(g => { g.rotation.set(0, 0, 0); g.visible = false; });
  intro = null; document.body.classList.remove('intro'); document.body.classList.add('live');
}
for (const n of ['pointerdown', 'wheel', 'keydown']) addEventListener(n, () => { if (intro) rush = 3; }, { passive: true }); // impatient? play it faster
const over = (t, a, b) => clamp((t - a) / (b - a));
const glide = t => t * t * t * (t * (t * 6 - 15) + 10);
// Shots of the opening. The camera dives to the lower-left corner (-45, -45), slides along the rim,
// pulls far back while the colours change, then lands on the first scroll shot.
const DIVE = { ...base, az: -45, el: -45, w: 5.6, tw: 4.6, x: -5.6, y: -1.1, z: -.5, roll: -16 };
const SLIDE = { ...DIVE, az: -30, el: -37, w: 6.6, tw: 5.4, x: -3.6, y: -1.7, roll: -8 };
const WIDE = { ...base, az: 20, el: 14, w: 58, tw: 44, z: -2, roll: 5 };
const MOVES = [[.3, 1.4, FRONT, DIVE], [1.4, 2.25, DIVE, SLIDE], [2.25, 3.9, SLIDE, WIDE], [3.9, 5.5, WIDE, SHOTS[0]]];
const BEATS = [1.2, 2.45, 2.78, 3.11, 3.44, 3.77, 4.2];
const END = 5.5;
function splash(c, slow) { // the page colour bursts out from behind the glasses
  const d = document.createElement('i'); d.style.background = c.bg; $('#splash').append(d);
  d.animate([{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], { duration: (slow ? 900 : 480) / rush, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'forwards' })
    .onfinish = () => { rgb.bg.set(c.bg); requestAnimationFrame(() => requestAnimationFrame(() => d.remove())); };
}
function play(dt) {
  const t = intro.t += dt * rush, o = intro;
  while (o.n < BEATS.length && t > BEATS[o.n]) {
    look = o.show[o.n]; hero.dye(COLORS[look]); splash(COLORS[look], !o.n || o.n === BEATS.length - 1); o.n++;
  }
  const [a, b, from, to] = MOVES.find(m => t < m[1]) || MOVES.at(-1), k = over(t, a, b);
  // the slide keeps drifting between two fast moves, so the camera never stops dead
  const e = from === DIVE ? k * .5 + glide(k) * .5 : glide(k), s = lerpShot(from, to, e);
  for (const w of ['w', 'tw']) s[w] = from[w] * (to[w] / from[w]) ** e; // even zoom speed
  scene.environmentRotation.y = Math.sin(over(t, .3, 2.6) * Math.PI) * 1.5; // light runs along the rim
  o.ring = glide(over(t, 2.3, 3.7)) * (1 - glide(over(t, 3.95, 4.95)));
  o.pace = t < 2.3 ? 1.1 : t > BEATS.at(-1) ? 1.5 : 4.2;
  if (t >= END) finish();
  return s;
}
// Every colour leaves the middle pair, circles it, and drops back in.
function ring(o) {
  const tall = W / H < 1, rx = tall ? 13.5 : 21.5, ry = tall ? 27 : 11.5;
  chorus.forEach((g, j) => {
    const k = clamp(o.ring * 1.35 - (j % 3) * .11); g.visible = k > .01; if (!g.visible) return;
    const q = j / chorus.length * Math.PI * 2 + o.t * .55 - (1 - k) * 1.8;
    g.position.set(Math.cos(q) * rx * k, Math.sin(q) * ry * k, -3 - 6 * (1 - k)); g.scale.setScalar(.56 * k);
    g.rotation.set(0, (1 - k) * 3 + Math.sin(q) * .35, 0);
  });
}

async function start() {
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  studio();
  const key = new THREE.DirectionalLight('#fff', 1.6); key.position.set(-6, 12, 9); scene.add(key);
  hero = new Glasses(await geometries(false, v => load = v * .6), true); rig.add(hero);
  const c = COLORS[cur]; hero.dye(calm.matches || shop ? c : { frame: c.ink, lens: c.lens }, true);
  sun = sunPatch(); rig.add(sun);
  const low = await geometries(true, v => load = .6 + v * .25);
  chorus = COLORS.map((c, i) => {
    const g = new Glasses(low); g.dye(c, true); g.visible = false;
    const hit = new THREE.Mesh(new THREE.BoxGeometry(15, 7, 3), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 }));
    hit.userData.i = i; g.add(hit); g.hit = hit; scene.add(g); return g;
  });
  layout(); load = .9;
  await renderer.compileAsync(scene, cam).catch(() => {});
  renderer.render(scene, cam); load = 1;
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
  const big = $('#bigname'); big.textContent = c.name; big.style.setProperty('--n', c.name.length);
  big.getAnimations().forEach(a => a.cancel());
  if (!calm.matches) big.animate([{ fontVariationSettings: '"wdth" 75', opacity: 0 }, { fontVariationSettings: '"wdth" 125', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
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
  const max = document.documentElement.scrollHeight - H;
  if (!shop) p += ((max > 0 ? clamp(scrollY / max) : 0) * (N - 1) - p) * ease(5.5);
  shopT += ((shop ? 1 : 0) - shopT) * ease(4.2); if (Math.abs(shopT - +shop) < .0005) shopT = +shop;

  const i = Math.min(N - 2, Math.floor(p)), f = p - i;
  const film = lerpShot(SHOTS[i], SHOTS[i + 1], .86 * smooth(clamp(i ? (f - .16) / .68 : (f - .02) / .82)) + .14 * f);
  const V = VIEWS[view]; for (const k in base) shot[k] += (V[k] - shot[k]) * ease(4.5);
  let s = shopT === 0 ? film : shopT === 1 ? { ...shot } : lerpShot(film, shot, smooth(shopT));
  if (intro) s = play(dt);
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

  hero.tick(intro ? dt * intro.pace * rush : dt); hero.pose(s.fold, s.ex);
  if (intro) ring(intro);
  settle = intro ? 0 : settle + (1 - settle) * ease(1.5);
  rig.rotation.set(pitch * smooth(shopT), wave(cx, cy) + yaw * smooth(shopT), 0);
  hero.position.y = Math.sin(t * 1.1) * .12 * idle * (1 - a) * settle;
  sun.visible = s.sun > .01; sun.material.uniforms.k.value = smooth(clamp(s.sun * 1.6 - .6));
  sun.material.uniforms.lens.value.lerp(tmp.set(COLORS[cur].frame), ease(4));

  // camera
  aim(s, sx * 5 * (1 - a * .5) * settle, sy * 3 * settle);

  // page colour
  const c = COLORS[look]; for (const k in rgb) if (!intro || k !== 'bg') rgb[k].lerp(tmp.set(c[k]), ease(5));
  const css = (a, b) => tmp.copy(a).lerp(b, smooth(clamp(s.b))).getStyle(), root = document.documentElement.style;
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
    if (o > .01) { el.style.fontVariationSettings = `"wdth" ${mix(125, 75, clamp(Math.abs(q) * 1.9)).toFixed(1)}`; el.style.transform = `translate(-50%,-50%) scale(${(1 + q * .35).toFixed(3)})`; }
  };
  word($('#through'), 4);
  $('#bigname').style.opacity = clamp(shopT * 2 - 1); 
  $('#dock').style.opacity = 1 - clamp(shopT * 3); $('#dock').inert = shop;
  $('#panel').style.setProperty('--k', smooth(clamp(shopT * 1.6 - .6))); 

  // part names follow the exploded pieces
  const lo = clamp((s.ex - .8) / .2) * (1 - clamp(shopT * 3));
  scene.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  if (lo > 0) PARTS.forEach((f, j) => {
    const v = f().project(cam); labels[j].style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px)`;
  });
  labels.forEach(e => { e.style.opacity = lo; e.style.visibility = lo ? 'visible' : 'hidden'; });
  renderer.render(scene, cam);
}
const at = (o, x, y, z) => o.localToWorld(new THREE.Vector3(x, y, z));
const PARTS = [
  () => at(hero.lenses[1], -3.5, 1.7, -.2), () => at(hero.front, 0, .95, 0),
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
  const was = shop; shop = location.hash === '#shop';
  if (shop && !was) { keep = scrollY; view = 'front'; $('[data-view=front]').click(); yaw = yawT = 0; }
  document.body.classList.toggle('shopping', shop); $('#panel').inert = !shop;
  $$('nav a').forEach(a => a.toggleAttribute('aria-current', (a.hash === '#shop') === shop));
  if (!shop && was) scrollTo(0, keep);
  document.title = shop ? 'mafy shop' : 'mafy glasses';
}
addEventListener('hashchange', route);
history.scrollRestoration = 'manual';

setQty(1); paint(); route();
if (renderer) {
  document.documentElement.style.setProperty('--bg', COLORS[cur][shop ? 'pale' : 'bg']);
  document.documentElement.style.setProperty('--ink', COLORS[cur][shop ? 'dark' : 'ink']);
  addEventListener('resize', () => { layout(); sketch(); });
  sketch(); requestAnimationFrame(draw);
  start().catch(e => { console.error(e); document.body.classList.add('flat', 'live'); document.body.classList.remove('intro'); });
}
