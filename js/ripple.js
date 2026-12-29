// Water that answers back. A square of surface travels with the jet and is simulated on the GPU: every step, each cell is pulled
// toward the level of its neighbors, which is all a wave is. Splashes, gunfire and the air pressed down by low-flying jets push
// on it, land reflects the waves, and broken water leaves foam that fades. The sea and river shaders read the slopes and foam.
window.SL = window.SL || {};
(() => {
  'use strict';
  const T = THREE, U = SL.U, N = 256, SIZE = 384, CELL = SIZE / N, MAXS = 16, phone = matchMedia('(pointer:coarse)').matches;
  const src = Array.from({ length: MAXS }, () => new T.Vector4()), u = Object.assign({ tP: { value: null }, uMove: { value: new T.Vector2() }, uMid: { value: new T.Vector2() }, uSrc: { value: src } }, U);
  const mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'uniform sampler2D uC;' + SL.STRATA.MAP + `varying vec2 vUv;uniform sampler2D tP;uniform vec2 uMove,uMid;uniform vec4 uSrc[${MAXS}];
vec4 old(vec2 q){return q.x<0.||q.y<0.||q.x>1.||q.y>1.?vec4(0.):textureLod(tP,q,0.);}
float dry(vec2 p){vec2 h;return narAt(vec3(p.x,0.,p.y),h)?step(.15,h.x):step(1.5,textureLod(uC,p/30720.+.5+.5/1024.,0.).r*1600.);}
void main(){vec2 q=vUv+uMove,p=uMid+(vUv-.5)*${SIZE}.;const float e=${(1 / N).toFixed(8)};if(dry(p)>.5){gl_FragColor=vec4(0.);return;}
  vec4 c=old(q);float s=0.;for(int i=0;i<4;i++){vec2 o=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.);s+=dry(p+o*${CELL.toFixed(3)})>.5?c.r:old(q+o*e).r;}
  float v=(c.g+(s*.25-c.r)*.09)*.9968,foam=c.b*.988;
  for(int i=0;i<${MAXS};i++){vec4 k=uSrc[i];if(k.z>0.){vec2 d=p-k.xy;float g=exp(-dot(d,d)/(k.z*k.z));v+=k.w*g;foam+=max(abs(k.w)-.07,0.)*g*2.4;}}
  float h=(c.r+v)*.9992;foam=clamp(max(foam,smoothstep(.075,.24,abs(v))),0.,1.);vec2 b=min(vUv,1.-vUv);float rim=smoothstep(0.,.07,min(b.x,b.y));gl_FragColor=vec4(clamp(h,-4.,4.)*mix(.9,1.,rim),v*mix(.9,1.,rim),foam*mix(.9,1.,rim),1.);}` });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat), sc = new T.Scene(), cam = new T.Camera(); quad.frustumCulled = false; sc.add(quad);
  let a = null, b = null, queue = [], owed = 0, still = true; const mid = new T.Vector2(), O = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
  const wipe = r => { const t = r.getRenderTarget(); for (const x of [a, b]) { r.setRenderTarget(x); r.setClearColor(0, 0); r.clear(); } r.setRenderTarget(t); };
  SL.ripple = {
    // push on the surface at x, z: r is how wide in meters, k how hard (meters a step, down is negative)
    add(x, z, r, k) { if (queue.length < 64) queue.push([x, z, r, k]); },
    clear() { queue = []; still = true; },
    step(r, dt, at, fwd) {
      if (phone || !(SL.quality >= 1) || at.y > 700) { U.uRipK.value.w = 0; queue = []; still = true; return; }
      if (!a) { a = new T.WebGLRenderTarget(N, N, O); b = new T.WebGLRenderTarget(N, N, O); }
      const x = Math.round((at.x + fwd.x * 105) / CELL) * CELL, z = Math.round((at.z + fwd.z * 105) / CELL) * CELL; let dx = (x - mid.x) / SIZE, dz = (z - mid.y) / SIZE; if (still || Math.abs(dx) > .9 || Math.abs(dz) > .9) { wipe(r); dx = dz = 0; still = false; } mid.set(x, z);
      owed = Math.min(3, owed + dt * 60); let n = Math.floor(owed + .01); owed -= n; if (!n && (dx || dz)) n = 1; const keep = r.getRenderTarget();
      for (let i = 0; i < n; i++) { for (let k = 0; k < MAXS; k++) { const q = queue.shift(); if (q) src[k].set(...q); else src[k].set(0, 0, 0, 0); } u.tP.value = a.texture; u.uMove.value.set(i ? 0 : dx, i ? 0 : dz); u.uMid.value.copy(mid); r.setRenderTarget(b); r.render(sc, cam); const t = a; a = b; b = t; }
      r.setRenderTarget(keep); U.uRip.value = a.texture; U.uRipK.value.set(mid.x, mid.y, SIZE, 1);
    }
  };
})();
