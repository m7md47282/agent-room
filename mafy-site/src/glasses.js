// The glasses. The shape comes ready-made from sculpt.mjs; this file gives it acetate, lenses, metal and light.
import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { CX, HINGE as H, bend, eyeShape, field, path, rimShape } from './shape.js';
import model from './model.bin.js';

const HINGE = new THREE.Vector3(...H), EYE = eyeShape(160), flat = field(EYE);

// Outline of the right half, drawn by the intro: [silhouette from bridge top round to bridge bottom, lens edge]
export function outline() {
  const R = rimShape(420).filter(([x]) => x > .02).sort((a, b) => Math.atan2(b[1] - .6, b[0] - 3.4) - Math.atan2(a[1] - .6, a[0] - 3.4));
  const k = R.reduce((m, p, i) => p[0] < .1 && p[1] > 1.2 && (m < 0 || p[0] < R[m][0]) ? i : m, -1), out = [...R.slice(k), ...R.slice(0, k)];
  return [out, EYE].map(l => l.map(([x, y]) => [x, y, bend(x) + .16]));
}

function unpack({ n, i, v, t }, flip, depth) {
  const raw = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)), vb = new Uint8Array(n * 16), ib = new Uint8Array(i * 4);
  MeshoptDecoder.decodeVertexBuffer(vb, n, 16, raw(v)); MeshoptDecoder.decodeIndexBuffer(ib, i, 4, raw(t));
  const s = new Int16Array(vb.buffer), I = new Uint32Array(ib.buffer), P = new Float32Array(n * 3), N = new Float32Array(n * 3), D = new Float32Array(n), B = new Float32Array(n * 2), f = flip ? -1 : 1;
  for (let k = 0; k < n; k++) {
    for (let c = 0; c < 3; c++) { P[k * 3 + c] = s[k * 8 + c] / 32767 * 16 * (c ? 1 : f); N[k * 3 + c] = s[k * 8 + 3 + c] / 32767 * (c ? 1 : f); }
    B[k * 2] = vb[k * 16 + 12] / 255; B[k * 2 + 1] = vb[k * 16 + 13] / 255; D[k] = depth ? depth - P[k * 3 + 2] : Math.abs(P[k * 3]);
  }
  if (flip) for (let k = 0; k < i; k += 3) [I[k], I[k + 1]] = [I[k + 1], I[k]];
  return geo(P, I, D, B, N);
}
function geo(P, I, D, B, N) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 2));
  g.setIndex(I instanceof Uint32Array ? new THREE.BufferAttribute(I, 1) : I);
  N ? g.setAttribute('normal', new THREE.BufferAttribute(N, 3)) : g.computeVertexNormals();
  return g;
}
function lensGeometry(side) { // a slice of a sphere, like a real base-4 lens
  const R = 28, n = EYE.length, P = [], B = [], I = [], D = [];
  for (let r = 0; r <= R; r++) for (let i = 0; i < n; i++) {
    const k = (r / R) ** .7 * 1.03, x = CX + (EYE[i][0] - CX) * k, y = EYE[i][1] * k;
    P.push(side * x, y, bend(x) + .1 - y * y / 34); D.push(x); B.push(THREE.MathUtils.smoothstep(1.02 - k, 0, .055), Math.min(1, k));
  }
  for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) {
    const a = r * n + i, b = r * n + (i + 1) % n, c = a + n, d = b + n;
    side > 0 ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c);
  }
  return geo(P, I, D, B);
}
function coreGeometry(side) { // the steel wire inside each arm, seen through clear acetate
  const P = [], I = [], n = 60;
  for (let i = 0; i <= n; i++) { const s = .25 + i / n * 11.6, p = path(s), h = .07 - .03 * i / n; for (const [x, y] of [[.022, h], [-.022, h], [-.022, -h], [.022, -h]]) P.push(side * p[0] + x, p[1] + y, p[2]); }
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const a = i * 4 + c, b = i * 4 + (c + 1) % 4; I.push(a, b, a + 4, b, b + 4, a + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// While `on` is 1 the colour change follows a vertical edge crossing the screen (in pixels) instead.
export const sweep = { on: { value: 0 }, x: { value: 0 }, soft: { value: 1 }, slant: { value: 0 } };
export const cast = { value: new THREE.Color(1, 1, 1) }; // colour of the light in the room, used by the try-on
import { glass, GLASS_HEAD, GLASS_LAST } from './glass.js';
export const fade = { value: 0 }; // 1 in the try-on: the arms melt into the hair behind the ears
// The studio's softboxes: [width, height, power, position]. The room's light is built from them, and polished surfaces
// mirror them exactly, edge for edge, however close the camera comes.
export const BOXES = [[24, 11, 9, [-3, 19, 7]], [4.5, 26, 11, [-19, 4, 9]], [3, 26, 8, [18, 3, 5]]];
export const lamps = { value: 1 };
const BOX_GLSL = 'vec3 lampsIn(vec3 r,float rough){ vec3 c=vec3(0.); float f=.22+rough*9.;' + BOXES.map(([w, h, power, pos]) => {
  const P = new THREE.Vector3(...pos), z = P.clone().negate().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), v = a => `vec3(${a.x.toFixed(5)},${a.y.toFixed(5)},${a.z.toFixed(5)})`;
  return `{ float dn=dot(r,${v(z.clone().negate())}); if(dn>.02){ vec3 h=r*(${P.length().toFixed(4)}/dn)-${v(P)}; vec2 q=vec2(dot(h,${v(x)}),dot(h,${v(y)})), s=vec2(${(w / 2).toFixed(2)},${(h / 2).toFixed(2)});
    vec2 e=smoothstep(vec2(0.),vec2(f),s-abs(q)); c+=vec3(1.,.985,.96)*${power.toFixed(1)}*(.6+.6*(q.y/s.y*.5+.5))*(1.-.16*dot(q/s,q/s))*e.x*e.y; } }`; }).join('') + ' return c; }';
export const windowLight = { value: 1 }; // a tall studio window, reflected by lenses and polish as you move round

// Acetate / lens material whose colour floods outward from the bridge.
function dyed(opts, lens) {
  const col = () => ({ value: new THREE.Color() }), u = { a: col(), b: col(), a2: col(), b2: col(), oa: { value: 1 }, ob: { value: 1 }, p: { value: 1 } };
  const m = new THREE.MeshPhysicalMaterial({ transparent: true, side: lens ? THREE.DoubleSide : THREE.FrontSide, ...opts });
  m.onBeforeCompile = s => {
    for (const k in u) s.uniforms['u_' + k] = u[k]; s.uniforms.u_on = sweep.on; s.uniforms.u_x = sweep.x; s.uniforms.u_soft = sweep.soft; s.uniforms.u_slant = sweep.slant; s.uniforms.u_win = windowLight; s.uniforms.u_cast = cast; s.uniforms.u_fade = fade; s.uniforms.u_lamps = lamps;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aD; attribute vec2 aB; varying float vD; varying vec2 vB; varying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=aD; vB=aB; vO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vD; varying vec2 vB; varying vec3 vO;
      uniform vec3 u_a,u_b,u_a2,u_b2; uniform vec3 u_cast; uniform float u_fade,u_soft,u_slant; uniform float u_win,u_oa,u_ob,u_p,u_on,u_x;
      float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
      uniform float u_lamps; ${BOX_GLSL}`)
      .replace('#include <color_fragment>', `
        float n1=n3(vO*1.25+3.), nn=n1*.62+n3(vO*2.9)*.27+n3(vO*7.)*.11;
        float e=smoothstep(0.,1.1,u_p*24.-vD-nn*1.4);
        if(u_on>.5) e=smoothstep(u_x-u_soft,u_x+u_soft,gl_FragCoord.x+gl_FragCoord.y*u_slant);
        float sp=smoothstep(.36,.58,nn)*(.82+.18*n3(vO*5.));
        diffuseColor.rgb=mix(mix(u_a,u_a2,sp),mix(u_b,u_b2,sp),e);
        diffuseColor.a=mix(u_oa,u_ob,e);
        ${lens ? 'diffuseColor.a=mix(.34,diffuseColor.a,vB.x);'
          : `diffuseColor.rgb*=.965+.07*n3(vO*vec3(.9,2.2,1.6)+9.);
          { float px=length(fwidth(vO)), near=smoothstep(.014,.004,px); // seen only from very close: a few motes of dust, and the faint grain of cast acetate
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.85,.82),smoothstep(.955,.985,n3(vO*70.))*.3*near);
            diffuseColor.rgb*=1.+(n3(vO*vec3(26.,9.,26.))-.5)*.05*near; }`}`)
      .replace('#include <aomap_fragment>', lens ? `
        reflectedLight.indirectDiffuse*=.3+.7*vB.x; reflectedLight.indirectSpecular*=.35+.65*vB.x;
        { vec3 wr=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix); float wx=wr.x/max(.2,wr.z)+wr.y*.55;
          float w=smoothstep(.02,.1,wx)*smoothstep(.62,.5,wx)*(1.-.8*smoothstep(.27,.285,wx)*smoothstep(.325,.31,wx))*smoothstep(.1,.5,wr.z)*smoothstep(-.6,.25,wr.y);
          reflectedLight.indirectSpecular+=u_win*w*vec3(1.,.99,.97)*.1*vB.x;
          // the anti-glare coating sends back a faint green ghost of each lamp
          reflectedLight.indirectSpecular+=lampsIn(wr,.012)*vec3(.3,1.,.55)*.0075*u_lamps*vB.x; }` : `
        float ao=vB.x, nv=saturate(min(dot(normal,normalize(vViewPosition)),dot(clearcoatNormal,normalize(vViewPosition)))), so=saturate(pow(nv+ao,2.)-1.+ao);
        so*=smoothstep(-.04,.28,nv); // the last sliver before the outline is thinner than a pixel: a full mirror there only sparkles
        // the lamp is close, so its light fades across the frame
        float fall=clamp(.84+.75*vViewPosition.x/vViewPosition.z+.035*vO.y,.55,1.08); reflectedLight.directDiffuse*=fall; reflectedLight.indirectDiffuse*=fall;
        reflectedLight.indirectDiffuse*=ao*ao*.75+ao*.25; reflectedLight.directDiffuse*=.55+.45*ao; // corners and the inside of the rim keep less light
        clearcoatSpecularIndirect*=so;
        { float L=dot(clearcoatSpecularIndirect,vec3(.333)), top=mix(9.,.8,smoothstep(.3,1.,u_win))*so; if(!(L<top)) clearcoatSpecularIndirect=vec3(top*step(0.,L)); } // slivers of the lamp itself, a pixel wide, only sparkle
        { vec3 wr=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix); float wx=wr.x/max(.2,wr.z)+wr.y*.55;
          float w=smoothstep(.02,.1,wx)*smoothstep(.62,.5,wx)*(1.-.8*smoothstep(.27,.285,wx)*smoothstep(.325,.31,wx))*smoothstep(.1,.5,wr.z)*smoothstep(-.6,.25,wr.y);
          clearcoatSpecularIndirect+=u_win*w*vec3(1.,.99,.97)*.17*so; }
        // the lamps themselves, mirrored in the polish
        { vec3 vd=normalize(vViewPosition); float nc=saturate(dot(clearcoatNormal,vd)), F=.04+.96*pow(1.-nc,5.);
          clearcoatSpecularIndirect=clearcoatSpecularIndirect*mix(1.,.45,u_lamps)+lampsIn(inverseTransformDirection(reflect(-vd,clearcoatNormal),viewMatrix),material.clearcoatRoughness)*F*so*u_lamps*smoothstep(.0,.3,nc); }
        // light that enters behind and comes out here, deeper in colour the more acetate it crosses
        vec3 thru=pow(max(diffuseColor.rgb,vec3(.004)),vec3(.5+vB.y*1.5))*exp(-vB.y*1.6);
        reflectedLight.indirectDiffuse+=getIBLIrradiance(-normal)*RECIPROCAL_PI*thru*(.3+.7*ao)*.4;
        // clear acetate gathers its tint at the edges, like the rim of a glass
        float clear=1.-diffuseColor.a, rim=pow(1.-nv,1.7);
        reflectedLight.indirectDiffuse*=mix(vec3(1.),diffuseColor.rgb*diffuseColor.rgb*.42,rim*clear*1.3); reflectedLight.directDiffuse*=1.-rim*clear;
        diffuseColor.a=mix(diffuseColor.a,max(diffuseColor.a,.78),rim);`)
      // highlights stay solid even where the material is see-through
      .replace('#include <opaque_fragment>', lens ? `
        // clear glass: almost nothing, plus a reflection laid over it, cooled by the anti-glare coating
        { vec3 sp=min(totalSpecular,vec3(6.))*vec3(.8,1.,.9)*smoothstep(.02,.2,abs(dot(normal,normalize(vViewPosition)))); float L=max(max(sp.r,sp.g),max(sp.b,1e-4)), veil=min(.85,pow(L,.62)*.8), a=1.-(1.-diffuseColor.a)*(1.-veil);
          outgoingLight=mix(totalDiffuse,sp/L*min(1.,.55+L),veil/max(a,1e-3))*u_cast; diffuseColor.a=a; }
        #include <opaque_fragment>` : `diffuseColor.a=clamp(diffuseColor.a+dot(clearcoatSpecularDirect+clearcoatSpecularIndirect,vec3(.33))*.9,0.,1.);
        outgoingLight=min(outgoingLight,vec3(3.))*u_cast; diffuseColor.a*=1.-u_fade*smoothstep(-6.5,-9.5,vO.z);
        #include <opaque_fragment>`);
  };
  if (!lens) { const base = m.onBeforeCompile; m.onBeforeCompile = s => { base(s);
    // hand polish: the shine is never perfectly flat, and never evenly clean
    s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
      { vec3 q=vO*1.7; float e0=n3(q); vec3 g=vec3(n3(q+vec3(.15,0,0)),n3(q+vec3(0,.15,0)),n3(q+vec3(0,0,.15)))-e0; clearcoatNormal=normalize(clearcoatNormal-normalMatrix*g*.035);
        // up close: hairlines left by the polishing wheel, seen only where a highlight crosses them
        float px=length(fwidth(vO)), fine=smoothstep(.02,.006,px);
        if(fine>0.){ vec3 a1=vec3(.94,.3,.17), a2=vec3(-.34,.9,.27), s1=vec3(dot(vO,a1)*64.,dot(vO,a2)*2.2,vO.z*2.2), s2=vec3(dot(vO,a2)*52.,dot(vO,a1)*1.8,vO.z*1.8+7.);
          float d1=n3(s1+vec3(.6,0.,0.))-n3(s1), d2=n3(s2+vec3(.6,0.,0.))-n3(s2);
          clearcoatNormal=normalize(clearcoatNormal-normalMatrix*(a1*d1+a2*d2*.7)*.028*fine);
          vec3 q2=vO*34.; float e2=n3(q2); clearcoatNormal=normalize(clearcoatNormal-normalMatrix*(vec3(n3(q2+vec3(.3,0,0)),n3(q2+vec3(0,.3,0)),n3(q2+vec3(0,0,.3)))-e2)*.012*fine); } }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoatRoughness=clamp(material.clearcoatRoughness+.05*n3(vO*vec3(3.,5.,3.))-.02,.04,1.);')
      .replace('uniform float u_win', 'uniform mat3 normalMatrix; uniform float u_win'); }; }
  if (lens) { const base = m.onBeforeCompile; m.onBeforeCompile = s => { base(s); Object.assign(s.uniforms, glass);
    // where this point would be if the lens were twice as wide: the direction light is bent
    s.vertexShader = s.vertexShader.replace('varying float vD;', 'varying float vD; varying vec4 vBent;').replace('#include <project_vertex>', `#include <project_vertex>\nvBent=projectionMatrix*modelViewMatrix*vec4(position+vec3(position.x-sign(position.x)*${CX.toFixed(2)},position.y,0.),1.);`);
    // lenses that have been handled: the reflection is a little duller where fingers were
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.roughness=min(1.,material.roughness+.07*smoothstep(.5,.85,n3(vO*vec3(.8,.8,0.)+vec3(sign(vO.x)*3.,1.,0.))));');
    s.fragmentShader = s.fragmentShader.replace('void main() {', GLASS_HEAD + '\nvoid main() {').replace('#include <dithering_fragment>', '#include <dithering_fragment>' + GLASS_LAST); }; }
  // Edge pixels are only partly covered. Read the surface where it really is, not past its edge, or the outline sparkles.
  { const base = m.onBeforeCompile; m.onBeforeCompile = s => { base(s);
    s.vertexShader = '#undef varying\n#define varying centroid out\n' + s.vertexShader; s.fragmentShader = '#undef varying\n#define varying centroid in\n' + s.fragmentShader; }; }
  m.customProgramCacheKey = () => lens ? 'lens' : 'frame';
  m.u = u; return m;
}

