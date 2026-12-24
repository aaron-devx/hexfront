// Shared uniforms + shader patches: fog-of-war veil, team tinting, build-up clipping, tread scroll, water, wind.
import * as THREE from '../vendor/three.js';
import { view } from './View.js';
export const U = {
  time: { value: 0 }, fogTex: { value: null }, fogSpan: { value: 480 }, fogTint: { value: new THREE.Color('#1E293B') }, fogOn: { value: 1 },
  outlinePx: { value: 1 }, view: { value: new THREE.Vector2(1, 1) },
};
// Every surface here is matt. On phones and tablets they skip the highlight of the full material: it is hardly visible on rough paint, and it was the largest part of a frame.
export function solid({ roughness, metalness, envMapIntensity, ...o } = {}) { return view.touch ? new THREE.MeshLambertMaterial(o) : new THREE.MeshStandardMaterial({ ...o, roughness, metalness: metalness || 0, envMapIntensity: envMapIntensity ?? 1 }); }
const VEIL_V = 'varying vec3 vWp;\n';
const VEIL_F = `varying vec3 vWp; uniform sampler2D uFogTex; uniform float uFogSpan, uFogOn; uniform vec3 uFogTint;
float veil(vec2 p){ vec2 u=p/uFogSpan+.5;\n#ifdef LIGHT\nreturn uFogOn*texture2D(uFogTex,u).r;\n#endif\nfloat e=1.6/uFogSpan; return uFogOn*(texture2D(uFogTex,u).r*.4+.15*(texture2D(uFogTex,u+vec2(e,0.)).r+texture2D(uFogTex,u-vec2(e,0.)).r+texture2D(uFogTex,u+vec2(0.,e)).r+texture2D(uFogTex,u-vec2(0.,e)).r)); }\n`;
const VEIL_MIX = `float fv=veil(vWp.xz); vec3 fc=gl_FragColor.rgb; float lum=dot(fc,vec3(.3,.59,.11)); gl_FragColor.rgb=mix(fc, mix(uFogTint, uFogTint*(.6+lum*1.5), .75), fv);\n`;
export function veil(mat, extra = {}) {
  if (view.touch) mat.defines = { ...mat.defines, LIGHT: 1 }; // phones: one look into the fog map, which is coarser there and so just as soft
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFogTex: U.fogTex, uFogSpan: U.fogSpan, uFogTint: U.fogTint, uFogOn: U.fogOn, uTime: U.time }, extra.uniforms || {});
    s.vertexShader = (extra.vHead || '') + 'uniform float uTime;\n' + VEIL_V + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (extra.vBegin || ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwpp=instanceMatrix*wpp;\n#endif\nvWp=(modelMatrix*wpp).xyz;\n' + (extra.vEnd || ''));
    s.fragmentShader = (extra.fHead || '') + 'uniform float uTime;\n' + VEIL_F + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + (extra.fColor || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (extra.fEmis || '')).replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + (extra.noVeil ? '' : VEIL_MIX) + (extra.fEnd || ''));
  };
  mat.customProgramCacheKey = () => 'v' + (extra.key || '0') + (extra.noVeil ? 'n' : ''); return mat;
}
// Entity material: aMask.x chooses the paint channel, iTeam/iFx come per instance. iFx = (flash, build 0..1, tread scroll, skin index)
export function unitMaterial(height) {
  const m = solid({ vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 });
  return veil(m, {
    key: 'unit', noVeil: true, uniforms: { uH: { value: height } },
    vHead: 'attribute vec2 aMask; attribute vec3 iTeam; attribute vec4 iFx; varying vec2 vMask; varying vec3 vTeam; varying vec4 vFx; varying float vLy;\n',
    vBegin: 'vMask=aMask; vTeam=iTeam; vFx=iFx; vLy=(instanceMatrix*vec4(position,1.)).y-iFx.z*0.;\n',
    fHead: 'varying vec2 vMask; varying vec3 vTeam; varying vec4 vFx; varying float vLy; uniform float uH;\n',
    fColor: `if(vFx.y<1.5){ float top=vFx.w; if(vLy>top+vFx.y*uH) discard; }
      float mk=floor(vMask.x+.5);
      if(mk==1.) diffuseColor.rgb*=vTeam; else if(mk==3.) diffuseColor.rgb*=vTeam*.62;
      else if(mk==2.){ int k=int(vFx.w+.5); diffuseColor.rgb = k==0?vec3(.913,.597,.386):k==1?vec3(.745,.413,.141):k==2?vec3(.564,.238,.054):k==3?vec3(.266,.093,.017):vec3(.955,.681,.434); }
      else if(mk==5.){ float w=fract(vMask.y*1.6-vFx.z); diffuseColor.rgb*= w<.5?1.55:.75; }\n`,
    fEmis: 'if(floor(vMask.x+.5)==4.){ vec3 g=diffuseColor.r>.95&&diffuseColor.g>.95&&diffuseColor.b>.95?vTeam*1.5+.25:diffuseColor.rgb*1.35; totalEmissiveRadiance+=g; }\n totalEmissiveRadiance+=vec3(vFx.x);\n',
  });
}
// Inverted hull: pushed out along smooth normals by a near-constant pixel width, biased behind the body so inner limbs stay clean.
export function outlineMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uView: U.view, uPx: U.outlinePx },
    vertexShader: `attribute vec3 aOut; attribute vec3 iCol; varying vec3 vC; uniform vec2 uView; uniform float uPx;
      void main(){ vC=iCol; mat4 mv=modelViewMatrix*instanceMatrix; vec4 p=mv*vec4(position,1.); vec3 n=normalize(mat3(mv)*aOut); float px=-p.z*projectionMatrix[1][1]; float w=(2.1*uPx)*(-p.z)/(projectionMatrix[1][1]*uView.y*.5); p.xyz+=n*clamp(w,.05,.4); vec4 q=projectionMatrix*p; vec4 b=projectionMatrix*(p+vec4(0.,0.,-1.1,0.)); q.z=b.z/b.w*q.w; gl_Position=q; }`,
    fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }',
  });
}
export function hologramMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: U.time },
    vertexShader: 'attribute vec3 iCol; varying vec3 vC,vN,vW; void main(){ vC=iCol; mat4 mv=modelViewMatrix*instanceMatrix; vN=normalize(mat3(mv)*normal); vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'varying vec3 vC,vN,vW; uniform float uTime; void main(){ float s=.78+.22*step(.5,fract(vW.y*1.6-uTime*.7)); float r=pow(1.-abs(vN.z),1.5); gl_FragColor=vec4(vC*(.75+r*.9)*s, .55*(.75+r*.5)); }',
  });
}
// The water's ripples come from five layers of noise. Phones read them from this small repeating picture instead of working each one out for every pixel.
let ripples = null;
function noiseTex() { if (ripples) return ripples; const N = 128, d = new Uint8Array(N * N); let s = 7; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s >> 8) & 255; } ripples = new THREE.DataTexture(d, N, N, THREE.RedFormat, THREE.UnsignedByteType); ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping; ripples.magFilter = ripples.minFilter = THREE.LinearFilter; ripples.needsUpdate = true; return ripples; }
export function waterMaterial(p) {
  const m = solid({ vertexColors: true, roughness: 0.62, metalness: 0 });
  return veil(m, {
    key: 'water', uniforms: { uFoam: { value: new THREE.Color(p.foam || '#EAF6FF') }, uNoise: { value: view.touch ? noiseTex() : null } },
    vHead: 'attribute float aFoam; varying float vFoam;\n', vBegin: 'vFoam=aFoam;\n',
    fHead: `varying float vFoam; uniform vec3 uFoam;
      #ifdef LIGHT
      uniform sampler2D uNoise; float vn(vec2 p){ vec2 i=floor(p),f=p-i; return texture2D(uNoise,(i+f*f*(3.-2.*f)+.5)/128.).r; }
      #else
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      #endif\n`,
    fColor: `vec2 wp=vWp.xz; float n1=vn(wp*.16+vec2(uTime*.22,uTime*.13)), n2=vn(wp*.21-vec2(uTime*.17,uTime*.2)+7.); float cz=1.-abs(n1-n2)*2.; cz=smoothstep(.86,.99,cz);
      diffuseColor.rgb*=.9+.2*vn(wp*.045+uTime*.05); diffuseColor.rgb+=cz*vec3(.07,.115,.15);
      float band=vFoam+.13*sin(uTime*1.5+wp.x*.22+wp.y*.17)+.16*(n1-.5); float fo=smoothstep(.66,.74,band)*.85+smoothstep(.40,.45,band)*(1.-smoothstep(.47,.53,band))*.4; diffuseColor.rgb=mix(diffuseColor.rgb,uFoam,clamp(fo,0.,1.));\n`,
  });
}
