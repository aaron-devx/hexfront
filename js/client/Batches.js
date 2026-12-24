// GPU-instanced draw batches: particles/billboards, beams + ribbons, ground decals, health bars, status icons.
import * as THREE from '../vendor/three.js';
import { U } from './Materials.js';

// ---- sprite atlas: 8x8 cells of 128 px, painted once ----
export const CELL = { soft: 0, star: 1, puff: 2, ring: 3, spark: 4, coin: 5, plus: 6, flare: 7, flame: 8 /*..23*/, digit: 24 /*..33*/, minus: 34, bracket: 35, hexring: 36, scorch: 37, wake: 38, shadow: 39, disc: 40, reticle: 41, bubble: 42, arrow: 43, petal: 44, leaf: 45, flake: 46, feather: 47, icFire: 48, icPop: 49, icWrench: 50, icWarn: 51, icAmmo: 52, icEye: 53, icAttack: 54, icDefend: 55, icHelp: 56, icRally: 57, twinkle: 58, shard: 59 };
export function makeAtlas() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S * 8; const x = cv.getContext('2d'); const at = (i, f) => { x.save(); x.beginPath(); x.rect((i % 8) * S, Math.floor(i / 8) * S, S, S); x.clip(); x.translate((i % 8) * S + S / 2, Math.floor(i / 8) * S + S / 2); f(); x.restore(); };
  const rad = (r, st) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); st.forEach(([o, c]) => g.addColorStop(o, c)); return g; }; const circ = (r, f) => { x.fillStyle = f; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); };
  at(0, () => circ(62, rad(62, [[0, '#fff'], [0.35, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']])));
  at(1, () => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 14 : i % 4 ? 40 : 60, a = i * Math.PI / 8; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  at(2, () => { for (const [a, b, r] of [[0, 4, 40], [-24, 10, 26], [24, 8, 27], [-8, -22, 27], [16, -18, 24]]) { x.save(); x.translate(a, b); circ(r, rad(r, [[0, '#fff'], [0.72, 'rgba(255,255,255,.96)'], [1, 'rgba(255,255,255,0)']])); x.restore(); } });
  at(3, () => { x.strokeStyle = '#fff'; x.lineWidth = 9; x.shadowBlur = 8; x.shadowColor = '#fff'; x.beginPath(); x.arc(0, 0, 50, 0, 7); x.stroke(); });
  at(4, () => { const g = x.createLinearGradient(0, -60, 0, 60); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 11, 60, 0, 0, 7); x.fill(); });
  at(5, () => { circ(56, '#B45309'); circ(51, '#FBBF24'); circ(40, '#D97706'); circ(37, '#FCD34D'); x.fillStyle = '#B45309'; x.beginPath(); for (let i = 0; i < 6; i++) x.lineTo(Math.cos(i * Math.PI / 3) * 22, Math.sin(i * Math.PI / 3) * 22); x.fill(); x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.ellipse(-20, -24, 13, 6, -0.7, 0, 7); x.fill(); });
  at(6, () => { x.fillStyle = '#fff'; x.fillRect(-16, -50, 32, 100); x.fillRect(-50, -16, 100, 32); });
  at(7, () => circ(63, rad(63, [[0, '#fff'], [0.12, '#fff'], [0.3, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']])));
  for (let f = 0; f < 16; f++) at(8 + f, () => { // teardrop flame flipbook
    const t = f / 16 * 6.283, w = 30 + Math.sin(t) * 6, tip = Math.sin(t * 2) * 14, h = 54 + Math.cos(t * 3) * 6; const drop = (k, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(tip * k, -h * k + 6); x.bezierCurveTo(w * k * 0.5 + tip * k * 0.5, -h * k * 0.3, w * k * 1.35, 12, w * k * 0.75, 40); x.bezierCurveTo(w * k * 0.4, 58, -w * k * 0.4, 58, -w * k * 0.75, 40); x.bezierCurveTo(-w * k * 1.35, 12, -w * k * 0.5 + tip * k * 0.5, -h * k * 0.3, tip * k, -h * k + 6); x.fill(); };
    drop(1, 'rgba(255,255,255,.75)'); drop(0.62, '#fff'); });
  x.font = '900 104px "Barlow Condensed",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let d = 0; d < 10; d++) at(24 + d, () => { x.lineWidth = 16; x.lineJoin = 'round'; x.strokeStyle = 'rgba(15,23,42,.95)'; x.strokeText(d, 0, 6); x.fillStyle = '#fff'; x.fillText(d, 0, 6); });
  at(34, () => { x.fillStyle = '#fff'; x.fillRect(-30, -8, 60, 16); });
  at(35, () => { x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineCap = 'round'; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(0, 0, 54, i * Math.PI / 2 - 0.42, i * Math.PI / 2 + 0.42); x.stroke(); } });
  at(36, () => { x.strokeStyle = '#fff'; x.lineWidth = 7; x.beginPath(); for (let i = 0; i <= 6; i++) x.lineTo(Math.cos(i * Math.PI / 3) * 58, Math.sin(i * Math.PI / 3) * 58); x.stroke(); });
  at(37, () => { circ(60, rad(60, [[0, 'rgba(255,255,255,.95)'], [0.55, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']])); });
  at(38, () => { const g = x.createLinearGradient(0, -62, 0, 62); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.strokeStyle = g; x.lineWidth = 11; x.beginPath(); x.moveTo(-52, 62); x.quadraticCurveTo(-26, 0, -7, -60); x.moveTo(52, 62); x.quadraticCurveTo(26, 0, 7, -60); x.stroke(); x.lineWidth = 6; x.beginPath(); x.moveTo(-20, 62); x.lineTo(-3, -40); x.moveTo(20, 62); x.lineTo(3, -40); x.stroke(); });
  at(39, () => circ(60, rad(60, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']])));
  at(40, () => { circ(60, 'rgba(255,255,255,.28)'); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 4; x.beginPath(); x.arc(0, 0, 58, 0, 7); x.stroke(); });
  at(41, () => { x.strokeStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.moveTo(0, -54); x.lineTo(54, 0); x.lineTo(0, 54); x.lineTo(-54, 0); x.closePath(); x.stroke(); x.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { x.rotate(Math.PI / 2); x.fillRect(-4, -34, 8, 18); } });
  at(42, () => { circ(40, 'rgba(255,255,255,.55)'); circ(26, 'rgba(255,255,255,.35)'); }); at(43, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 56); x.lineTo(40, 0); x.lineTo(16, 0); x.lineTo(16, -52); x.lineTo(-16, -52); x.lineTo(-16, 0); x.lineTo(-40, 0); x.fill(); });
  // for the skins: cherry petal, leaf, snowflake, feather, four-pointed star, splinter
  at(44, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 52); x.bezierCurveTo(-52, 20, -40, -44, -12, -50); x.lineTo(0, -34); x.lineTo(12, -50); x.bezierCurveTo(40, -44, 52, 20, 0, 52); x.fill(); }); at(45, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -56); x.quadraticCurveTo(46, -6, 0, 44); x.quadraticCurveTo(-46, -6, 0, -56); x.fill(); x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, -40); x.lineTo(0, 58); x.stroke(); });
  at(46, () => { x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineCap = 'round'; for (let i = 0; i < 6; i++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -54); x.moveTo(-14, -46); x.lineTo(0, -32); x.lineTo(14, -46); x.stroke(); } }); at(47, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(6, -58); x.bezierCurveTo(34, -20, 20, 26, 0, 40); x.lineTo(-4, 60); x.lineTo(-7, 38); x.bezierCurveTo(-30, 14, -24, -30, 6, -58); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 4; x.beginPath(); x.moveTo(4, -44); x.quadraticCurveTo(-4, 0, -4, 52); x.stroke(); });
  at(58, () => { circ(22, rad(22, [[0, '#fff'], [1, 'rgba(255,255,255,0)']])); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; x.lineTo(Math.cos(a) * 60, Math.sin(a) * 60); x.quadraticCurveTo(0, 0, Math.cos(a + Math.PI / 2) * 60, Math.sin(a + Math.PI / 2) * 60); } x.fill(); }); at(59, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -58); x.lineTo(22, -8); x.lineTo(12, 52); x.lineTo(-14, 52); x.lineTo(-22, -4); x.fill(); x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.moveTo(0, -58); x.lineTo(22, -8); x.lineTo(12, 52); x.fill(); });
  const badge = (i, col, f) => at(i, () => { circ(58, 'rgba(15,23,42,.92)'); x.strokeStyle = col; x.lineWidth = 6; x.beginPath(); x.arc(0, 0, 55, 0, 7); x.stroke(); x.fillStyle = x.strokeStyle = col; x.lineCap = x.lineJoin = 'round'; f(); });
  badge(48, '#FB923C', () => { x.beginPath(); x.moveTo(4, -40); x.bezierCurveTo(10, -14, 34, -6, 28, 18); x.bezierCurveTo(24, 40, -24, 40, -28, 18); x.bezierCurveTo(-30, 2, -14, -4, -12, -18); x.bezierCurveTo(-4, -10, 4, -22, 4, -40); x.fill(); x.fillStyle = '#FEF08A'; x.beginPath(); x.ellipse(0, 20, 10, 14, 0, 0, 7); x.fill(); });
  badge(49, '#FACC15', () => { x.fillRect(-7, -36, 14, 44); x.beginPath(); x.arc(0, 26, 9, 0, 7); x.fill(); });
  badge(50, '#38BDF8', () => { x.lineWidth = 15; x.beginPath(); x.moveTo(-24, 26); x.lineTo(12, -10); x.stroke(); x.lineWidth = 11; x.beginPath(); x.arc(18, -18, 17, 0.2, 4.4); x.stroke(); });
  badge(51, '#EF4444', () => { x.beginPath(); x.moveTo(0, -36); x.lineTo(36, 28); x.lineTo(-36, 28); x.closePath(); x.fill(); x.fillStyle = '#0F172A'; x.fillRect(-4, -14, 8, 22); x.fillRect(-4, 13, 8, 8); });
  at(52, () => { circ(58, 'rgba(15,23,42,.92)'); x.strokeStyle = 'rgba(148,163,184,.5)'; x.lineWidth = 10; x.beginPath(); x.arc(0, 0, 44, 0, 7); x.stroke(); x.fillStyle = '#E2E8F0'; for (const a of [-14, 0, 14]) { x.fillRect(a - 4, -12, 8, 28); x.beginPath(); x.arc(a, -12, 4, 0, 7); x.fill(); } });
  badge(53, '#CBD5E1', () => { x.lineWidth = 7; x.beginPath(); x.moveTo(-36, 0); x.quadraticCurveTo(0, -34, 36, 0); x.quadraticCurveTo(0, 34, -36, 0); x.stroke(); x.beginPath(); x.arc(0, 0, 10, 0, 7); x.fill(); x.beginPath(); x.moveTo(-28, 28); x.lineTo(28, -28); x.stroke(); });
  badge(54, '#EF4444', () => { x.lineWidth = 11; x.beginPath(); x.moveTo(-26, 26); x.lineTo(26, -26); x.moveTo(26, 26); x.lineTo(-26, -26); x.stroke(); }); badge(55, '#38BDF8', () => { x.beginPath(); x.moveTo(0, -34); x.lineTo(28, -22); x.quadraticCurveTo(28, 20, 0, 36); x.quadraticCurveTo(-28, 20, -28, -22); x.closePath(); x.fill(); }); badge(56, '#4ADE80', () => { x.fillRect(-9, -32, 18, 64); x.fillRect(-32, -9, 64, 18); }); badge(57, '#FFFFFF', () => { x.fillRect(-20, -34, 7, 68); x.beginPath(); x.moveTo(-13, -34); x.lineTo(28, -18); x.lineTo(-13, -2); x.fill(); });
  const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.premultiplyAlpha = false; return { tex: t, canvas: cv };
}
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const CELLUV = 'vec2 cuv(float c, vec2 u){ float k=floor(c+.5); return (vec2(mod(k,8.),7.-floor(k/8.))+u*.97+.015)/8.; }\n';
class Batch {
  constructor(scene, cap, layout, mat, order) { this.cap = cap; this.n = 0; this.stride = layout.reduce((a, l) => a + l[1], 0); this.d = new Float32Array(cap * this.stride); const g = quad(), ib = new THREE.InstancedInterleavedBuffer(this.d, this.stride, 1); ib.setUsage(THREE.DynamicDrawUsage); let o = 0; for (const [n, s] of layout) { g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, s, o)); o += s; } this.ib = ib; g.instanceCount = 0; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh); }
  begin() { this.n = 0; }
  push(...v) { if (this.n >= this.cap) return; this.d.set(v, this.n++ * this.stride); }
  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, this.n * this.stride); this.ib.needsUpdate = true; } }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