export async function geometries() {
  await MeshoptDecoder.ready;
  const lens = [1, -1].map(lensGeometry), set = (f, t) => ({ front: unpack(model[f]), temple: [0, 1].map(k => unpack(model[t], k, 7)), lens });
  return [set('front', 'arm'), set('frontLow', 'armLow')];
}

export class Glasses extends THREE.Group {
  constructor(G, full) {
    super();
    // Polished acetate: colour comes from inside, shine from one clear polished surface.
    const frame = this.frame = dyed({ roughness: .55, specularIntensity: 0, clearcoat: 1, clearcoatRoughness: .05 });
    const lens = this.lens = dyed({ roughness: .015, ior: 1.5, depthWrite: false }, true);
    lens.forceSinglePass = true;
    this.front = new THREE.Mesh(G.front, frame); this.add(this.front);
    this.lenses = G.lens.map(g => { const m = new THREE.Mesh(g, lens); m.renderOrder = 2; this.add(m); return m; });
    this.hinges = [];
    this.temples = [1, -1].map((s, i) => {
      const t = new THREE.Group(); t.add(new THREE.Mesh(G.temple[i], frame));
      if (full) this.metalwork(t, s);
      this.add(t); return t;
    });
    if (full) this.traverse(o => { if (o.isMesh && o.material !== lens) { o.castShadow = o.receiveShadow = true; o.layers.enable(1); } }); if (full) this.lenses.forEach(l => l.layers.enable(2));
    this.pose(0, 0);
  }
  metalwork(arm, s) {
    const steel = new THREE.MeshStandardMaterial({ color: '#cfcac2', metalness: 1, roughness: .24 }), hg = new THREE.Group();
    const add = (g, x, y, z, rx = 0) => { const m = new THREE.Mesh(g, steel); m.position.set(x, y, z); m.rotation.x = rx; hg.add(m); return m; };
    for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(.06, .06, .07, 28), 0, (k - 2) * .077, 0);
    add(new THREE.CylinderGeometry(.04, .04, .02, 20), 0, .2, 0); // screw head
    for (const [k, z] of [[-1, -.32], [1, .1]]) add(new THREE.CapsuleGeometry(.11, k < 0 ? .38 : .08, 6, 20), s * .035, 0, z, Math.PI / 2).scale.x = .28; // leaves
    hg.position.set(s * (HINGE.x - .24), HINGE.y, HINGE.z - .02); this.add(hg); this.hinges.push(hg);
    const core = new THREE.Mesh(coreGeometry(s), steel); core.renderOrder = -1; arm.add(core);
  }
  pose(fold, ex) {
    this.front.position.z = ex * 1.2;
    this.lenses.forEach(l => l.position.z = ex * 4.4);
    [1, -1].forEach((s, i) => {
      const t = this.temples[i];
      t.position.set(s * (HINGE.x + ex * .5), HINGE.y, HINGE.z - fold * (i ? .5 : .12) - ex * 2.6);
      t.rotation.y = s * fold * (i ? 1.5 : 1.56);
      if (this.hinges[i]) this.hinges[i].position.z = HINGE.z - .02 - ex * .9;
    });
  }
  dye(c, instant) {
    for (const [m, col, spot, op] of [[this.frame, c.frame, c.spots || c.frame, c.alpha ?? 1], [this.lens, c.lens || '#dfe8ea', c.lens || '#dfe8ea', c.tint ?? .05]]) {
      const u = m.u;
      if (u.p.value > .5) { u.a.value.copy(u.b.value); u.a2.value.copy(u.b2.value); u.oa.value = u.ob.value; }
      u.b.value.set(col); u.b2.value.set(spot); u.ob.value = op; u.p.value = instant ? 1 : 0;
    }
  }
  set() { for (const m of [this.frame, this.lens]) m.u.p.value = 1; }
  tick(dt) { for (const m of [this.frame, this.lens]) m.u.p.value = Math.min(1, m.u.p.value + dt / 1.15); }
  // How open glasses really stand: on the rims and the tips of the arms. Returns [tilt, height of the floor].
  stance() {
    const low = (g, t, o) => { const p = g.attributes.position, c = Math.cos(t), s = Math.sin(t); let m = 9; for (let i = 0; i < p.count; i += 2) m = Math.min(m, (p.getY(i) + o.y) * c - (p.getZ(i) + o.z) * s); return m; };
    const F = this.front.geometry, T = this.temples[0].children[0].geometry, zero = new THREE.Vector3(); let a = -.25, b = 0;
    for (let k = 0; k < 14; k++) { const t = (a + b) / 2; low(F, t, zero) < low(T, t, HINGE) ? b = t : a = t; }
    return [(a + b) / 2, low(F, (a + b) / 2, zero)];
  }
}

