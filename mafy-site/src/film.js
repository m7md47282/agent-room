// The opening is shot like a product film: this gives it a camera's focus, glow, falling light and grain, over a lit backdrop.
import * as THREE from 'three';
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
const vert = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, transparent: true, ...more });
const half = n => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...n });
const shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }), glow = [half(), half()];
const u = {
  t: { value: shot.texture }, z: { value: shot.depthTexture }, b: { value: glow[0].texture }, res: { value: new THREE.Vector2() }, clip: { value: new THREE.Vector2() },
  focus: { value: 10 }, blur: { value: 0 }, expo: { value: 1 }, grade: { value: 1 }, hand: { value: 0 }, seed: { value: 0 },
  bgA: { value: new THREE.Vector3() }, bgB: { value: new THREE.Vector3() }, edge: { value: new THREE.Vector4() }, spot: { value: new THREE.Vector2(.5, .5) },
};
const lens = pass(u, `varying vec2 v; uniform sampler2D t,z,b; uniform vec2 res,clip,spot; uniform vec3 bgA,bgB; uniform vec4 edge; uniform float focus,blur,expo,grade,hand,seed;
float far(vec2 p){ float d=texture2D(z,p).r; return d>=.99999?1e4:clip.x*clip.y/(clip.y-d*(clip.y-clip.x)); }
float soft(float d){ return min(1.,abs(1.-focus/d)*blur); }
float noise(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  float R=.024*res.y, dc=far(v), cc=soft(dc); vec4 c=texture2D(t,v); float W=1.;
  if(blur>.001) for(int i=1;i<44;i++){ float r=sqrt(float(i)/44.), a=float(i)*2.39996+noise(gl_FragCoord.xy)*.7; vec2 p=v+vec2(cos(a),sin(a))*r*R/res; float d=far(p), s=soft(d); if(d>dc+.4) s=min(s,cc);
    float w=smoothstep(r-.12,r+.04,s); vec4 q=texture2D(t,p); q.rgb=min(q.rgb,vec3(14.)); c+=q*w; W+=w; }
  c/=W;
  vec4 page=vec4(0.); if(c.a>.0015) page=vec4(linearToOutputTexel(vec4(toneMapping(c.rgb/c.a),1.)).rgb*c.a,c.a);
  // the backdrop: paper with a pool of light on it, the next colour arriving behind a soft slanted edge
  float e=smoothstep(edge.x-edge.y,edge.x+edge.y,gl_FragCoord.x+gl_FragCoord.y*edge.z);
  vec3 bg=mix(bgA,bgB,edge.w>.5?e:0.); vec2 s=vec2(v.x,1.-v.y); float w=length((s-vec2(.46,.34))/vec2(.75,.6)), k=length((s-vec2(.5,.38))/vec2(1.2,1.));
  bg=mix(bg,vec3(0.),.141*clamp((k-.55)/.45,0.,1.)); bg=mix(bg,vec3(1.),.18*clamp(1.-w/.7,0.,1.));
  vec2 q=(v-spot)*vec2(res.x/res.y,1.); float pool=exp(-dot(q,q)*2.6);
  bg=mix(bg,pow(bg,vec3(1.55))*(.16+1.02*pool),grade);
  bg+=edge.w*e*(1.-e)*.35*grade*bg;
  vec3 o=bg*expo*(1.-page.a)+page.rgb*mix(1.,expo,grade);
  vec3 g=texture2D(b,v).rgb; g=g/(1.+g)*.75*grade*expo; o=1.-(1.-clamp(o,0.,1.))*(1.-g);
  float n=noise(gl_FragCoord.xy+seed*61.)+noise(gl_FragCoord.yx*1.3+seed*17.)-1.; o+=n*mix(.004,.02,grade);
  gl_FragColor=mix(vec4(clamp(o,0.,1.),1.),page,hand); }`);
const pick = pass({ t: { value: shot.texture } }, 'varying vec2 v;uniform sampler2D t;void main(){vec3 c=min(texture2D(t,v).rgb,vec3(12.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.1,3.,l)*.35,1.);}', { toneMapped: false });
const smear = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=vec3(0.);float w=0.;for(int i=-14;i<=14;i++){float x=float(i)/14.,g=exp(-x*x*3.5);c+=texture2D(t,v+d*x).rgb*g;w+=g;}gl_FragColor=vec4(c/w,1.);}', { toneMapped: false });
const run = (r, m, to) => { quad.material = m; r.setRenderTarget(to); r.render(quad, flat); };

// o: { focus, blur, expo, grade, hand, bgA, bgB, edge, spot }
export function film(r, scene, cam, o) {
  r.getDrawingBufferSize(u.res.value); const { x, y } = u.res.value;
  if (shot.width !== x || shot.height !== y) { shot.setSize(x, y); glow.forEach(g => g.setSize(Math.ceil(x / 6), Math.ceil(y / 6))); }
  for (const k in o) typeof o[k] === 'number' ? u[k].value = o[k] : u[k].value.copy(o[k]);
  u.clip.value.set(cam.near, cam.far); u.seed.value = Math.random();
  r.setRenderTarget(shot); r.clear(); r.render(scene, cam);
  run(r, pick, glow[0]); for (const s of [.02, .06]) { smear.uniforms.t.value = glow[0].texture; smear.uniforms.d.value.set(s * y / x * 1.6, 0); run(r, smear, glow[1]); smear.uniforms.t.value = glow[1].texture; smear.uniforms.d.value.set(0, s * .7); run(r, smear, glow[0]); }
  run(r, lens, null);
}
export function strike() { shot.dispose(); shot.depthTexture.dispose(); glow.forEach(g => g.dispose()); }
