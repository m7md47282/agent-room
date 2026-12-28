// A camera lens for the finished picture: what the camera is aimed at stays sharp, what lies nearer or farther goes soft.
import * as THREE from 'three';
const shot = new THREE.WebGLRenderTarget(4, 4, { samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
shot.isXRRenderTarget = true; shot.texture.colorSpace = THREE.SRGBColorSpace; shot.texture.internalFormat = 'RGBA8'; // drawn exactly as the screen would be: tone-mapped, in screen colours
const u = { t: { value: shot.texture }, z: { value: shot.depthTexture }, res: { value: new THREE.Vector2() }, clip: { value: new THREE.Vector2() }, focus: { value: 10 }, blur: { value: 0 } };
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 v; uniform sampler2D t,z; uniform vec2 res,clip; uniform float focus,blur;
    float far(vec2 p){ float d=texture2D(z,p).r; return d>=.99999?1e4:clip.x*clip.y/(clip.y-d*(clip.y-clip.x)); }
    float soft(float d){ return min(1.,abs(1.-focus/d)*blur); }
    float noise(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void main(){ float R=.017*res.y, dc=far(v), cc=soft(dc); vec4 c=texture2D(t,v); float W=1.;
      for(int i=1;i<56;i++){ float r=sqrt(float(i)/56.), a=float(i)*2.39996+noise(gl_FragCoord.xy)*6.283; vec2 p=v+vec2(cos(a),sin(a))*r*R/res; float d=far(p), s=soft(d);
        if(d>dc+.4) s=min(s,cc); // what is behind a sharp edge never spills over it
        float w=smoothstep(r-.12,r+.04,s); c+=texture2D(t,p)*w; W+=w; }
      c/=W; vec2 o=1./res; vec4 n=(texture2D(t,v+vec2(o.x,0.))+texture2D(t,v-vec2(o.x,0.))+texture2D(t,v+vec2(0.,o.y))+texture2D(t,v-vec2(0.,o.y)))*.25;
      gl_FragColor=c+(texture2D(t,v)-n)*.3*(1.-smoothstep(0.,.2,cc)); }` }));
quad.frustumCulled = false; const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export function focused(r, scene, cam, focus, blur) {
  r.getDrawingBufferSize(u.res.value); const { x, y } = u.res.value; if (shot.width !== x || shot.height !== y) shot.setSize(x, y);
  u.clip.value.set(cam.near, cam.far); u.focus.value = focus; u.blur.value = blur;
  r.setRenderTarget(shot); r.clear(); r.render(scene, cam); r.setRenderTarget(null); r.render(quad, flat);
}
