// Words that stand in the room. Each is a slab with real depth, drawn on one plane by following the line of sight through it.
import * as THREE from 'three';
const FONT = '"Mona Sans Variable"';
export const ready = () => Promise.race([document.fonts.load(`800 expanded 100px ${FONT}`), new Promise(r => setTimeout(r, 2500))]).catch(() => {});

export class Word extends THREE.Group {
  constructor() {
    super(); this.visible = false; this.ratio = 1;
    const u = this.u = { t: { value: null }, soft: { value: null }, face: { value: new THREE.Color() }, side: { value: new THREE.Color() }, deep: { value: .1 }, a: { value: 0 }, haze: { value: 0 }, far: { value: 1 } };
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec2 v;varying vec3 e;void main(){v=uv;e=position-(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;varying vec3 e;uniform sampler2D t,soft;uniform vec3 face,side;uniform float a,deep,haze,far;
        float at(vec2 p){ return far>.5?texture2D(soft,p).r:texture2D(t,p).r; }
        void main(){ vec2 run=e.xy/max(-e.z,1e-4)*deep; float f=at(v), top=f; vec3 c=mix(face*1.04,face*.98,1.-v.y)*f;
          for(int i=1;i<=12;i++){ float k=float(i)/12., s=at(v+run*k); if(s>top){ c+=mix(side,face,k*.7)*(s-top); top=s; } }
          float all=top; if(all<.004) discard; gl_FragColor=vec4(c/all,all*a*mix(1.,smoothstep(.02,.62,v.y),haze));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    // the soft shade where the letters meet the floor
    this.foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { t: u.t, a: { value: 0 } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 v;uniform sampler2D t;uniform float a;void main(){float n=abs(v.y-.55)*2.2,k=0.;for(int i=0;i<5;i++)k+=textureLod(t,vec2(v.x,.24+float(i)*.05),5.).r*.2;gl_FragColor=vec4(0.,0.,0.,k*a*.3*pow(max(0.,1.-n),2.));}' }));
    this.face.renderOrder = -20; this.foot.renderOrder = -21; this.face.frustumCulled = this.foot.frustumCulled = false; this.add(this.foot, this.face);
  }
  write(lines, spread = 'expanded') {
    const fs = 300, x = document.createElement('canvas').getContext('2d'), font = `800 ${spread} ${fs}px ${FONT}`, gap = -.05 * fs, pad = fs * .16, lead = fs * .8; x.font = font;
    const wide = lines.map(l => x.measureText(l).width + gap * (l.length - 1)), w = Math.max(...wide) + pad * 2, h = fs * .74 + lead * (lines.length - 1) + fs * .22 + pad * 2;
    const q = Math.min(1, 2048 / w); x.canvas.width = Math.ceil(w * q); x.canvas.height = Math.ceil(h * q);
    x.fillStyle = '#000'; x.fillRect(0, 0, 4096, 4096); x.scale(q, q); x.font = font; x.fillStyle = '#fff';
    lines.forEach((l, n) => [...l].forEach((c, i) => x.fillText(c, (w - wide[n]) / 2 + x.measureText(l.slice(0, i + 1)).width - x.measureText(c).width + gap * i, pad + fs * .74 + lead * n)));
    this.u.t.value?.dispose(); const t = this.u.t.value = new THREE.CanvasTexture(x.canvas); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    // out of focus: a small copy, blurred here once
    const W = 512, H = Math.max(8, Math.round(W * h / w)), y = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(x.canvas, 0, 0, W, H);
    const d = y.getImageData(0, 0, W, H).data; let A = new Float32Array(W * H), B = new Float32Array(W * H); for (let i = 0; i < A.length; i++) A[i] = d[i * 4];
    const R = Math.max(1, Math.round(W * 6 / w)); for (let n = 0; n < 3; n++) for (const [st, len, rows, row] of [[1, W, H, W], [W, H, W, 1]]) {
      for (let r = 0; r < rows; r++) { let sum = 0; for (let i = -R; i < len; i++) { if (i + R < len) sum += A[r * row + (i + R) * st]; if (i - R - 1 >= 0) sum -= A[r * row + (i - R - 1) * st]; if (i >= 0) B[r * row + i * st] = sum / (2 * R + 1); } } [A, B] = [B, A]; }
    const out = new Uint8Array(W * H * 4); for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) out.fill(A[(H - 1 - r) * W + i], (r * W + i) * 4, (r * W + i) * 4 + 4);
    this.u.soft.value?.dispose(); const f = this.u.soft.value = new THREE.DataTexture(out, W, H); f.minFilter = f.magFilter = THREE.LinearFilter; f.needsUpdate = true;
    this.ratio = h / w; this.trim = 1 - 2 * pad / w; this.base = (fs * .22 + pad) / h; // where the letters stand, above the edge of the picture
  }
  // width: of the letters. side: laid on end, to fill a tall screen
  size(width, side, thick) {
    const w = width / this.trim, h = w * this.ratio; this.face.scale.set(w, h, w); this.face.rotation.z = side ? Math.PI / 2 : 0; this.u.deep.value = thick / w;
    this.foot.scale.set(w, 1, h * .8); this.low = -h * (.5 - this.base); this.foot.position.y = this.low; this.foot.visible = !side; this.tall = h;
  }
  ink(face, side) { undo(this.u.face.value.copy(face)); undo(this.u.side.value.copy(side)); }
}
// the colour that comes out of the film-like tone curve as `c`
function undo(c) {
  const p = Math.max(c.r, c.g, c.b); if (p > .76) c.multiplyScalar(Math.min(4, .0576 / Math.max(.004, 1 - p) - .24 + .76) / p);
  const m = Math.min(c.r, c.g, c.b), o = m < .04 ? Math.sqrt(m / 6.25) - m : .04; c.r += o; c.g += o; c.b += o; return c;
}
