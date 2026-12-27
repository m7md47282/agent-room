// What you see through the lenses. The words on the page are HTML, which 3D glass cannot bend, so a copy of each word is kept as a
// picture, the shadows behind are drawn aside, and the lens shader looks both up along the bent ray.
import * as THREE from 'three';
const word = () => ({ value: new THREE.Vector4() });
export const glass = {
  u_ref: { value: 0 }, u_res: { value: new THREE.Vector2(1, 1) }, u_back: { value: null }, u_near: { value: null }, u_bg: { value: new THREE.Vector3() }, u_paper: { value: 1 },
  u_w1: { value: null }, u_w2: { value: null }, u_r1: word(), u_r2: word(), u_c1: word(), u_c2: word(), // rectangle on screen; colour and strength
};
export const GLASS_HEAD = `varying vec4 vBent; uniform float u_ref,u_paper; uniform vec2 u_res; uniform sampler2D u_back,u_near,u_w1,u_w2; uniform vec3 u_bg; uniform vec4 u_r1,u_r2,u_c1,u_c2;
#ifdef TONE_MAPPING
float ink(sampler2D t,vec4 r,vec2 p){ vec2 q=(p-r.xy)/r.zw+.5; return q.x<0.||q.x>1.||q.y<0.||q.y>1.?0.:texture2D(t,q).a; }
vec3 behind(vec2 p){
  vec2 s=vec2(p.x,1.-p.y); float w=length((s-vec2(.46,.34))/vec2(.75,.6)), k=length((s-vec2(.5,.38))/vec2(1.2,1.));
  vec3 c=mix(u_bg,vec3(0.),.141*u_paper*clamp((k-.55)/.45,0.,1.)); c=mix(c,vec3(1.),.18*u_paper*clamp(1.-w/.7,0.,1.));
  c=mix(c,u_c1.rgb,u_c1.a*ink(u_w1,u_r1,p)); c=mix(c,u_c2.rgb,u_c2.a*ink(u_w2,u_r2,p));
  vec4 b=texture2D(u_back,p); if(b.a>.002) c=mix(c,linearToOutputTexel(vec4(toneMapping(b.rgb/b.a),1.)).rgb,b.a);
  return c; }
#endif`;
// A lens for short sight: things look a little smaller, more so towards the rim, where the colours begin to part.
export const GLASS_LAST = `
#ifdef TONE_MAPPING
if(u_ref>.001){ vec2 p=gl_FragCoord.xy/u_res, out_=vBent.xy/vBent.w*.5+.5-p; float r=vB.y, k=u_ref*(.1+.07*r*r+.22*pow(r,14.)), split=.055*r*r*r;
  vec3 c=vec3(behind(p+out_*k*(1.-split)).r,behind(p+out_*k).g,behind(p+out_*k*(1.+split)).b);
  c*=mix(vec3(1.),vec3(.965,.985,.975),u_ref)*(1.-u_ref*.16*pow(r,22.));
  float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
  // the frame, nose pads and arms are right by the lens, so they are seen through it unbent: leave what is already drawn there
  float m=1.-texture2D(u_near,p).a, a=gl_FragColor.a, A=mix(a,1.,m);
  gl_FragColor=vec4((gl_FragColor.rgb*a+c*(1.-a)*m)/max(A,1e-3)+n/200.,A); }
#endif`;

// Copies a word off the page, letter by letter, exactly where the browser put each one.
export function lift(el, slot) {
  const box = el.getBoundingClientRect(); if (!box.width || !el.offsetWidth) return;
  const z = box.width / el.offsetWidth, cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), gap = parseFloat(cs.letterSpacing) || 0, pad = fs * .3;
  const w = el.offsetWidth + pad * 2, h = el.offsetHeight + pad * 2, q = Math.min(devicePixelRatio || 1, 2, 2048 / w), c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = Math.ceil(w * q); c.height = Math.ceil(h * q); x.scale(q, q); x.font = `${cs.fontWeight} expanded ${fs}px "Mona Sans Variable"`; x.textBaseline = 'alphabetic';
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let t; t = walk.nextNode();) for (let i = 0; i < t.length; i++) {
    if (!t.data[i].trim()) continue; range.setStart(t, i); range.setEnd(t, i + 1);
    const b = range.getBoundingClientRect(), m = x.measureText(t.data[i]);
    x.save(); x.translate((b.left - box.left) / z + pad, (b.top - box.top) / z + pad + m.fontBoundingBoxAscent); x.scale((b.width / z - gap) / m.width, 1); x.fillText(t.data[i], 0, 0); x.restore();
  }
  const u = glass['u_w' + slot]; u.value?.dispose(); u.value = new THREE.CanvasTexture(c); u.value.anisotropy = 4; el.lifted = [w, h];
}