// Billboard sprites. aS=(w,h,rot,cell) aB=(emission,zOffset,stretch). ZOffset pulls layers toward the camera to rule out z-fighting.
export class SpriteBatch extends Batch {
  constructor(scene, tex, cap = 5000, order = 20) {
    super(scene, cap, [['aP', 3], ['aS', 4], ['aC', 4], ['aV', 3], ['aB', 3]], new THREE.ShaderMaterial({ ...PREMUL, uniforms: { uT: { value: tex } },
      vertexShader: `attribute vec3 aP,aV,aB; attribute vec4 aS,aC; varying vec2 vU; varying vec4 vC; varying float vE; ${CELLUV}
        void main(){ vec4 mv=viewMatrix*vec4(aP,1.); vec2 q=position.xy*aS.xy; if(aB.z>0.){ vec3 vv=mat3(viewMatrix)*aV; vec2 d=length(vv.xy)>.001?normalize(vv.xy):vec2(0,1); q=d*position.y*aS.y*(1.+aB.z*length(aV))+vec2(d.y,-d.x)*position.x*aS.x; } else { float c=cos(aS.z),s=sin(aS.z); q=mat2(c,s,-s,c)*q; }
        mv.xy+=q; vec4 p=projectionMatrix*mv; vec4 z=projectionMatrix*(mv+vec4(0.,0.,aB.y,0.)); p.z=z.z/z.w*p.w; gl_Position=p; vU=cuv(aS.w,position.xy+.5); vC=aC; vE=aB.x; }`,
      fragmentShader: 'uniform sampler2D uT; varying vec2 vU; varying vec4 vC; varying float vE; void main(){ vec4 t=texture2D(uT,vU); float a=t.a*vC.a; if(a<.004) discard; vec3 c=t.rgb*vC.rgb*(1.+vE*.8); gl_FragColor=vec4(c*a,a*(1.-vE)); }' }), order);
  }
}
// Flat ground quads: selection brackets, pulses, scorch marks, wakes, shadows
export class DecalBatch extends Batch {
  constructor(scene, tex, cap = 1200, order = 5) {
    super(scene, cap, [['aP', 3], ['aS', 4], ['aC', 4], ['aE', 1]], new THREE.ShaderMaterial({ ...PREMUL, uniforms: { uT: { value: tex } }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aP; attribute vec4 aS,aC; attribute float aE; varying vec2 vU; varying vec4 vC; varying float vE; ${CELLUV} void main(){ float c=cos(aS.z),s=sin(aS.z); vec2 q=position.xy*aS.xy; vec3 w=aP+vec3(q.x*c+q.y*s,0.,-q.x*s+q.y*c); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); vU=cuv(aS.w,position.xy+.5); vC=aC; vE=aE; }`,
      fragmentShader: 'uniform sampler2D uT; varying vec2 vU; varying vec4 vC; varying float vE; void main(){ vec4 t=texture2D(uT,vU); float a=t.a*vC.a; if(a<.004) discard; gl_FragColor=vec4(t.rgb*vC.rgb*(1.+vE*.6)*a,a*(1.-vE)); }' }), order);
  }
}
// Segments: beams face the camera, ribbons lie flat. aK=(width, flat, dash length, emission), aO = dash offset
export class LineBatch extends Batch {
  constructor(scene, cap = 3000, order = 12) {
    super(scene, cap, [['aP', 3], ['aQ', 3], ['aC', 4], ['aK', 4], ['aO', 2]], new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      vertexShader: `attribute vec3 aP,aQ; attribute vec4 aC,aK; attribute vec2 aO; varying vec4 vC; varying vec2 vU; varying float vL,vD,vE,vO,vS; void main(){ vec3 d=aQ-aP; float L=length(d); vec3 w=mix(aP,aQ,position.x+.5); vec3 dir=d/max(L,.0001); vec3 side; if(aK.y>.5) side=normalize(cross(dir,vec3(0,1,0))); else side=normalize(cross(dir,cameraPosition-w)); w+=side*position.y*aK.x; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); vC=aC; vU=vec2(position.x+.5,position.y*2.); vL=L; vD=aK.z; vE=aK.w; vO=aO.x; vS=aO.y; }`,
      fragmentShader: 'varying vec4 vC; varying vec2 vU; varying float vL,vD,vE,vO,vS; void main(){ float a=vC.a; if(vD>0.){ float f=fract((vU.x*vL+vO)/vD); a*=step(f,.55); } a*=mix(1.,1.-smoothstep(0.,1.,abs(vU.y)),vS); if(a<.004) discard; gl_FragColor=vec4(vC.rgb*(1.+vE)*a,a*(1.-min(vE,1.))); }' }), order);
  }
  seg(ax, ay, az, bx, by, bz, w, r, g, b, a, { flat = 0, dash = 0, em = 0, off = 0, soft = 0 } = {}) { this.push(ax, ay, az, bx, by, bz, r, g, b, a, w, flat, dash, em, off, soft); }
}
// Health bars: constant 6 px tall, width in studs, ghost bar for recent damage, 100 / 1000 HP notches. Depth-tested.
// A negative max HP draws a thin 3 px reload bar just below instead.
export class BarBatch extends Batch {
  constructor(scene, cap = 700) {
    super(scene, cap, [['aP', 3], ['aW', 3], ['aC', 3], ['aM', 2]], new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uView: U.view, uH: { value: 6 } },
      vertexShader: `attribute vec3 aP,aW,aC; attribute vec2 aM; uniform vec2 uView; uniform float uH; varying vec2 vU; varying vec3 vW,vC; varying vec2 vM; varying float vPx,vH; void main(){ float rl=step(aM.x,-.5); vH=mix(uH,3.,rl); vec4 mv=viewMatrix*vec4(aP,1.); vec4 c=projectionMatrix*mv; float px=aW.x*projectionMatrix[1][1]*uView.y*.5/c.w; px=max(px,16.); vPx=px; vec2 o=vec2(position.x*(px+2.),position.y*(vH+2.)-rl*7.); c.xy+=o/uView*2.*c.w; vec4 z=projectionMatrix*(mv+vec4(0.,0.,2.2,0.)); c.z=z.z/z.w*c.w; gl_Position=c; vU=vec2(position.x+.5,position.y+.5); vW=aW; vC=aC; vM=aM; }`,
      fragmentShader: `varying vec2 vU; varying vec3 vW,vC; varying vec2 vM; varying float vPx,vH; void main(){ vec2 p=vec2(vU.x*(vPx+2.)-1.,vU.y*(vH+2.)-1.); if(p.x<0.||p.x>vPx||p.y<0.||p.y>vH){ gl_FragColor=vec4(.02,.03,.06,.85*vM.y); return; } if(vM.x<0.){ gl_FragColor=vec4(p.x/vPx<vW.y?vC:vec3(.0086,.0137,.0275),vM.y); return; }
        float f=p.x/vPx; vec3 bg=vec3(.0086,.0137,.0275); vec3 c=bg; if(f<vW.z) c=vec3(.964,.287,.045); if(f<vW.y) c=vC*(.82+.3*step(vH*.5,p.y)); float hp=f*vM.x, pxh=vM.x/vPx; float mi=abs(mod(hp+50.,100.)-50.)/pxh, mj=abs(mod(hp+500.,1000.)-500.)/pxh; if(100./pxh>3.5&&mi<.5&&hp>50.) c=mix(c,bg,.35); if(mj<1.&&hp>500.&&hp<vM.x-10.) c=mix(c,bg,.85); gl_FragColor=vec4(c,vM.y); }` }), 30);
  }
}
// Screen-size status badges; aD.x progress ring (ammo reload)
export class IconBatch extends Batch {
  constructor(scene, tex, cap = 400) {
    super(scene, cap, [['aP', 3], ['aD', 4]], new THREE.ShaderMaterial({ ...PREMUL, depthTest: false, uniforms: { uT: { value: tex }, uView: U.view },
      vertexShader: `attribute vec3 aP; attribute vec4 aD; uniform vec2 uView; varying vec2 vU,vL; varying float vG,vA; ${CELLUV} void main(){ vec4 c=projectionMatrix*viewMatrix*vec4(aP,1.); c.xy+=(position.xy*aD.y+vec2(aD.w,0.))/uView*2.*c.w; gl_Position=c; vU=cuv(aD.x,position.xy+.5); vL=position.xy*2.; vG=aD.z; }`,
      fragmentShader: 'uniform sampler2D uT; varying vec2 vU,vL; varying float vG; void main(){ vec4 t=texture2D(uT,vU); if(vG>=0.){ float r=length(vL), a=atan(vL.x,vL.y)/6.2832; if(a<0.) a+=1.; if(r>.58&&r<.78&&a<vG) t=vec4(.22,.74,.97,1.); } if(t.a<.02) discard; gl_FragColor=vec4(t.rgb*t.a,t.a); }' }), 40);
  }
}
