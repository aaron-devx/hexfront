// Bloom (threshold 1.15), colour grade, faint sun shafts and vignette. One small pipeline instead of the stock composer.
// fx: 'full' is what desktop always had. 'lite' (phones) glows from a quarter-size picture: a quarter of the pixels, 7 passes instead of 9, and no sun shafts. 'off' only grades the colours: one pass.
import * as THREE from '../vendor/three.js';
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
// Can this GPU draw into half-float pictures? A few phones cannot. Then everything runs in 8-bit sRGB: same colours, highlights stop at white, no glow.
function halfFloat(r) {
  const gl = r.getContext(); if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return false;
  const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 4, 4, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); r.resetState(); return ok || gl.isContextLost();
}
const GLOW = { full: 'c+=(texture2D(b0,u).rgb*.9+texture2D(b1,u).rgb*.8+texture2D(b2,u).rgb*.6+texture2D(b3,u).rgb*.4)*k*1.6;', lite: 'c+=(texture2D(b0,u).rgb*1.25+texture2D(b1,u).rgb*.85+texture2D(b2,u).rgb*.6)*k*1.6;', off: '' };
const RAYS = 'vec2 d=u-sun; float a=atan(d.y,d.x); float ray=.5+.5*sin(a*26.+time*.12)*sin(a*11.-time*.07); c+=vec3(1.,.93,.78)*ray*.06*smoothstep(1.35,.45,length(d));', EVEN = 'c+=vec3(1.,.93,.78)*.03*smoothstep(1.35,.45,length(u-sun));'; // the shafts, and their average for phones that save power
export class PostFX {
  constructor(r) {
    this.r = r; this.on = true; this.n = 4; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.scene.add(this.q); this.hdr = halfFloat(r); this.fx = 'full'; const px = this.hdr ? { type: THREE.HalfFloatType } : { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace }, o = { ...px, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(4, 4, { ...px, samples: 4 }); this.lv = [0, 1, 2, 3].map(() => [new THREE.WebGLRenderTarget(4, 4, o), new THREE.WebGLRenderTarget(4, 4, o)]);
    const sm = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false });
    this.bright = sm({ t: { value: null }, th: { value: 1.15 } }, 'uniform sampler2D t; uniform float th; varying vec2 u; void main(){ vec3 c=min(texture2D(t,u).rgb,vec3(8.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(th-.15,th+.35,l),1.); }');
    this.blur = sm({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ vec3 c=texture2D(t,u).rgb*.227; c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316; c+=(texture2D(t,u+d*3.231).rgb+texture2D(t,u-d*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }');
    this.comp = sm({ t: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, k: { value: 0.35 }, sun: { value: new THREE.Vector2(0.5, 1.4) }, dmg: { value: 0 }, time: { value: 0 }, gray: { value: 0 } }, `uniform sampler2D t,b0,b1,b2,b3; uniform float k,dmg,time,gray; uniform vec2 sun; varying vec2 u;
      void main(){ vec3 c=texture2D(t,u).rgb; ${GLOW.full}
        ${RAYS}
        c=c+.03; float g=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(g),c,1.18*(1.-gray)); c=max(c,0.); c=c/(1.+max(max(c.r,max(c.g,c.b))-.92,0.)*.75);
        c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(.41667))-.055,step(.0031308,c)); c=(c-.5)*1.12+.5; float v=length((u-.5)*vec2(1.1,1.)); c*=1.-smoothstep(.48,.95,v)*.3; c=mix(c,vec3(.75,.06,.1),dmg*smoothstep(.36,.75,v)*.5); gl_FragColor=vec4(clamp(c,0.,1.),1.); }`);
    this.comps = { full: this.comp }; this.sm = sm; this.first = this.bright;
  }
  // Phones: the same grading with less glow to read, and a 16-pixel average going into the quarter-size picture so small lights do not flicker
  use(fx) {
    if (!this.hdr) fx = 'off'; if (fx === this.fx) return; this.fx = fx; const B = this.bright, F = this.comps.full; if (!this.comps[fx]) this.comps[fx] = this.sm(F.uniforms, F.fragmentShader.replace(GLOW.full, GLOW[fx]).replace(RAYS, EVEN)); this.comp = this.comps[fx];
    if (fx === 'lite' && !this.soft4) this.soft4 = this.sm({ t: B.uniforms.t, th: B.uniforms.th, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform float th; uniform vec2 d; varying vec2 u; void main(){ vec3 m=vec3(8.),c=(min(texture2D(t,u+d).rgb,m)+min(texture2D(t,u-d).rgb,m)+min(texture2D(t,u+vec2(d.x,-d.y)).rgb,m)+min(texture2D(t,u+vec2(-d.x,d.y)).rgb,m))*.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(th-.15,th+.35,l),1.); }'); this.first = fx === 'lite' ? this.soft4 : B;
  }
  size(w, h, samples, fx = 'full') { this.use(fx); this.n = { full: 4, lite: 3, off: 0 }[this.fx]; if (this.main.samples !== samples) { this.main.dispose(); this.main.samples = samples; } this.main.setSize(w, h); if (this.soft4) this.soft4.uniforms.d.value.set(1 / w, 1 / h); this.lv.forEach((p, i) => { const s = i < this.n ? (this.fx === 'lite' ? 4 : 2) << i : 1e6; p[0].setSize(Math.max(2, w / s | 0), Math.max(2, h / s | 0)); p[1].setSize(Math.max(2, w / s | 0), Math.max(2, h / s | 0)); }); }
  release(free) { if (this.dot) { this.dot.sent = null; this.dot.on = false; this.dot.was = -1; } for (const t of [this.main, ...this.lv.flat()]) t.dispose(); free({ geometry: this.q.geometry, material: [this.bright, this.blur, this.soft4, this.dotM, ...Object.values(this.comps)].filter(Boolean) }); }
  // Compiles everything in a scene for the picture it will be drawn into, while the loading screen still covers it
  warm(scene, cam) { this.r.setRenderTarget(this.main); this.r.compile(scene, cam); this.r.setRenderTarget(null); }
  // Some phones lose the picture the battle is drawn into without saying so: the last one stays on the glass while the match goes on (seen on Android 14 with an old web view).
  // So once a second a dot in the corner changes its shade for one frame, and the finished screen is read there without waiting for it. No change, no picture: then it is made anew.
  // Where the dot was never seen at all, reading is what does not work, and the checks soon stop.
  watch() { if (!this.r.capabilities.isWebGL2) return; this.dot = { at: 0, shade: 0, on: false, sent: null, buf: null, read: new Uint8Array(4), was: -1, seen: false }; this.lost = 0; this.dotM = this.sm({ k: { value: 0 } }, 'uniform float k; void main(){ gl_FragColor=vec4(vec3(k),1.); }'); this.dotM.vertexShader = 'void main(){ gl_Position=vec4(position.xy*vec2(.004,.008)-vec2(.998,.996),0.,1.); }'; }
  mark() {
    const d = this.dot, r = this.r, t = performance.now(); d.on = !d.sent && t > d.at && this.lost < (d.seen ? 40 : 3); if (!d.on) return; d.at = t + 1000; d.shade = d.shade ? 0 : 0.3; this.dotM.uniforms.k.value = d.shade; const c = r.autoClear; r.autoClear = false; this.pass(this.dotM, this.main); r.autoClear = c;
  }
  look() {
    const d = this.dot, gl = this.r.getContext(); if (d.on) { d.on = false; d.buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, d.buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); d.sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); return; }
    if (!d.sent || gl.getSyncParameter(d.sent, gl.SYNC_STATUS) !== gl.SIGNALED) return; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, d.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d.read); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(d.buf); gl.deleteSync(d.sent); d.sent = null;
    const v = d.read[1], was = d.was; d.was = v; if (was < 0) return; if (Math.abs(v - was) > 24) d.seen = true; else { this.lost++; d.was = -1; for (const t of [this.main, ...this.lv.flat()]) t.dispose(); }
  }
  pass(m, out) { this.q.material = m; this.r.setRenderTarget(out); this.r.render(this.scene, this.cam); }
  render(scene, cam, time) {
    const r = this.r; r.setRenderTarget(this.main); r.render(scene, cam); if (this.dot) this.mark(); let src = this.main.texture; if (this.n) { this.bright.uniforms.t.value = src; this.pass(this.first, this.lv[0][0]); }
    for (let i = 0; i < this.n; i++) { const [a, b] = this.lv[i]; if (i) { this.blur.uniforms.t.value = this.lv[i - 1][0].texture; this.blur.uniforms.d.value.set(1 / a.width, 0); this.pass(this.blur, b); } else { this.blur.uniforms.t.value = a.texture; this.blur.uniforms.d.value.set(1 / a.width, 0); this.pass(this.blur, b); } this.blur.uniforms.t.value = b.texture; this.blur.uniforms.d.value.set(0, 1 / a.height); this.pass(this.blur, a); }
    const u = this.comp.uniforms; u.t.value = src; u.b0.value = this.lv[0][0].texture; u.b1.value = this.lv[1][0].texture; u.b2.value = this.lv[2][0].texture; u.b3.value = this.lv[3][0].texture; u.time.value = time; this.pass(this.comp, null); if (this.dot) this.look();
  }
}
