// Virtual try-on. The camera picture is processed on the device and never leaves it.
import * as THREE from 'three';
import { glass } from './glass.js';
import { Steady } from './steady.js';

const $ = s => document.querySelector(s);
const cam = new THREE.PerspectiveCamera(63, 1, .5, 400); // the lens the face tracker assumes
const head = new THREE.Group(), wear = new THREE.Group(), M = new THREE.Matrix4();
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const hide = new THREE.MeshBasicMaterial({ colorWrite: false });
const skin = new THREE.ShadowMaterial({ color: '#2b1108', opacity: .3 }); // the shadow the frame drops on the face
const lit3 = [];
let fPos, fDeep, fRot, fFit, drawn = 0, clock = -1, looks = 0;
const A = new THREE.Vector3(), B = new THREE.Vector3(), drift = new THREE.Vector2(), was = new THREE.Vector2();
const BRIDGE = [168, 6, 197, 133, 362, 33, 263]; // points of the face that hold still when it talks: top of the nose, corners of the eyes

// The glasses are drawn aside first, then laid over the camera picture with the flaws a camera has: smeared by movement, and grainy.
const full = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheer = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const finish = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, transparent: true,
  uniforms: { t: { value: sheer.texture }, d: { value: drift }, s: { value: 0 }, g: { value: .02 } },
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 v;uniform sampler2D t;uniform vec2 d;uniform float s,g;
    void main(){ vec4 c=vec4(0.); for(int i=0;i<9;i++) { vec4 q=texture2D(t,v+d*(float(i)/8.-.5)); c+=vec4(min(q.rgb,vec3(1.6*q.a)),q.a); } c/=9.;
      if(c.a<.002) { gl_FragColor=vec4(0.); return; }
      gl_FragColor=vec4(c.rgb/c.a,c.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec2 q=floor(gl_FragCoord.xy/1.5)+s*91.7; float n=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453)+fract(sin(dot(q,vec2(39.346,11.135)))*24634.6345)-1.;
      gl_FragColor.rgb=clamp(gl_FragColor.rgb+n*g,0.,1.)*c.a; gl_FragColor.a=c.a; }` }));
finish.frustumCulled = false;
let skull, side = 0, mesh, tracker, loading, stream, video, busy = false, photo = null, seen = 0, session = 0, api, lit = 1;
export const ar = { on: false, mirror: false, face: false };

// api: { scene, rig, home(), W(), H(), render(cam) }
export function setup(a) {
  api = a;
  mesh = new THREE.Mesh(new THREE.BufferGeometry(), skin); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = -4; mesh.position.z = .02;
  const mask = new THREE.Mesh(mesh.geometry, hide); mask.frustumCulled = false; mask.renderOrder = -5; head.add(mask);
  skull = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), hide); // hides the arms behind the head
  skull.scale.set(7, 10.5, 9); skull.position.set(0, 1.5, -5.2); skull.renderOrder = -5;
  head.add(mesh, skull, wear); head.visible = false; api.scene.add(head);
  $('#arclose').onclick = () => { location.hash = '#shop'; };
  $('#arcam').onclick = camera;
  for (const id of ['#arfile', '#arselfie']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) still(f); };
  $('#arsnap').onclick = snap;
  $('#arback').onclick = () => { $('#arshot').hidden = true; };
  $('#arsave').onclick = save;
}
const say = t => { $('#arsay').textContent = t; };
function sheet(show, text) { $('#arsheet').hidden = !show; if (text) $('#arwhy').textContent = text; if (show) say(''); $('#ar').classList.toggle('live', !show); }

export function open() {
  api.fade.value = 1; glass.u_ref.value = 0;
  ar.on = true; ar.face = false; head.visible = false; $('#ar').hidden = false; $('#arshot').hidden = true;
  wear.add(api.rig); api.soften(128); api.rig.traverse(o => { if (o.isMesh && o.receiveShadow) { o.receiveShadow = false; lit3.push(o); } }); blocked(false); sheet(true, 'See the glasses on your face, live.');
}
export function close() {
  ar.on = false; session++; stop(); api.fade.value = 0; photo = null; head.visible = false; api.cast.value.set(1, 1, 1); for (const o of lit3.splice(0)) o.receiveShadow = true; api.home(); $('#ar').hidden = true;
  $('#gl').style.transform = ''; $('#arcv').getContext('2d').clearRect(0, 0, 1e4, 1e4);
}
function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; busy = false; }

function load() {
  return loading ||= Promise.race([fetchTracker(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 60000))])
    .catch(e => { loading = null; tracker = null; throw e; });
}
async function fetchTracker() {
  const res = await fetch('ar/model.json'); if (!res.ok) throw new Error('model');
  const model = await res.json(), urls = {};
  for (const f in model) urls[f] = URL.createObjectURL(new Blob([Uint8Array.from(atob(model[f]), c => c.charCodeAt(0))]));
  if (!window.FaceMesh) await new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'ar/face_mesh.js'; s.onload = ok; s.onerror = () => no(new Error('tracker')); document.head.append(s);
  });
  const t = new window.FaceMesh({ locateFile: f => urls[f] || 'ar/' + f });
  t.setOptions({ maxNumFaces: 1, enableFaceGeometry: true, refineLandmarks: false, minDetectionConfidence: .5, minTrackingConfidence: .5 });
  t.onResults(result); await t.initialize(); tracker = t;
}

// When the live camera is refused, say so plainly and lead with what does work: the phone's own camera app.
function blocked(on, title, why) {
  $('#ar').classList.toggle('blocked', on); $('#artitle').textContent = on ? title : 'Try it on';
  $('#arcam').textContent = on ? 'Try live camera again' : 'Open camera';
  if (on) sheet(true, why + (matchMedia('(pointer:coarse)').matches ? ' Take a selfie instead and the glasses go on it.' : ' Use a photo instead and the glasses go on it.'));
}
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);

export async function camera() {
  const mine = ++session; stop(); photo = null;
  if (!navigator.mediaDevices?.getUserMedia) return blocked(true, 'No live camera here', 'This app or browser does not share the camera with web pages.');
  const b = $('#arcam'); b.disabled = true; b.textContent = 'Opening camera…';
  const hint = setTimeout(() => sheet(true, 'Waiting for permission. Look for a pop-up asking to use your camera, and tap Allow.'), 2500);
  const t0 = performance.now();
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } } });
    if (mine !== session) return st.getTracks().forEach(t => t.stop());
    stream = st;
  } catch (e) {
    if (mine !== session) return;
    await within(new Promise(() => {}), 500 - (performance.now() - t0)); // an instant refusal should still be seen to happen
    if (mine !== session) return;
    if (e.name === 'NotFoundError') return blocked(true, 'No camera found', 'This device has no camera we can use.');
    if (e.name === 'NotReadableError') return blocked(true, 'Camera is busy', 'Another app is using it. Close that app and try again.');
    return blocked(true, 'Live camera is blocked', window.top !== window ? 'The app showing this page does not allow it, or permission was refused.' : 'Allow the camera for this site in your browser settings, then try again.');
  } finally { clearTimeout(hint); b.disabled = false; if (b.textContent === 'Opening camera…') b.textContent = 'Open camera'; }
  blocked(false);
  // iPhones only play camera video that is on the page, so it sits there, invisible
  if (!video) { video = document.createElement('video'); video.id = 'arvid'; video.muted = video.playsInline = video.autoplay = true; for (const a of ['muted', 'playsinline', 'autoplay']) video.setAttribute(a, ''); document.body.append(video); }
  video.srcObject = stream; clock = -1; onFrame(); ar.mirror = true; begin(); say('Getting the glasses ready…');
  await within(video.play().catch(() => {}), 3000);
  try { await load(); } catch { stop(); return sheet(true, 'The try-on could not load. Check your connection and try again.'); }
  if (mine === session) say('Look at the camera');
}
async function still(file) {
  const mine = ++session; stop(); ar.mirror = false;
  let bmp; try { bmp = await createImageBitmap(file); } catch { return sheet(true, 'That photo could not be opened. Try a JPG or PNG.'); }
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = bmp.width * k; c.height = bmp.height * k; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  photo = c; looks = 0; begin(); paint(c); say('Finding your face…');
  try { await load(); tracker.reset(); for (let i = 0; i < 4 && mine === session; i++) await tracker.send({ image: c }); }
  catch { return sheet(true, 'The try-on could not load. Check your connection and try again.'); }
  if (mine === session && !ar.face) sheet(true, 'No face found in that photo. Try one looking straight at the camera.');
}
function begin() { ar.face = false; head.visible = false; seen = 0; sheet(false); $('#gl').style.transform = $('#arcv').style.transform = ar.mirror ? 'scaleX(-1)' : ''; }

const grab = document.createElement('canvas'), small = document.createElement('canvas'), tiny = Object.assign(document.createElement('canvas'), { width: 8, height: 8 });
function paint(src, face) {
  const c = $('#arcv'); if (c.width !== src.width || c.height !== src.height) { c.width = src.width; c.height = src.height; }
  c.getContext('2d').drawImage(src, 0, 0);
  if (!photo && looks++ % 6) return; // reading pixels back is slow, and rooms change slowly
  const x = tiny.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, 8, 8);
  // the glasses take on the room: how bright it is, its colour, and which side the light comes from
  const d = x.getImageData(0, 0, 8, 8).data, c3 = [0, 0, 0]; let s = 0, lr = 0;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2]; s += v; lr += v * ((i / 4) % 8 < 4 ? -1 : 1); for (let q = 0; q < 3; q++) c3[q] += d[i + q]; }
  lit += (THREE.MathUtils.clamp(s / 192 / 125, .35, 1.1) - lit) * (photo ? 1 : .5);
  // the cheeks tell where the light comes from better than the background does
  if (face) { const at = i => { const p = face[i], q = (Math.min(7, Math.max(0, p.y * 8 | 0)) * 8 + Math.min(7, Math.max(0, p.x * 8 | 0))) * 4; return d[q] + d[q + 1] + d[q + 2]; }, l = at(50), g = at(280); lr = (g - l) / (g + l + 1) * s; }
  side += (THREE.MathUtils.clamp(lr / (s || 1) * 4, -1, 1) - side) * (photo ? 1 : .4);
  const m = s / 3 || 1, tone = q => THREE.MathUtils.clamp(1 + (c3[q] / m - 1) * .55, .45, 1.5), cc = api.cast.value;
  cc.r += (tone(0) - cc.r) * .3; cc.g += (tone(1) - cc.g) * .3; cc.b += (tone(2) - cc.b) * .3;
}

// A new camera picture: measure the face on it, then show that picture and the glasses together. The page never shows one without the other.
function onFrame() {
  if (!stream || !video.requestVideoFrameCallback) return;
  const mine = session; video.requestVideoFrameCallback(() => { if (mine === session) { look(); onFrame(); } });
}
function look() {
  if (!stream || busy || video.readyState < 2 || !video.videoWidth || video.currentTime === clock) return;
  clock = video.currentTime;
  const k = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight)), w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k);
  if (grab.width !== w || grab.height !== h) { grab.width = w; grab.height = h; const q = Math.min(1, 640 / Math.max(w, h)); small.width = Math.round(w * q); small.height = Math.round(h * q); }
  grab.getContext('2d').drawImage(video, 0, 0, w, h);
  if (!tracker) { paint(grab); return draw(); }
  small.getContext('2d').drawImage(grab, 0, 0, small.width, small.height); // the tracker needs no more than this, and is quicker for it
  busy = true; const mine = session; tracker.send({ image: small }).catch(() => {}).finally(() => { if (mine === session) busy = false; });
}
// Called every animation frame.
export function tick() { if (!video?.requestVideoFrameCallback) look(); if (photo || performance.now() - drawn > 90) draw(); }
function draw() {
  drawn = performance.now();
  const src = photo || grab, W = api.W(), H = api.H(), k = (photo ? Math.min : Math.max)(W / src.width, H / src.height) || 1, w = src.width * k, h = src.height * k;
  cam.aspect = w / h; cam.setViewOffset(w, h, (w - W) / 2, (h - H) / 2, W, H);
  $('#arcv').style.objectFit = photo ? 'contain' : 'cover';
  api.sharp(Math.min(api.max(), Math.max(.75, 1.35 / k))); // as sharp as the camera picture, not sharper
  const r = api.renderer, u = finish.material.uniforms; r.getDrawingBufferSize(was); if (sheer.width !== was.x || sheer.height !== was.y) sheer.setSize(was.x, was.y);
  u.s.value = photo ? 0 : Math.random(); u.g.value = .012 + .03 * (1 - Math.min(1, lit));
  api.key.intensity = .95 * lit; api.scene.environmentIntensity = lit;
  r.setRenderTarget(sheer); r.clear(); r.render(api.scene, cam); r.setRenderTarget(null); r.render(finish, full); api.scene.environmentIntensity = 1;
}

const V = (a, i, n) => a[i * 5 + n]; // metric face mesh: x y z u v, in centimetres
function result(r) {
  if (!ar.on) return;
  if (!photo) paint(grab, r.multiFaceLandmarks?.[0]);
  seat(r); draw();
}
function seat(r) {
  const g = r.multiFaceGeometry?.[0];
  if (!g) { if (ar.face && ++seen > 8) { ar.face = head.visible = false; if (!photo) say('Look at the camera'); } return; }
  const a = g.getMesh().getVertexBufferList(), n = a.length / 5, geo = mesh.geometry;
  if (!geo.index) { geo.setIndex([...g.getMesh().getIndexBufferList()]); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); }
  const p = geo.attributes.position;
  for (let i = 0; i < n; i++) p.setXYZ(i, V(a, i, 0), V(a, i, 1), V(a, i, 2) - .25);
  p.needsUpdate = true; geo.computeVertexNormals();

  // seat them: lenses level with the eyes, bridge on the nose, as wide as this face
  const eye = (V(a, 33, 1) + V(a, 133, 1) + V(a, 263, 1) + V(a, 362, 1)) / 4, wide = V(a, 356, 0) - V(a, 127, 0);
  M.fromArray(g.getPoseTransformMatrix().getPackedDataList()).decompose(P, Q, S);
  const fresh = !ar.face || photo || !fPos;
  if (fresh) { fPos = new Steady(.09); fDeep = new Steady(.8); fRot = new Steady(.011); fFit = new Steady(3, .03); }
  // The glasses hang on the bridge of the nose. Its place on screen is followed almost exactly; how far and which way the head is
  // turned, which the tracker is less sure of, are smoothed around that point, so they can never pull the glasses off the nose.
  A.set(0, 0, 0); for (const i of BRIDGE) A.add(B.set(V(a, i, 0), V(a, i, 1), V(a, i, 2))); A.divideScalar(BRIDGE.length);
  if (!S.lengthSq()) S.copy(one); B.copy(A).applyMatrix4(M);
  const z = Math.max(8, -B.z), before = fresh ? null : fPos.x, [px, py] = fPos.next([B.x / z * 45, B.y / z * 45]), zs = Math.exp(fDeep.next([Math.log(z) * 45])[0] / 45);
  if (!fresh && fRot.x[0] * Q.x + fRot.x[1] * Q.y + fRot.x[2] * Q.z + fRot.x[3] * Q.w < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
  head.quaternion.set(...fRot.next([Q.x, Q.y, Q.z, Q.w])).normalize(); head.scale.copy(S);
  head.position.set(px / 45 * zs, py / 45 * zs, -zs).sub(B.copy(A).multiply(S).applyQuaternion(head.quaternion));
  // how far they moved across the picture while the shutter was open
  const half2 = 2 * 45 * Math.tan(63 / 2 * Math.PI / 180), v = cam.view;
  if (before && v) drift.set((px - before[0]) / half2 / cam.aspect * v.fullWidth / v.width, (py - before[1]) / half2 * v.fullHeight / v.height).multiplyScalar(.4).clampLength(0, .03); else drift.set(0, 0);
  // On photos of the real frame it spans 1.07 of the face as the camera sees it. Up close the frame looks bigger than the
  // temples behind it, so allow for that; then the arms open just enough to pass the sides of the head.
  // The fit itself hardly changes, so talking or blinking does not move the glasses.
  const D = Math.max(12, -head.position.z), raw = THREE.MathUtils.clamp(wide * 1.07 / 14.36 * (D - V(a, 168, 2)) / (D - (V(a, 127, 2) + V(a, 356, 2)) / 2), .68, 1.2);
  const [size, level, deep, half] = fFit.next([raw, eye - A.y, Math.max(V(a, 6, 2), V(a, 168, 2)) - A.z, wide / 2]);
  api.pose(-THREE.MathUtils.clamp((half + .15 - 6.92 * size) / (8 * size), .02, .3) / 1.53);
  wear.position.set(A.x, A.y + level - .5 * size, A.z + deep + .3); wear.scale.setScalar(size); wear.rotation.x = -.05; skull.scale.set(half * .98, 10.5, 9);
  api.key.target.position.copy(head.position); api.key.position.set(head.position.x + side * 7, head.position.y + 9, head.position.z + 20);
  seen = 0; if (!ar.face) say(''); ar.face = head.visible = true;
}

let shot;
function snap() {
  const a = $('#arcv'), k = Math.min(2, devicePixelRatio || 1), W = api.W(), H = api.H(), c = document.createElement('canvas');
  c.width = W * k; c.height = H * k; const x = c.getContext('2d'); x.fillStyle = '#050506'; x.fillRect(0, 0, c.width, c.height);
  if (ar.mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
  const s = (photo ? Math.min : Math.max)(c.width / a.width, c.height / a.height), w = a.width * s, h = a.height * s;
  x.drawImage(a, (c.width - w) / 2, (c.height - h) / 2, w, h);
  draw(); x.drawImage($('#gl'), 0, 0, c.width, c.height);
  c.toBlob(b => { shot = b; const i = $('#arimg'); URL.revokeObjectURL(i.src); i.src = URL.createObjectURL(b); $('#arshot').hidden = false; $('#arsave').focus(); }, 'image/jpeg', .92);
}
async function save() {
  const name = 'mafy-try-on.jpg', b = $('#arsave');
  try {
    const d = window.claude ? await window.claude.use('downloads') : null, f = new File([shot], name, { type: 'image/jpeg' });
    if (d) await d.save({ filename: name, data: shot });
    else if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
    else Object.assign(document.createElement('a'), { href: $('#arimg').src, download: name }).click();
  } catch (e) { if (e.name !== 'AbortError') { b.textContent = 'Hold the photo to save it'; setTimeout(() => b.textContent = 'Save photo', 4000); } }
}