// Soft shadow where the glasses touch the floor: a height map seen from below, blurred twice (tight and wide).
export class Contact extends THREE.Mesh {
  constructor(floor) {
    super(new THREE.PlaneGeometry(30, 34).rotateX(-Math.PI / 2).translate(0, 0, -5));
    const rt = () => new THREE.WebGLRenderTarget(512, 512, { depthBuffer: true });
    this.rt = [rt(), rt(), rt(), rt()]; this.renderOrder = -2; this.position.y = floor - .01;
    this.cam = new THREE.OrthographicCamera(-15, 15, 17, -17, 0, 7); this.cam.position.set(0, floor - .02, -5); this.cam.rotation.x = Math.PI / 2; this.cam.layers.set(1);
    this.depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { lean: { value: 0 } }, vertexShader: 'uniform float lean;varying float d;void main(){vec4 p=modelViewMatrix*vec4(position,1.);d=-p.z;p.xy+=lean*d*vec2(.42,-.62);gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform float lean;varying float d;void main(){if(lean>.5){gl_FragColor=vec4(1.-d*.06,1.-d*.06,0.,1.);return;}float k=clamp(1.-d/3.4,0.,1.);gl_FragColor=vec4(pow(k,14.),pow(k,3.)*.75,0.,1.);}' });
    this.blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec2 s=vec2(0.);float w=0.;for(int i=-12;i<=12;i++){float x=float(i)/12.,g=exp(-x*x*3.);w+=g;s+=g*vec2(texture2D(t,v+d*x*.012).r,texture2D(t,v+d*x*.055).g);}gl_FragColor=vec4(s/w,0.,1.);}' });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur); this.quad.frustumCulled = false; this.k = { value: 0 };
    this.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: this.rt[0].texture }, u: { value: this.rt[2].texture }, l: { value: this.rt[3].texture }, k: this.k },
      vertexShader: 'varying vec2 v;void main(){v=vec2(position.x/30.+.5,(position.z+5.)/34.+.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 v;uniform sampler2D t,u,l;uniform float k;void main(){vec2 s=texture2D(t,v).rg,c=texture2D(u,v).rg;float g=texture2D(l,v).r;float e=smoothstep(0.,.08,v.x)*smoothstep(1.,.92,v.x)*smoothstep(0.,.08,v.y)*smoothstep(1.,.92,v.y);gl_FragColor=vec4(.02,.012,.02,(1.-(1.-s.r*.7)*(1.-s.g*.42)*(1.-mix(c.r,c.g,.55)*.34)*(1.-g*.085))*k*e);}' });
  }
  // Redrawn only when the pose changes. `rig` is the parent of the glasses and of this mesh.
  draw(renderer, scene, rig, key) {
    if (key === this.key) return; this.key = key;
    rig.updateMatrixWorld(true); rig.add(this.cam); this.cam.updateMatrixWorld(true);
    const bg = new THREE.Color(), al = renderer.getClearAlpha(), shadows = renderer.shadowMap.autoUpdate; renderer.getClearColor(bg); renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 1);
    const c = this.blur.uniforms, pass = (from, to, x, y) => { c.t.value = this.rt[from].texture; c.d.value.set(x, y); renderer.setRenderTarget(this.rt[to]); renderer.render(this.quad, this.cam2 ||= new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); };
    // twice: straight down for where it touches, then leaning away from the key light for the shadow it throws
    // a third time for the lenses alone: clear glass still keeps back a little light
    for (const [lean, rt, w, layer] of [[0, 0, 1, 1], [1, 2, .62, 1], [1, 3, .5, 2]]) {
      this.cam.layers.set(layer); this.depth.uniforms.lean.value = lean; scene.overrideMaterial = this.depth; renderer.setRenderTarget(this.rt[rt]); renderer.clear(); renderer.render(scene, this.cam); scene.overrideMaterial = null;
      pass(rt, 1, w, 0); pass(1, rt, 0, w); pass(rt, 1, .7 * w, 0); pass(1, rt, 0, .7 * w);
    }
    this.cam.layers.set(1); renderer.setRenderTarget(null); renderer.setClearColor(bg, al); renderer.shadowMap.autoUpdate = shadows; rig.remove(this.cam);
  }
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
        float a=max(sh,eye*.09); vec3 c=mix(vec3(.03,.02,.03),lens,eye/(eye+sh+.001));
        gl_FragColor=vec4(c,a*k);
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30, 32), m);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = -2.62; mesh.renderOrder = -1;
  return mesh;
}
