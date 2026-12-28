// What you see through the lenses: the room behind, words and shadows, drawn aside and looked up along the bent ray.
import * as THREE from 'three';
export const glass = {
  u_ref: { value: 0 }, u_res: { value: new THREE.Vector2(1, 1) }, u_back: { value: null }, u_near: { value: null }, u_bg: { value: new THREE.Vector3() },
};
export const GLASS_HEAD = `varying vec4 vBent; uniform float u_ref; uniform vec2 u_res; uniform sampler2D u_back,u_near; uniform vec3 u_bg;
#ifdef TONE_MAPPING
vec3 behind(vec2 p){
  vec2 s=vec2(p.x,1.-p.y); float w=length((s-vec2(.46,.34))/vec2(.75,.6)), k=length((s-vec2(.5,.38))/vec2(1.2,1.));
  vec3 c=mix(u_bg,vec3(0.),.141*clamp((k-.55)/.45,0.,1.)); c=mix(c,vec3(1.),.18*clamp(1.-w/.7,0.,1.));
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
  vec2 o=.7/u_res; float m=1.-(texture2D(u_near,p).a*2.+texture2D(u_near,p+o).a+texture2D(u_near,p-o).a+texture2D(u_near,p+vec2(o.x,-o.y)).a+texture2D(u_near,p-vec2(o.x,-o.y)).a)/6., a=gl_FragColor.a, A=mix(a,1.,m);
  gl_FragColor=vec4((gl_FragColor.rgb*a+c*(1.-a)*m)/max(A,1e-3)+n/200.,A); }
#endif`;
